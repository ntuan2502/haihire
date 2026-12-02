import * as fs from "node:fs";
import * as path from "node:path";
import ts from "typescript";
import { PERMISSION_LIST } from "../packages/shared/src/permissions.ts";

export interface EndpointAudit {
  controller: string;
  controllerFile: string;
  methodName: string;
  httpMethod: string;
  fullRoute: string;
  hasJwtGuard: boolean;
  hasRolesGuard: boolean;
  permission: string | null;
  permissionSource: "method" | "class" | "none";
  isPublic: boolean;
  line: number;
}

type GuardToken =
  | "JWT"
  | "OPTIONAL_JWT"
  | "ROLES"
  | "TENANT"
  | "ACTIVE_TENANT"
  | `UNKNOWN:${string}`;

const HTTP_METHOD_DECORATORS = new Set([
  "Get",
  "Post",
  "Put",
  "Patch",
  "Delete",
  "Sse",
]);

const VALID_PERMISSIONS = new Set<string>(PERMISSION_LIST);
const backendDir = path.resolve(__dirname, "../apps/api/src");

function getAllFiles(dir: string, ext = ".ts"): string[] {
  let results: string[] = [];
  const list = fs.readdirSync(dir);
  for (const file of list) {
    const fullPath = path.join(dir, file);
    const stat = fs.statSync(fullPath);
    if (stat && stat.isDirectory()) {
      results = results.concat(getAllFiles(fullPath, ext));
    } else if (file.endsWith(ext) && !file.endsWith(".spec.ts")) {
      results.push(fullPath);
    }
  }
  return results;
}

function getDecoratorCalls(
  node: ts.Node,
  sourceFile: ts.SourceFile,
): Array<{
  name: string;
  args: readonly ts.Expression[];
  decorator: ts.Decorator;
}> {
  if (!ts.canHaveDecorators(node)) return [];
  const decorators = ts.getDecorators(node);
  if (!decorators) return [];

  const parsed: Array<{
    name: string;
    args: readonly ts.Expression[];
    decorator: ts.Decorator;
  }> = [];
  for (const decorator of decorators) {
    if (!ts.isCallExpression(decorator.expression)) continue;
    const expr = decorator.expression;
    const calleeName = ts.isIdentifier(expr.expression)
      ? expr.expression.text
      : expr.expression.getText(sourceFile);
    parsed.push({ name: calleeName, args: expr.arguments, decorator });
  }
  return parsed;
}

function readStringLiteral(node: ts.Expression | undefined): string | null {
  if (!node) return null;
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
    return node.text;
  }
  return null;
}

function classifyGuardArg(
  arg: ts.Expression,
  sourceFile: ts.SourceFile,
): GuardToken {
  if (ts.isCallExpression(arg)) {
    const callee = ts.isIdentifier(arg.expression)
      ? arg.expression.text
      : arg.expression.getText(sourceFile);
    if (callee === "AuthGuard") {
      const strategy = readStringLiteral(arg.arguments[0]);
      if (strategy === "jwt") return "JWT";
      return `UNKNOWN:AuthGuard(${strategy ?? "unknown"})`;
    }
    return `UNKNOWN:${arg.getText(sourceFile)}`;
  }

  if (ts.isIdentifier(arg)) {
    switch (arg.text) {
      case "JwtAuthGuard":
        return "JWT";
      case "OptionalJwtAuthGuard":
        return "OPTIONAL_JWT";
      case "RolesGuard":
        return "ROLES";
      case "TenantGuard":
        return "TENANT";
      case "ActiveTenantGuard":
        return "ACTIVE_TENANT";
      default:
        return `UNKNOWN:${arg.text}`;
    }
  }

  return `UNKNOWN:${arg.getText(sourceFile)}`;
}

function extractGuardOrder(
  decorators: ReturnType<typeof getDecoratorCalls>,
  sourceFile: ts.SourceFile,
): GuardToken[] {
  const useGuardsDecorators = decorators.filter(
    (dec) => dec.name === "UseGuards",
  );
  const guards: GuardToken[] = [];
  // Stacked TypeScript/Nest decorators evaluate bottom-up, so reverse @UseGuards groups within a scope
  for (let i = useGuardsDecorators.length - 1; i >= 0; i--) {
    for (const arg of useGuardsDecorators[i].args) {
      guards.push(classifyGuardArg(arg, sourceFile));
    }
  }
  return guards;
}

