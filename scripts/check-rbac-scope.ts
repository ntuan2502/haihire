#!/usr/bin/env tsx
import * as fs from "node:fs";
import * as path from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";

export interface RbacScopeViolation {
  rule:
    | "backend-centralization"
    | "frontend-two-tier-view"
    | "frontend-query-gating";
  file: string;
  line: number;
  message: string;
}

export interface RbacScopeAuditResult {
  backendFilesScanned: number;
  frontendFilesScanned: number;
  workspaceFilesScanned: number;
  violations: RbacScopeViolation[];
}

const BACKEND_PERM_HELPERS = new Set([
  "hasWorkspacePermission",
  "resolvePermission",
  "resolveUserWorkspacePermission",
  "hasPermission",
]);

const SCOPED_VIEW_PERMISSIONS = new Set(["application:view", "interview:view"]);

const FRONTEND_SINGLE_PERM_HOOKS = new Set([
  "useHasPermission",
  "usePermissionState",
]);

const CROSS_DOMAIN_QUERY_HOOKS = new Set([
  "useAllJobs",
  "useOpenJobs",
  "useEmailTemplates",
  "useEmailFlows",
  "useOrgMembers",
  "useAuditLogsQuery",
  "useRolePermissionsMatrix",
]);

function walkFiles(
  dir: string,
  extensions: readonly string[],
  excludePredicate: (fullPath: string) => boolean,
): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (
        entry.name === "node_modules" ||
        entry.name === ".next" ||
        entry.name === "dist"
      ) {
        continue;
      }
      results.push(...walkFiles(fullPath, extensions, excludePredicate));
    } else if (
      extensions.some((ext) => entry.name.endsWith(ext)) &&
      !excludePredicate(fullPath)
    ) {
      results.push(fullPath);
    }
  }
  return results;
}

function getCalleeName(expr: ts.LeftHandSideExpression): string {
  if (ts.isIdentifier(expr)) return expr.text;
  if (ts.isPropertyAccessExpression(expr)) return expr.name.text;
  return "";
}

function getStringLiteralValue(node: ts.Expression | undefined): string | null {
  if (!node) return null;
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
    return node.text;
  }
  return null;
}

function hasEnabledOption(
  args: readonly ts.Expression[],
  sourceFile: ts.SourceFile,
): boolean {
  return args.some(
    (arg) =>
      ts.isObjectLiteralExpression(arg) &&
      arg.properties.some((prop) => {
        if (ts.isShorthandPropertyAssignment(prop)) {
          return prop.name.text === "enabled";
        }
        if (ts.isPropertyAssignment(prop)) {
          const name = ts.isIdentifier(prop.name)
            ? prop.name.text
            : ts.isStringLiteral(prop.name)
              ? prop.name.text
              : prop.name.getText(sourceFile);
          if (name !== "enabled") return false;
          const init = prop.initializer;
          if (init.kind === ts.SyntaxKind.TrueKeyword) return false;
          if (ts.isIdentifier(init) && init.text === "undefined") return false;
          return true;
        }
        return false;
      }),
  );
}

function hasAllowComment(sourceText: string, lineOneBased: number): boolean {
  const lines = sourceText.split(/\r?\n/);
  const current = lines[lineOneBased - 1] ?? "";
  const prev = lines[lineOneBased - 2] ?? "";
  return (
    current.includes("rbac-scope-allow:") || prev.includes("rbac-scope-allow:")
  );
}

function toRelPosix(rootDir: string, filePath: string): string {
  return path.relative(rootDir, filePath).replace(/\\/g, "/");
}

export function scanBackendContent(
  filePath: string,
  content: string,
): RbacScopeViolation[] {
  const violations: RbacScopeViolation[] = [];
  const sourceFile = ts.createSourceFile(
    filePath,
    content,
    ts.ScriptTarget.Latest,
    true,
  );

  function visit(node: ts.Node) {
    if (ts.isCallExpression(node)) {
      const callee = getCalleeName(node.expression);
      if (BACKEND_PERM_HELPERS.has(callee)) {
        for (const arg of node.arguments) {
          const val = getStringLiteralValue(arg);
          if (val && SCOPED_VIEW_PERMISSIONS.has(val)) {
            const { line } = sourceFile.getLineAndCharacterOfPosition(
              node.getStart(sourceFile),
            );
            const lineNum = line + 1;
            if (!hasAllowComment(content, lineNum)) {
              violations.push({
                rule: "backend-centralization",
                file: filePath,
                line: lineNum,
                message: `Direct '${callee}(..., "${val}")' check is forbidden; use resolveWorkspaceReadScope() from auth/workspace-permission.util.ts.`,
              });
            }
          }
        }
      }
    }
    ts.forEachChild(node, visit);
  }

  visit(sourceFile);
  return violations;
}

