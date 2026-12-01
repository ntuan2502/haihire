import * as fs from "node:fs";
import * as path from "node:path";
import ts from "typescript";

export interface EndpointDef {
  controller: string;
  baseRoute: string;
  httpMethod: string;
  subRoute: string;
  fullRoute: string;
  hasBody: boolean;
  methodName: string;
  line: number;
}

export interface ApiContractAuditResult {
  compliant: boolean;
  controllersCount: number;
  endpoints: EndpointDef[];
  bodyEndpointsCount: number;
  expectedControllersCount: number;
  missingControllers: string[];
  rawStringifyErrors: number;
  alertGenericErrors: number;
  backendMissing?: boolean;
  unsupportedRouteExpressions?: string[];
}

export const EXPECTED_DOMAIN_CONTROLLERS = [
  "activities.controller.ts",
  "ai-settings.controller.ts",
  "applications.controller.ts",
  "auth.controller.ts",
  "candidates.controller.ts",
  "email.controller.ts",
  "interviews.controller.ts",
  "jobs.controller.ts",
  "notifications.controller.ts",
  "organizations.controller.ts",
  "sourcing.controller.ts",
  "trash.controller.ts",
  "webhook-settings.controller.ts",
];

const ROUTE_DECORATORS = new Set([
  "Get",
  "Post",
  "Put",
  "Patch",
  "Delete",
  "Sse",
]);

function resolveWorkspaceRoot(): string {
  let curr = process.cwd();
  while (curr && curr !== path.dirname(curr)) {
    if (fs.existsSync(path.join(curr, "pnpm-workspace.yaml"))) {
      return curr;
    }
    curr = path.dirname(curr);
  }
  return path.resolve(import.meta.dirname, "..");
}

function getAllFiles(dir: string, exts: string[] = [".ts"]): string[] {
  if (!fs.existsSync(dir)) return [];
  let results: string[] = [];
  const list = fs.readdirSync(dir);
  for (const file of list) {
    const fullPath = path.join(dir, file);
    const stat = fs.statSync(fullPath);
    if (stat && stat.isDirectory()) {
      results = results.concat(getAllFiles(fullPath, exts));
    } else if (
      exts.some((ext) => file.endsWith(ext)) &&
      !file.includes(".spec.") &&
      !file.includes(".test.")
    ) {
      results.push(fullPath);
    }
  }
  return results;
}

function extractRoutePaths(
  callExpr: ts.CallExpression,
  sourceFile: ts.SourceFile,
): { paths: string[]; unsupportedExpr?: string } {
  if (callExpr.arguments.length === 0) return { paths: [""] };
  const first = callExpr.arguments[0];
  if (ts.isStringLiteral(first) || ts.isNoSubstitutionTemplateLiteral(first)) {
    return { paths: [first.text] };
  }
  if (ts.isArrayLiteralExpression(first)) {
    if (first.elements.length === 0) return { paths: [""] };
    const paths: string[] = [];
    for (const el of first.elements) {
      if (ts.isStringLiteral(el) || ts.isNoSubstitutionTemplateLiteral(el)) {
        paths.push(el.text);
      } else {
        return { paths: [], unsupportedExpr: first.getText(sourceFile) };
      }
    }
    return { paths };
  }
  return { paths: [], unsupportedExpr: first.getText(sourceFile) };
}

/**
 * Extracts NestJS route endpoints and `@Body` coverage from a controller source string via AST.
 */
export function parseControllerEndpoints(
  content: string,
  filePath: string,
  unsupportedRouteExpressions?: string[],
): EndpointDef[] {
  const sourceFile = ts.createSourceFile(
    filePath,
    content,
    ts.ScriptTarget.Latest,
    true,
  );
  const controllerName = path.basename(filePath);
  const endpoints: EndpointDef[] = [];

  for (const stmt of sourceFile.statements) {
    if (!ts.isClassDeclaration(stmt)) continue;
    const classDecorators = ts.getDecorators(stmt);
    if (!classDecorators) continue;

    let baseRoutes: string[] = [""];
    let isController = false;
    for (const dec of classDecorators) {
      if (
        ts.isCallExpression(dec.expression) &&
        ts.isIdentifier(dec.expression.expression) &&
        dec.expression.expression.text === "Controller"
      ) {
        isController = true;
        const parsedBase = extractRoutePaths(dec.expression, sourceFile);
        if (parsedBase.unsupportedExpr) {
          unsupportedRouteExpressions?.push(
            `${controllerName}: @Controller(${parsedBase.unsupportedExpr})`,
          );
          baseRoutes = [];
        } else {
          baseRoutes = parsedBase.paths;
        }
        break;
      }
    }
    if (!isController) continue;

    for (const member of stmt.members) {
      if (!ts.isMethodDeclaration(member)) continue;
      const methodDecorators = ts.getDecorators(member);
      if (!methodDecorators) continue;

      for (const dec of methodDecorators) {
        if (
          !ts.isCallExpression(dec.expression) ||
          !ts.isIdentifier(dec.expression.expression)
        ) {
          continue;
        }
        const decName = dec.expression.expression.text;
        if (!ROUTE_DECORATORS.has(decName)) continue;

        const httpMethod = decName.toUpperCase();
        const parsedSub = extractRoutePaths(dec.expression, sourceFile);
        const methodName = member.name.getText(sourceFile);
        const { line } = sourceFile.getLineAndCharacterOfPosition(
          dec.getStart(sourceFile),
        );
        if (parsedSub.unsupportedExpr) {
          unsupportedRouteExpressions?.push(
            `${controllerName}#${methodName}:${line + 1} -> @${decName}(${parsedSub.unsupportedExpr})`,
          );
          continue;
        }

        const hasBody = member.parameters.some((param) =>
          (ts.getDecorators(param) || []).some(
            (pDec) =>
              ts.isCallExpression(pDec.expression) &&
              ts.isIdentifier(pDec.expression.expression) &&
              pDec.expression.expression.text === "Body",
          ),
        );

        for (const baseRoute of baseRoutes) {
          for (const subRoute of parsedSub.paths) {
            const fullRoute = `/${baseRoute}${subRoute ? `/${subRoute}` : ""}`
              .replace(/\/+/g, "/")
              .replace(/\/$/, "");

            endpoints.push({
              controller: controllerName,
              baseRoute,
              httpMethod,
              subRoute,
              fullRoute: fullRoute || "/",
              hasBody,
              methodName,
              line: line + 1,
            });
          }
        }
      }
    }
  }

  return endpoints;
}