function extractPermissions(decorators: ReturnType<typeof getDecoratorCalls>): {
  single: { value: string | null; invalidExpr: boolean };
  any: { values: string[]; invalidExpr: boolean };
} {
  let singleValue: string | null = null;
  let singleInvalid = false;
  let anyValues: string[] = [];
  let anyInvalid = false;

  // Stacked TypeScript/Nest decorators evaluate bottom-up, so the upper declaration wins at runtime
  for (const dec of [...decorators].reverse()) {
    if (dec.name === "RequirePermission") {
      const literal = readStringLiteral(dec.args[0]);
      if (literal !== null) {
        singleValue = literal;
        singleInvalid = false;
      } else {
        singleInvalid = true;
      }
    } else if (dec.name === "RequireAnyPermission") {
      if (dec.args.length === 0) {
        anyInvalid = true;
        continue;
      }
      const values: string[] = [];
      let allLiterals = true;
      for (const arg of dec.args) {
        const literal = readStringLiteral(arg);
        if (literal === null) {
          allLiterals = false;
          break;
        }
        values.push(literal);
      }
      if (allLiterals) {
        anyValues = values;
        anyInvalid = false;
      } else {
        anyInvalid = true;
      }
    }
  }

  return {
    single: { value: singleValue, invalidExpr: singleInvalid },
    any: { values: anyValues, invalidExpr: anyInvalid },
  };
}

