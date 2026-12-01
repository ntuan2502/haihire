import * as fs from "node:fs";
import * as path from "node:path";
import ts from "typescript";

export interface Violation {
  file: string;
  line: number;
  decorator: "Body" | "Query";
  snippet: string;
}

export interface DtoPipeCoverageResult {
  compliant: boolean;
  totalControllers: number;
  totalPiped: number;
  totalQueryPiped: number;
  violations: Violation[];
}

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

function findControllers(dir: string): string[] {
  const list: string[] = [];
  if (!fs.existsSync(dir)) return list;
  const items = fs.readdirSync(dir);
  for (const item of items) {
    const fullPath = path.join(dir, item);
    const stat = fs.statSync(fullPath);
    if (stat.isDirectory()) {
      list.push(...findControllers(fullPath));
    } else if (
      item.endsWith(".controller.ts") &&
      !item.endsWith(".spec.ts") &&
      !item.endsWith(".test.ts")
    ) {
      list.push(fullPath);
    }
  }
  return list;
}

function isDtoPipeCall(expr: ts.Expression): boolean {
  return (
    ts.isCallExpression(expr) &&
    ts.isIdentifier(expr.expression) &&
    expr.expression.text === "DtoPipe"
  );
}

/**
 * Inspects a TypeScript controller source string and verifies that every `@Body`
 * and `@Query` parameter decorator passes a `DtoPipe(...)` validator.
 */
export function auditControllerDtoPipeSource(
  sourceText: string,
  filePath: string,
): {
  bodyPiped: number;
  queryPiped: number;
  violations: Violation[];
} {
  const sourceFile = ts.createSourceFile(
    filePath,
    sourceText,
    ts.ScriptTarget.Latest,
    true,
  );
  const paramBindingMap = new Map<string, "Body" | "Query">();
  const nestCommonNamespaces = new Set<string>();
  let hasNestCommonImport = false;

  for (const stmt of sourceFile.statements) {
    if (
      ts.isImportDeclaration(stmt) &&
      ts.isStringLiteral(stmt.moduleSpecifier) &&
      stmt.moduleSpecifier.text === "@nestjs/common"
    ) {
      hasNestCommonImport = true;
      const bindings = stmt.importClause?.namedBindings;
      if (bindings && ts.isNamedImports(bindings)) {
        for (const spec of bindings.elements) {
          const origName = (spec.propertyName ?? spec.name).text;
          if (origName === "Body" || origName === "Query") {
            paramBindingMap.set(spec.name.text, origName);
          }
        }
      } else if (bindings && ts.isNamespaceImport(bindings)) {
        nestCommonNamespaces.add(bindings.name.text);
      }
    }
  }
  if (!hasNestCommonImport) {
    paramBindingMap.set("Body", "Body");
    paramBindingMap.set("Query", "Query");
  }

  let bodyPiped = 0;
  let queryPiped = 0;
  const violations: Violation[] = [];
  const relativeFile = path.isAbsolute(filePath)
    ? path.relative(process.cwd(), filePath)
    : filePath;

  const visit = (node: ts.Node): void => {
    if (ts.isParameter(node)) {
      const decorators = ts.getDecorators(node);
      if (decorators) {
        for (const decorator of decorators) {
          const expr = decorator.expression;
          if (!ts.isCallExpression(expr)) {
            continue;
          }
          let decoratorName: "Body" | "Query" | undefined;
          if (ts.isIdentifier(expr.expression)) {
            decoratorName = paramBindingMap.get(expr.expression.text);
          } else if (
            ts.isPropertyAccessExpression(expr.expression) &&
            ts.isIdentifier(expr.expression.expression) &&
            nestCommonNamespaces.has(expr.expression.expression.text)
          ) {
            const memberName = expr.expression.name.text;
            if (memberName === "Body" || memberName === "Query") {
              decoratorName = memberName;
            }
          }
          if (!decoratorName) {
            continue;
          }

          const hasDtoPipe = expr.arguments.some(isDtoPipeCall);
          if (hasDtoPipe) {
            if (decoratorName === "Body") {
              bodyPiped++;
            } else {
              queryPiped++;
            }
          } else {
            const { line } = sourceFile.getLineAndCharacterOfPosition(
              decorator.getStart(sourceFile),
            );
            violations.push({
              file: relativeFile,
              line: line + 1,
              decorator: decoratorName,
              snippet: decorator.getText(sourceFile).replace(/\s+/g, " "),
            });
          }
        }
      }
    }
    ts.forEachChild(node, visit);
  };

  visit(sourceFile);
  return { bodyPiped, queryPiped, violations };
}

/**
 * Scans all NestJS controllers under `baseDir` for `@Body(...)` and `@Query(...)`
 * `DtoPipe(...)` validation coverage using the TypeScript AST.
 */
export function checkDtoPipeCoverage(baseDir?: string): DtoPipeCoverageResult {
  const root = resolveWorkspaceRoot();
  const targetDir = baseDir || path.resolve(root, "apps/api/src");
  const controllers = findControllers(targetDir);
  const violations: Violation[] = [];
  let totalPiped = 0;
  let totalQueryPiped = 0;

  for (const file of controllers) {
    const content = fs.readFileSync(file, "utf-8");
    const res = auditControllerDtoPipeSource(content, file);
    totalPiped += res.bodyPiped;
    totalQueryPiped += res.queryPiped;
    violations.push(...res.violations);
  }

  return {
    compliant: violations.length === 0,
    totalControllers: controllers.length,
    totalPiped,
    totalQueryPiped,
    violations,
  };
}

// Standalone execution
if (
  process.argv[1] &&
  process.argv[1].replace(/\\/g, "/").endsWith("check-dtopipe-coverage.ts")
) {
  console.log(
    "==================================================================",
  );
  console.log(
    "      CI ARCHITECTURE GATE: DTOPIPE VALIDATION COVERAGE CHECK     ",
  );
  console.log(
    "==================================================================",
  );

  const result = checkDtoPipeCoverage();

  console.log(`Controllers Scanned: ${result.totalControllers}`);
  console.log(
    `Properly Piped Endpoints (@Body(DtoPipe)): ${result.totalPiped}`,
  );
  console.log(
    `Properly Piped Query Endpoints (@Query(DtoPipe)): ${result.totalQueryPiped}`,
  );

  if (!result.compliant) {
    console.error(
      `\n[CI GATE FAILED] Found ${result.violations.length} unpiped @Body/@Query parameter(s):`,
    );
    for (const v of result.violations) {
      console.error(`  - ${v.file}:${v.line} -> ${v.snippet}`);
    }
    console.error(
      "\nRemediation: Wrap DTOs or Zod schemas with DtoPipe(<DtoOrSchema>) in @Body / @Query decorators.",
    );
    process.exit(1);
  } else {
    console.log(
      `\n[CI GATE PASSED] 100% of @Body() and @Query() parameters are protected by DtoPipe.`,
    );
  }
}