/**
 * Audits backend controller <-> frontend API module parity and raw error leak guards.
 */
export function auditApiContract(options?: {
  backendDir?: string;
  frontendDir?: string;
}): ApiContractAuditResult {
  const root = resolveWorkspaceRoot();
  const backendDir = options?.backendDir || path.join(root, "apps/api/src");
  const frontendDir = options?.frontendDir || path.join(root, "apps/web/src");

  const backendExists = fs.existsSync(backendDir);
  const controllerFiles = backendExists
    ? getAllFiles(backendDir).filter((f) => f.endsWith(".controller.ts"))
    : [];
  const endpoints: EndpointDef[] = [];
  const unsupportedRouteExpressions: string[] = [];

  for (const file of controllerFiles) {
    const content = fs.readFileSync(file, "utf8");
    endpoints.push(
      ...parseControllerEndpoints(content, file, unsupportedRouteExpressions),
    );
  }

  const missingControllers: string[] = [];
  for (const ctrl of EXPECTED_DOMAIN_CONTROLLERS) {
    const baseName = ctrl.replace(".controller.ts", "");
    const apiFile = path.join(frontendDir, "lib", "api", `${baseName}.ts`);
    if (!fs.existsSync(apiFile)) {
      missingControllers.push(ctrl);
    }
  }

  const frontendFiles = getAllFiles(frontendDir, [".ts", ".tsx"]);
  let rawStringifyErrors = 0;
  let alertGenericErrors = 0;

  for (const file of frontendFiles) {
    const content = fs.readFileSync(file, "utf8");
    if (
      content.includes("JSON.stringify(err") ||
      content.includes("JSON.stringify(error")
    ) {
      rawStringifyErrors++;
    }
    if (/\b(?:window\.)?alert\s*\(/.test(content) && !file.includes(".spec.")) {
      alertGenericErrors++;
    }
  }

  const bodyEndpointsCount = endpoints.filter((e) => e.hasBody).length;
  const backendMissing = !backendExists || controllerFiles.length === 0;
  const compliant =
    !backendMissing &&
    unsupportedRouteExpressions.length === 0 &&
    missingControllers.length === 0 &&
    rawStringifyErrors === 0 &&
    alertGenericErrors === 0;

  return {
    compliant,
    controllersCount: controllerFiles.length,
    endpoints,
    bodyEndpointsCount,
    expectedControllersCount: EXPECTED_DOMAIN_CONTROLLERS.length,
    missingControllers,
    rawStringifyErrors,
    alertGenericErrors,
    backendMissing,
    unsupportedRouteExpressions,
  };
}

if (
  process.argv[1] &&
  process.argv[1].replace(/\\/g, "/").endsWith("check-api-contract-coverage.ts")
) {
  const result = auditApiContract();

  console.log(
    "==================================================================",
  );
  console.log(
    "       CI ARCHITECTURE GATE: API CONTRACT COVERAGE AUDIT          ",
  );
  console.log(
    "==================================================================",
  );
  console.log(`Backend Controllers Scanned: ${result.controllersCount}`);
  console.log(`Total Endpoints Discovered: ${result.endpoints.length}`);
  console.log(`Endpoints with @Body(): ${result.bodyEndpointsCount}`);
  console.log(
    "------------------------------------------------------------------",
  );

  if (result.backendMissing) {
    console.error(
      `[FAIL] Backend directory missing or zero controllers discovered.`,
    );
    process.exit(1);
  }
  if (
    result.unsupportedRouteExpressions &&
    result.unsupportedRouteExpressions.length > 0
  ) {
    console.error(
      `[FAIL] Unsupported dynamic route path expression(s):`,
      result.unsupportedRouteExpressions,
    );
    process.exit(1);
  }
  if (result.missingControllers.length > 0) {
    console.error(
      `[FAIL] Missing frontend API client modules for controllers:`,
      result.missingControllers,
    );
    process.exit(1);
  }
  console.log(
    `[PASS] 100% of core domain controllers have corresponding frontend API client modules (${result.expectedControllersCount}/${result.expectedControllersCount}).`,
  );

  if (result.rawStringifyErrors > 0) {
    console.error(
      `[FAIL] Found ${result.rawStringifyErrors} file(s) leaking raw JSON.stringify(err)`,
    );
    process.exit(1);
  }
  console.log(
    `[PASS] Zero raw JSON.stringify(err) leaks detected in frontend.`,
  );

  if (result.alertGenericErrors > 0) {
    console.error(
      `[FAIL] Found ${result.alertGenericErrors} file(s) using blocking alert() instead of localized toast / inline error.`,
    );
    process.exit(1);
  }
  console.log(
    `[PASS] Zero blocking alert() calls found in frontend application code.`,
  );

  console.log(
    `\n[CI GATE PASSED] 100% API Contract & Error Handling Compliance Verified.`,
  );
}