export function parseControllerContent(
  content: string,
  file: string = "dummy.controller.ts",
): {
  endpoints: EndpointAudit[];
  violations: string[];
} {
  const sourceFile = ts.createSourceFile(
    file,
    content,
    ts.ScriptTarget.Latest,
    true,
  );
  const controllerName = path.basename(file);
  const controllerFile = path
    .relative(path.resolve(__dirname, ".."), file)
    .replace(/\\/g, "/");
  const endpoints: EndpointAudit[] = [];
  const violations: string[] = [];

  for (const stmt of sourceFile.statements) {
    if (!ts.isClassDeclaration(stmt)) continue;

    const classDecorators = getDecoratorCalls(stmt, sourceFile);
    const controllerDec = classDecorators.find((d) => d.name === "Controller");
    if (!controllerDec) continue;

    const baseRoute = readStringLiteral(controllerDec.args[0]) ?? "";
    const classGuards = extractGuardOrder(classDecorators, sourceFile);
    const classPermInfo = extractPermissions(classDecorators);
    const classPermissions = [
      ...(classPermInfo.single.value !== null
        ? [classPermInfo.single.value]
        : []),
      ...classPermInfo.any.values,
    ];

    if (classPermInfo.single.invalidExpr || classPermInfo.any.invalidExpr) {
      violations.push(
        `[INVALID_PERMISSION_DECORATOR] ${controllerName} has non-literal @RequirePermission() on class.`,
      );
    }
    for (const classPermission of classPermissions) {
      if (!VALID_PERMISSIONS.has(classPermission)) {
        violations.push(
          `[UNKNOWN_PERMISSION] ${controllerName} class declares unknown permission '${classPermission}' not in PERMISSION_LIST.`,
        );
      }
    }

    for (const member of stmt.members) {
      if (!ts.isMethodDeclaration(member)) continue;

      const methodDecorators = getDecoratorCalls(member, sourceFile);
      const routeDec = methodDecorators.find((d) =>
        HTTP_METHOD_DECORATORS.has(d.name),
      );
      if (!routeDec) continue;

      const httpMethod = routeDec.name.toUpperCase();
      const subRoute = readStringLiteral(routeDec.args[0]) ?? "";
      const methodName = member.name.getText(sourceFile);
      const methodGuards = extractGuardOrder(methodDecorators, sourceFile);
      const methodPermInfo = extractPermissions(methodDecorators);
      const methodPermissions = [
        ...(methodPermInfo.single.value !== null
          ? [methodPermInfo.single.value]
          : []),
        ...methodPermInfo.any.values,
      ];

      const line =
        sourceFile.getLineAndCharacterOfPosition(
          routeDec.decorator.getStart(sourceFile),
        ).line + 1;

      const combinedGuards = [...classGuards, ...methodGuards];
      const hasJwtGuard = combinedGuards.includes("JWT");
      const hasRolesGuard = combinedGuards.includes("ROLES");

      // Mirror RolesGuard precedence: PERMISSION_KEY (method over class) before ANY_PERMISSIONS_KEY (method over class)
      const effectiveSingle =
        methodPermInfo.single.value ?? classPermInfo.single.value;
      const singleSource: "method" | "class" | "none" =
        methodPermInfo.single.value !== null
          ? "method"
          : classPermInfo.single.value !== null
            ? "class"
            : "none";

      const effectiveAny =
        methodPermInfo.any.values.length > 0
          ? methodPermInfo.any.values
          : classPermInfo.any.values;
      const anySource: "method" | "class" | "none" =
        methodPermInfo.any.values.length > 0
          ? "method"
          : classPermInfo.any.values.length > 0
            ? "class"
            : "none";

      const effectivePermission =
        effectiveSingle !== null
          ? effectiveSingle
          : effectiveAny.length > 0
            ? effectiveAny.join(" | ")
            : null;
      const permissionSource: "method" | "class" | "none" =
        effectiveSingle !== null ? singleSource : anySource;

      const fullRoute = `/${baseRoute}${subRoute ? `/${subRoute}` : ""}`
        .replace(/\/+/g, "/")
        .replace(/\/$/, "");

      const endpoint: EndpointAudit = {
        controller: controllerName,
        controllerFile,
        methodName,
        httpMethod,
        fullRoute: fullRoute || "/",
        hasJwtGuard,
        hasRolesGuard,
        permission: effectivePermission,
        permissionSource,
        isPublic: !hasJwtGuard,
        line,
      };

      endpoints.push(endpoint);

      const label = `${endpoint.httpMethod} ${endpoint.fullRoute} (${endpoint.controller}#${endpoint.methodName}:${endpoint.line})`;

      if (methodPermInfo.single.invalidExpr || methodPermInfo.any.invalidExpr) {
        violations.push(
          `[INVALID_PERMISSION_DECORATOR] ${label} uses a non-literal @RequirePermission() expression!`,
        );
      }

      for (const methodPermission of methodPermissions) {
        if (!VALID_PERMISSIONS.has(methodPermission)) {
          violations.push(
            `[UNKNOWN_PERMISSION] ${label} requires unknown permission '${methodPermission}' not defined in PERMISSION_LIST!`,
          );
        }
      }

      if (effectivePermission !== null && !hasRolesGuard) {
        violations.push(
          `[MISSING ROLES_GUARD] ${label} requires '${effectivePermission}' but has no RolesGuard!`,
        );
      }

      if ((effectivePermission !== null || hasRolesGuard) && !hasJwtGuard) {
        violations.push(
          `[MISSING JWT_GUARD] ${label} requires '${effectivePermission ?? "RolesGuard"}' but has no strict JwtAuthGuard!`,
        );
      }

      const jwtIdx = combinedGuards.indexOf("JWT");
      const rolesIdx = combinedGuards.indexOf("ROLES");
      const tenantIdx = combinedGuards.indexOf("TENANT");
      const activeTenantIdx = combinedGuards.indexOf("ACTIVE_TENANT");

      if (rolesIdx !== -1 && jwtIdx !== -1 && jwtIdx > rolesIdx) {
        violations.push(
          `[INVALID_GUARD_ORDER] ${label} places RolesGuard before JwtAuthGuard!`,
        );
      }
      if (tenantIdx !== -1 && jwtIdx !== -1 && tenantIdx < jwtIdx) {
        violations.push(
          `[INVALID_GUARD_ORDER] ${label} places TenantGuard before JwtAuthGuard!`,
        );
      }
      if (tenantIdx !== -1 && rolesIdx !== -1 && tenantIdx > rolesIdx) {
        violations.push(
          `[INVALID_GUARD_ORDER] ${label} places RolesGuard before TenantGuard!`,
        );
      }
      if (activeTenantIdx !== -1 && jwtIdx !== -1 && activeTenantIdx < jwtIdx) {
        violations.push(
          `[INVALID_GUARD_ORDER] ${label} places ActiveTenantGuard before JwtAuthGuard!`,
        );
      }
      if (
        activeTenantIdx !== -1 &&
        rolesIdx !== -1 &&
        activeTenantIdx > rolesIdx
      ) {
        violations.push(
          `[INVALID_GUARD_ORDER] ${label} places RolesGuard before ActiveTenantGuard!`,
        );
      }
    }
  }

  return { endpoints, violations };
}