export function scanFrontendContent(
  filePath: string,
  content: string,
  isWorkspaceRoute: boolean,
): RbacScopeViolation[] {
  const violations: RbacScopeViolation[] = [];
  const sourceFile = ts.createSourceFile(
    filePath,
    content,
    ts.ScriptTarget.Latest,
    true,
    filePath.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );

  function visit(node: ts.Node) {
    if (ts.isCallExpression(node)) {
      const callee = getCalleeName(node.expression);

      if (FRONTEND_SINGLE_PERM_HOOKS.has(callee)) {
        const permArg = getStringLiteralValue(node.arguments[0]);
        if (permArg && SCOPED_VIEW_PERMISSIONS.has(permArg)) {
          const { line } = sourceFile.getLineAndCharacterOfPosition(
            node.getStart(sourceFile),
          );
          const lineNum = line + 1;
          if (!hasAllowComment(content, lineNum)) {
            violations.push({
              rule: "frontend-two-tier-view",
              file: filePath,
              line: lineNum,
              message: `Direct '${callee}("${permArg}")' omits scoped view tier; use useHasAnyPermission / useAnyPermissionState with the assigned/own permission.`,
            });
          }
        }
      }

      if (isWorkspaceRoute && CROSS_DOMAIN_QUERY_HOOKS.has(callee)) {
        if (!hasEnabledOption(node.arguments, sourceFile)) {
          const { line } = sourceFile.getLineAndCharacterOfPosition(
            node.getStart(sourceFile),
          );
          const lineNum = line + 1;
          if (!hasAllowComment(content, lineNum)) {
            violations.push({
              rule: "frontend-query-gating",
              file: filePath,
              line: lineNum,
              message: `Workspace hook '${callee}()' must pass an options object with 'enabled' gated by permission state.`,
            });
          }
        }
      }
    }
    ts.forEachChild(node, visit);
  }

  visit(sourceFile);
  return violations;
}

export function auditRbacScope(options?: {
  rootDir?: string;
}): RbacScopeAuditResult {
  const rootDir = path.resolve(options?.rootDir ?? path.join(__dirname, ".."));
  const apiSrcDir = path.join(rootDir, "apps", "api", "src");
  const webSrcDir = path.join(rootDir, "apps", "web", "src");
  const workspaceDir = path.join(webSrcDir, "app", "(workspace)");

  const backendFiles = walkFiles(apiSrcDir, [".ts"], (fullPath) => {
    const posix = toRelPosix(rootDir, fullPath);
    return (
      posix.endsWith(".spec.ts") ||
      posix.endsWith(".e2e-spec.ts") ||
      posix === "apps/api/src/auth/workspace-permission.util.ts"
    );
  });

  const frontendFiles = walkFiles(webSrcDir, [".ts", ".tsx"], (fullPath) => {
    const posix = toRelPosix(rootDir, fullPath);
    return posix.includes(".spec.") || posix.includes(".test.");
  });

  const violations: RbacScopeViolation[] = [];

  for (const file of backendFiles) {
    const rel = toRelPosix(rootDir, file);
    const content = fs.readFileSync(file, "utf8");
    violations.push(...scanBackendContent(rel, content));
  }

  let workspaceFilesScanned = 0;
  for (const file of frontendFiles) {
    const rel = toRelPosix(rootDir, file);
    const isWorkspaceRoute = path
      .resolve(file)
      .startsWith(path.resolve(workspaceDir) + path.sep);
    if (isWorkspaceRoute) {
      workspaceFilesScanned += 1;
    }
    const content = fs.readFileSync(file, "utf8");
    violations.push(...scanFrontendContent(rel, content, isWorkspaceRoute));
  }

  return {
    backendFilesScanned: backendFiles.length,
    frontendFilesScanned: frontendFiles.length,
    workspaceFilesScanned,
    violations,
  };
}

function main() {
  const result = auditRbacScope();
  console.log(
    "==================================================================",
  );
  console.log(
    "        CI ARCHITECTURE GATE: RBAC SCOPE & QUERY GATING           ",
  );
  console.log(
    "==================================================================",
  );
  console.log(`Backend files scanned:   ${result.backendFilesScanned}`);
  console.log(`Frontend files scanned:  ${result.frontendFilesScanned}`);
  console.log(`Workspace route files:   ${result.workspaceFilesScanned}`);
  console.log(`Violations found:        ${result.violations.length}`);
  console.log(
    "------------------------------------------------------------------",
  );

  if (result.violations.length > 0) {
    for (const v of result.violations) {
      console.error(`❌ [${v.rule}] ${v.file}:${v.line} — ${v.message}`);
    }
    process.exit(1);
  }

  console.log(
    "✅ [CI GATE PASSED] All RBAC scope checks and workspace query gates comply.",
  );
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  main();
}