export function runPermissionAudit(scanDir: string = backendDir): {
  controllersScanned: number;
  endpoints: EndpointAudit[];
  permissionProtectedCount: number;
  classInheritedCount: number;
  methodExplicitCount: number;
  authenticatedOnlyCount: number;
  publicCount: number;
  violations: string[];
} {
  const controllerFiles = getAllFiles(scanDir).filter((f) =>
    f.endsWith(".controller.ts"),
  );

  const endpoints: EndpointAudit[] = [];
  const violations: string[] = [];

  for (const file of controllerFiles) {
    const content = fs.readFileSync(file, "utf8");
    const parsed = parseControllerContent(content, file);
    endpoints.push(...parsed.endpoints);
    violations.push(...parsed.violations);
  }

  const permissionProtectedCount = endpoints.filter(
    (e) => e.permission !== null,
  ).length;
  const classInheritedCount = endpoints.filter(
    (e) => e.permissionSource === "class",
  ).length;
  const methodExplicitCount = endpoints.filter(
    (e) => e.permissionSource === "method",
  ).length;
  const authenticatedOnlyCount = endpoints.filter(
    (e) => e.hasJwtGuard && e.permission === null,
  ).length;
  const publicCount = endpoints.filter((e) => !e.hasJwtGuard).length;

  return {
    controllersScanned: controllerFiles.length,
    endpoints,
    permissionProtectedCount,
    classInheritedCount,
    methodExplicitCount,
    authenticatedOnlyCount,
    publicCount,
    violations,
  };
}

if (
  process.argv[1] &&
  process.argv[1].replace(/\\/g, "/").endsWith("audit-permissions.ts")
) {
  const result = runPermissionAudit();

  console.log(
    "==================================================================",
  );
  console.log(
    "       CI ARCHITECTURE AUDIT: PERMISSIONS & ROLES GUARD SCAN       ",
  );
  console.log(
    "==================================================================",
  );
  console.log(`Controllers Scanned:          ${result.controllersScanned}`);
  console.log(`Total Endpoints Audited:      ${result.endpoints.length}`);
  console.log(
    `------------------------------------------------------------------`,
  );
  console.log(
    `Permission Protected:         ${result.permissionProtectedCount}`,
  );
  console.log(`  • Method-level explicit:    ${result.methodExplicitCount}`);
  console.log(`  • Class-level inherited:    ${result.classInheritedCount}`);
  console.log(`Authenticated Only (no perm): ${result.authenticatedOnlyCount}`);
  console.log(`Public (no auth required):    ${result.publicCount}`);
  console.log(
    `==================================================================`,
  );

  console.log("\n📋 Class-Level Inherited Endpoints Breakdown:");
  for (const ep of result.endpoints.filter(
    (e) => e.permissionSource === "class",
  )) {
    console.log(
      `  • ${ep.controller}#${ep.methodName.padEnd(20)} [${ep.httpMethod.padEnd(6)}] ${ep.fullRoute.padEnd(30)} -> '${ep.permission}' (Class Inherited)`,
    );
  }

  if (result.violations.length > 0) {
    console.error("\n❌ VIOLATIONS FOUND:");
    for (const v of result.violations) {
      console.error(`  - ${v}`);
    }
    process.exit(1);
  }

  console.log(
    "\n✅ [AUDIT PASSED] 100% of permission-guarded routes have valid JwtAuthGuard & RolesGuard backing.",
  );
}
