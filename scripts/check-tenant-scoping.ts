#!/usr/bin/env tsx
import * as fs from "node:fs";
import * as path from "node:path";
import ts from "typescript";
import {
  MODELS_WITHOUT_ORG_COLUMN,
  NON_TENANT_SCOPED_FILES,
  TENANT_SCOPED_MODULES,
  SAFE_QUERY_PATTERNS,
} from "./tenant-scoping.config.ts";

export interface QueryViolation {
  file: string;
  line: number;
  model: string;
  method?: string;
  snippet: string;
  reason: string;
}

export interface TenantScopingAuditResult {
  compliant: boolean;
  totalFiles: number;
  totalQueries: number;
  safeQueries: number;
  unsafeQueries: number;
  explicitFilterCount: number;
  modelWhitelistCount: number;
  parentGuardCount: number;
  patternMatchCount: number;
  violations: QueryViolation[];
  scannedFiles: string[];
}

const PRISMA_CLIENT_IDENTIFIERS = new Set([
  "prisma",
  "tx",
  "db",
  "rootDb",
  "txDb",
  "dbClient",
]);

const PRISMA_WRAPPER_METHODS = new Set([
  "withTenantRls",
  "withSystemRlsBypass",
  "$transaction",
  "transaction",
  "$connect",
  "$disconnect",
  "$on",
  "$use",
  "$extends",
]);

const RAW_SQL_METHODS = new Set([
  "$queryRaw",
  "$executeRaw",
  "$queryRawUnsafe",
  "$executeRawUnsafe",
]);

const PRISMA_MODEL_METHODS = new Set([
  "findUnique",
  "findUniqueOrThrow",
  "findFirst",
  "findFirstOrThrow",
  "findMany",
  "create",
  "createMany",
  "createManyAndReturn",
  "update",
  "updateMany",
  "updateManyAndReturn",
  "upsert",
  "delete",
  "deleteMany",
  "count",
  "aggregate",
  "groupBy",
]);

const EXCLUDED_OBJECT_KEYS = new Set(["select", "orderBy"]);

/** Determines the repository root regardless of current working directory. */
function getWorkspaceRoot(): string {
  let curr = process.cwd();
  while (curr && curr !== path.dirname(curr)) {
    if (fs.existsSync(path.resolve(curr, "pnpm-workspace.yaml"))) return curr;
    curr = path.dirname(curr);
  }
  return path.resolve(import.meta.dirname, "..");
}

function normalizeRelativePath(filePath: string): string {
  const root = getWorkspaceRoot();
  const relative = path.relative(root, filePath);
  return relative.replace(/\\/g, "/");
}

/**
 * Recursively discovers all non-test `.ts` source files inside tenant-scoped modules
 * (including controllers, services, processors, and utilities).
 */
export function findTenantServiceFiles(baseDir?: string): string[] {
  const root = getWorkspaceRoot();
  const targetDir = baseDir || path.resolve(root, "apps/api/src");
  const result: string[] = [];
  if (!fs.existsSync(targetDir)) return result;

  function walk(currentDir: string): void {
    const entries = fs.readdirSync(currentDir);
    for (const entry of entries) {
      const fullPath = path.join(currentDir, entry);
      const stat = fs.statSync(fullPath);
      if (stat.isDirectory()) {
        walk(fullPath);
      } else if (
        entry.endsWith(".ts") &&
        !entry.endsWith(".spec.ts") &&
        !entry.endsWith(".test.ts") &&
        !entry.endsWith(".d.ts")
      ) {
        const normRel = normalizeRelativePath(fullPath);

        const isNonTenant = NON_TENANT_SCOPED_FILES.some((f) =>
          normRel.endsWith(f.replace(/\\/g, "/")),
        );
        if (isNonTenant) continue;

        if (normRel.startsWith("apps/api/src/")) {
          const isTenantModule = TENANT_SCOPED_MODULES.some(
            (mod) =>
              normRel.startsWith(`apps/api/src/${mod}/`) ||
              normRel.includes(`/${mod}/`),
          );
          if (!isTenantModule) continue;
        }

        result.push(fullPath);
      }
    }
  }

  walk(targetDir);
  return result.sort();
}

function isPrismaRoot(expr: ts.Expression): boolean {
  if (ts.isIdentifier(expr)) {
    return PRISMA_CLIENT_IDENTIFIERS.has(expr.text);
  }
  if (ts.isPropertyAccessExpression(expr)) {
    if (
      expr.expression.kind === ts.SyntaxKind.ThisKeyword &&
      PRISMA_CLIENT_IDENTIFIERS.has(expr.name.text)
    ) {
      return true;
    }
    if (expr.name.text === "db" && isPrismaRoot(expr.expression)) {
      return true;
    }
    if (
      expr.name.text === "public" &&
      ts.isPropertyAccessExpression(expr.expression) &&
      expr.expression.name.text === "orm" &&
      isPrismaRoot(expr.expression.expression)
    ) {
      return true;
    }
  }
  return false;
}

interface DetectedPrismaCall {
  node: ts.Node;
  modelName: string;
  methodName: string;
  isRaw: boolean;
  rawSqlText: string;
  args: readonly ts.Expression[];
}

function extractPrismaCall(node: ts.Node): DetectedPrismaCall | null {
  let callee: ts.Expression;
  let args: readonly ts.Expression[] = [];
  let rawSqlText = "";

  if (ts.isCallExpression(node)) {
    callee = node.expression;
    args = node.arguments;
    if (args.length > 0) {
      rawSqlText = args.map((a) => a.getText()).join(" ");
    }
  } else if (ts.isTaggedTemplateExpression(node)) {
    callee = node.tag;
    rawSqlText = node.template.getText();
  } else {
    return null;
  }

  if (!ts.isPropertyAccessExpression(callee)) {
    return null;
  }

  const methodName = callee.name.text;
  const receiver = callee.expression;

  // Direct wrapper or raw method on Prisma client: `prisma.$queryRaw`, `this.prisma.withTenantRls`
  if (isPrismaRoot(receiver)) {
    if (PRISMA_WRAPPER_METHODS.has(methodName)) {
      return null;
    }
    if (RAW_SQL_METHODS.has(methodName)) {
      return {
        node,
        modelName: "$raw",
        methodName,
        isRaw: true,
        rawSqlText,
        args,
      };
    }
    return null;
  }

  // Model delegate method: `this.prisma.candidate.findMany(...)` or `tx.application?.findMany(...)`
  if (
    ts.isPropertyAccessExpression(receiver) &&
    isPrismaRoot(receiver.expression) &&
    (PRISMA_MODEL_METHODS.has(methodName) ||
      !PRISMA_WRAPPER_METHODS.has(methodName))
  ) {
    const modelName = receiver.name.text;
    if (PRISMA_WRAPPER_METHODS.has(modelName)) {
      return null;
    }
    return {
      node,
      modelName,
      methodName,
      isRaw: false,
      rawSqlText: "",
      args,
    };
  }

  return null;
}

function getPropertyNameText(name: ts.PropertyName): string {
  if (
    ts.isIdentifier(name) ||
    ts.isStringLiteral(name) ||
    ts.isNumericLiteral(name)
  ) {
    return name.text;
  }
  return name.getText();
}

function isTenantFilterKey(key: string): boolean {
  return (
    key === "organizationId" ||
    key === "targetOrgId" ||
    key.startsWith("organizationId_") ||
    key.endsWith("_organizationId")
  );
}

function isModelWithoutOrg(modelName: string): boolean {
  const lower = modelName.toLowerCase();
  if (MODELS_WITHOUT_ORG_COLUMN.has(modelName)) return true;
  return Array.from(MODELS_WITHOUT_ORG_COLUMN).some(
    (m) => m.toLowerCase() === lower || lower === `${m.toLowerCase()}`,
  );
}

function getEnclosingMethodBoundary(node: ts.Node): ts.Node {
  let curr: ts.Node | undefined = node.parent;
  let lastFunctionLike: ts.Node = node.getSourceFile();
  while (curr) {
    if (
      ts.isMethodDeclaration(curr) ||
      ts.isFunctionDeclaration(curr) ||
      ts.isConstructorDeclaration(curr)
    ) {
      return curr;
    }
    if (ts.isArrowFunction(curr) || ts.isFunctionExpression(curr)) {
      lastFunctionLike = curr;
    }
    curr = curr.parent;
  }
  return lastFunctionLike;
}

function collectLocalInitializers(
  boundary: ts.Node,
  beforePos: number,
): Map<string, ts.Expression> {
  const vars = new Map<string, ts.Expression>();
  const visit = (n: ts.Node): void => {
    if (n.getStart() >= beforePos) return;
    if (
      ts.isVariableDeclaration(n) &&
      ts.isIdentifier(n.name) &&
      n.initializer &&
      n.initializer.getStart() < beforePos
    ) {
      vars.set(n.name.text, n.initializer);
    }
    ts.forEachChild(n, visit);
  };
  visit(boundary);
  return vars;
}

function exprContainsTenantFilter(
  expr: ts.Node,
  localVars: Map<string, ts.Expression>,
  visitedVars: Set<string>,
  inExcludedSubtree = false,
): boolean {
  if (inExcludedSubtree) return false;

  if (ts.isPropertyAssignment(expr)) {
    const key = getPropertyNameText(expr.name);
    if (EXCLUDED_OBJECT_KEYS.has(key)) {
      return false;
    }
    if (isTenantFilterKey(key)) {
      return true;
    }
    return exprContainsTenantFilter(
      expr.initializer,
      localVars,
      visitedVars,
      false,
    );
  }

  if (ts.isShorthandPropertyAssignment(expr)) {
    if (isTenantFilterKey(expr.name.text)) {
      return true;
    }
    const referenced = localVars.get(expr.name.text);
    if (referenced && !visitedVars.has(expr.name.text)) {
      visitedVars.add(expr.name.text);
      return exprContainsTenantFilter(
        referenced,
        localVars,
        visitedVars,
        false,
      );
    }
    return false;
  }

  if (ts.isIdentifier(expr)) {
    if (isTenantFilterKey(expr.text)) {
      return true;
    }
    const referenced = localVars.get(expr.text);
    if (referenced && !visitedVars.has(expr.text)) {
      visitedVars.add(expr.text);
      return exprContainsTenantFilter(
        referenced,
        localVars,
        visitedVars,
        false,
      );
    }
    return false;
  }

  let found = false;
  ts.forEachChild(expr, (child) => {
    if (
      !found &&
      exprContainsTenantFilter(child, localVars, visitedVars, false)
    ) {
      found = true;
    }
  });
  return found;
}

function isParentCheckIdentifier(name: string): boolean {
  return (
    name === "organizationId" ||
    name === "appOrgId" ||
    name === "otherOrg" ||
    name === "tenantOrgId" ||
    name === "orgId" ||
    name === "targetOrgId"
  );
}

function expressionReferencesOrgIdCheck(node: ts.Node): boolean {
  let found = false;
  const visit = (n: ts.Node): void => {
    if (found) return;
    if (ts.isPropertyAccessExpression(n) && n.name.text === "organizationId") {
      found = true;
      return;
    }
    if (ts.isIdentifier(n) && isParentCheckIdentifier(n.text)) {
      found = true;
      return;
    }
    ts.forEachChild(n, visit);
  };
  visit(node);
  return found;
}

function subtreeThrowsForbidden(node: ts.Node): boolean {
  let found = false;
  const visit = (n: ts.Node): void => {
    if (found) return;
    if (ts.isThrowStatement(n) && n.expression) {
      const txt = n.expression.getText();
      if (
        txt.includes("AppForbiddenException") ||
        txt.includes("ForbiddenException")
      ) {
        found = true;
        return;
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(node);
  return found;
}

function hasValidParentGuard(
  queryNode: ts.Node,
  boundary: ts.Node,
  sourceFile: ts.SourceFile,
): boolean {
  const queryStart = queryNode.getStart(sourceFile);
  const queryEnd = queryNode.getEnd();
  let verified = false;

  const inspectPre = (n: ts.Node): void => {
    if (verified) return;
    if (n.getStart(sourceFile) >= queryStart) return;

    // 1. Explicit `.organizationId !== ...` or `.organizationId === ...` before query
    if (
      ts.isBinaryExpression(n) &&
      (n.operatorToken.kind === ts.SyntaxKind.ExclamationEqualsEqualsToken ||
        n.operatorToken.kind === ts.SyntaxKind.EqualsEqualsEqualsToken ||
        n.operatorToken.kind === ts.SyntaxKind.ExclamationEqualsToken ||
        n.operatorToken.kind === ts.SyntaxKind.EqualsEqualsToken)
    ) {
      if (
        expressionReferencesOrgIdCheck(n.left) ||
        expressionReferencesOrgIdCheck(n.right)
      ) {
        verified = true;
        return;
      }
    }

    // 2. If-statement guard before query whose condition checks org identity
    if (ts.isIfStatement(n) && n.getEnd() <= queryStart) {
      if (
        expressionReferencesOrgIdCheck(n.expression) &&
        subtreeThrowsForbidden(n.thenStatement)
      ) {
        verified = true;
        return;
      }
    }

    // 3. Prior helper verification or parent lookup call in the same method referencing organizationId/tenantOrgId
    if (
      ts.isCallExpression(n) &&
      n !== queryNode &&
      !n.getText(sourceFile).includes("AppForbiddenException") &&
      ts.isPropertyAccessExpression(n.expression) &&
      n.expression.expression.kind === ts.SyntaxKind.ThisKeyword
    ) {
      const method = n.expression.name.text;
      const argsText = n.arguments.map((a) => a.getText(sourceFile)).join(" ");
      if (
        /^(find|verify|assert|ensure|validate|resolve|check|get|require)[A-Z]/.test(
          method,
        ) &&
        /\b(tenantOrgId|organizationId|actorOrgId|orgId)\b/.test(argsText)
      ) {
        verified = true;
        return;
      }
    }

    // 4. Prior scoped Prisma query inside the same method filtering on organizationId
    const priorCall = n !== queryNode ? extractPrismaCall(n) : null;
    if (priorCall && !priorCall.isRaw) {
      const localVars = collectLocalInitializers(
        boundary,
        n.getStart(sourceFile),
      );
      if (
        priorCall.args.some((arg) =>
          exprContainsTenantFilter(arg, localVars, new Set<string>()),
        )
      ) {
        verified = true;
        return;
      }
    }

    ts.forEachChild(n, inspectPre);
  };

  inspectPre(boundary);
  if (verified) return true;

  // Post-query verification in the same method: `if (record.organizationId !== orgId) throw new AppForbiddenException(...)`
  const inspectPost = (n: ts.Node): void => {
    if (verified) return;
    if (ts.isIfStatement(n) && n.getStart(sourceFile) >= queryEnd) {
      if (
        expressionReferencesOrgIdCheck(n.expression) &&
        subtreeThrowsForbidden(n.thenStatement)
      ) {
        verified = true;
        return;
      }
    }
    ts.forEachChild(n, inspectPost);
  };

  inspectPost(boundary);
  return verified;
}

function getBoundaryMethodName(boundary: ts.Node): string {
  if (
    (ts.isMethodDeclaration(boundary) || ts.isFunctionDeclaration(boundary)) &&
    boundary.name
  ) {
    return boundary.name.getText();
  }
  return "";
}

function isRawSqlSafeInfrastructure(sqlText: string): boolean {
  const normalized = sqlText.replace(/\s+/g, " ").trim();
  return (
    /^`SELECT 1`$/.test(normalized) ||
    /pg_advisory_xact_lock/.test(normalized) ||
    /set_config\('app\.current_tenant_id'/.test(normalized) ||
    /SET LOCAL ROLE/.test(normalized)
  );
}

function analyzeRawSql(
  sqlText: string,
  methodNameText: string,
  queryNode: ts.Node,
  boundary: ts.Node,
  sourceFile: ts.SourceFile,
): "skip" | "whitelist" | "explicit" | "parent" | "pattern" | "unsafe" {
  if (isRawSqlSafeInfrastructure(sqlText)) {
    return "skip";
  }

  if (/\b(?:organizationId|organization_id)\b/i.test(sqlText)) {
    return "explicit";
  }

  const fromMatch = sqlText.match(/\bFROM\s+"?([A-Za-z0-9_]+)"?/i);
  const tableName = fromMatch?.[1]?.replace(/_/g, "");
  if (tableName && isModelWithoutOrg(tableName)) {
    return "whitelist";
  }

  if (hasValidParentGuard(queryNode, boundary, sourceFile)) {
    return "parent";
  }

  const isPatternSafe = SAFE_QUERY_PATTERNS.some(
    (p) => p.test(methodNameText) || p.test(sqlText),
  );
  if (isPatternSafe) {
    return "pattern";
  }

  return "unsafe";
}

/**
 * Performs TypeScript AST static analysis on Prisma ORM queries across tenant files.
 */
export function checkTenantScoping(options?: {
  baseDir?: string;
  files?: string[];
}): TenantScopingAuditResult {
  const filesToScan =
    options?.files || findTenantServiceFiles(options?.baseDir);

  let totalQueries = 0;
  let explicitFilterCount = 0;
  let modelWhitelistCount = 0;
  let parentGuardCount = 0;
  let patternMatchCount = 0;
  const violations: QueryViolation[] = [];
  const scannedRelativeFiles: string[] = [];

  for (const filePath of filesToScan) {
    const relativePath = normalizeRelativePath(filePath);
    scannedRelativeFiles.push(relativePath);

    if (!fs.existsSync(filePath)) continue;
    const content = fs.readFileSync(filePath, "utf-8");
    const sourceFile = ts.createSourceFile(
      filePath,
      content,
      ts.ScriptTarget.Latest,
      true,
    );
    const lines = content.split("\n");

    const visit = (node: ts.Node): void => {
      const detected = extractPrismaCall(node);
      if (detected) {
        const boundary = getEnclosingMethodBoundary(node);
        const methodNameText = getBoundaryMethodName(boundary);
        const { line } = sourceFile.getLineAndCharacterOfPosition(
          node.getStart(sourceFile),
        );
        const lineNumber = line + 1;
        const lineSnippet = lines[lineNumber - 1]?.trim() || "";

        if (detected.isRaw) {
          const outcome = analyzeRawSql(
            detected.rawSqlText,
            methodNameText,
            node,
            boundary,
            sourceFile,
          );
          if (outcome !== "skip") {
            totalQueries++;
            if (outcome === "explicit") explicitFilterCount++;
            else if (outcome === "whitelist") modelWhitelistCount++;
            else if (outcome === "parent") parentGuardCount++;
            else if (outcome === "pattern") patternMatchCount++;
            else {
              violations.push({
                file: relativePath,
                line: lineNumber,
                model: detected.modelName,
                method: detected.methodName,
                snippet: lineSnippet,
                reason:
                  "Raw SQL query missing organizationId filter or parent verification.",
              });
            }
          }
        } else {
          totalQueries++;
          if (isModelWithoutOrg(detected.modelName)) {
            modelWhitelistCount++;
          } else {
            const localVars = collectLocalInitializers(
              boundary,
              node.getStart(sourceFile),
            );
            const hasExplicit = detected.args.some((arg) =>
              exprContainsTenantFilter(arg, localVars, new Set<string>()),
            );

            if (hasExplicit) {
              explicitFilterCount++;
            } else if (hasValidParentGuard(node, boundary, sourceFile)) {
              parentGuardCount++;
            } else {
              const callText = node.getText(sourceFile);
              const isSafePattern = SAFE_QUERY_PATTERNS.some(
                (pattern) =>
                  pattern.test(methodNameText) || pattern.test(callText),
              );
              if (isSafePattern) {
                patternMatchCount++;
              } else {
                violations.push({
                  file: relativePath,
                  line: lineNumber,
                  model: detected.modelName,
                  method: detected.methodName,
                  snippet: lineSnippet,
                  reason: "No organizationId filter and parent not verified.",
                });
              }
            }
          }
        }
      }

      ts.forEachChild(node, visit);
    };

    visit(sourceFile);
  }

  const unsafeQueries = violations.length;
  const safeQueries = totalQueries - unsafeQueries;

  return {
    compliant: unsafeQueries === 0,
    totalFiles: scannedRelativeFiles.length,
    totalQueries,
    safeQueries,
    unsafeQueries,
    explicitFilterCount,
    modelWhitelistCount,
    parentGuardCount,
    patternMatchCount,
    violations,
    scannedFiles: scannedRelativeFiles,
  };
}

/**
 * Formats audit results into standard CI report text.
 */
export function formatReport(result: TenantScopingAuditResult): string {
  const lines: string[] = [];
  lines.push(
    "==================================================================",
  );
  lines.push(
    "      CI ARCHITECTURE GATE: TENANT SCOPING AUDIT                  ",
  );
  lines.push(
    "==================================================================",
  );
  lines.push(`Scanned files: ${result.totalFiles}`);
  lines.push(`Total queries inspected: ${result.totalQueries}`);
  lines.push(`Safe queries: ${result.safeQueries}`);
  lines.push(`Unsafe queries: ${result.unsafeQueries}`);
  lines.push(
    "------------------------------------------------------------------",
  );

  if (result.compliant) {
    lines.push(
      `[CI GATE PASSED] All ${result.totalQueries} tenant-scoped queries are properly isolated!`,
    );
    lines.push(
      `  • ${result.explicitFilterCount} queries have explicit organizationId/targetOrgId filter`,
    );
    lines.push(
      `  • ${MODELS_WITHOUT_ORG_COLUMN.size} models whitelisted (no org column in schema): ${Array.from(MODELS_WITHOUT_ORG_COLUMN).join(", ")} (${result.modelWhitelistCount} queries)`,
    );
    lines.push(
      `  • ${result.parentGuardCount} queries verified via parent object guard`,
    );
    if (result.patternMatchCount > 0) {
      lines.push(
        `  • ${result.patternMatchCount} queries matched safe query patterns`,
      );
    }
    lines.push(
      "==================================================================",
    );
  } else {
    lines.push(
      `[CI GATE FAILED] Found ${result.violations.length} unsafe queries:\n`,
    );
    result.violations.forEach((v, index) => {
      lines.push(`${index + 1}. ${v.file}:${v.line}`);
      lines.push(`   Query: ${v.snippet}`);
      lines.push(`   Reason: ${v.reason}\n`);
    });
    lines.push("ACTION REQUIRED:");
    lines.push("  - Add organizationId filter to the query, OR");
    lines.push(
      "  - Verify parent object (e.g. .organizationId !== tenantOrgId) before the query, OR",
    );
    lines.push(
      "  - Add to whitelist in scripts/tenant-scoping.config.ts with reason.",
    );
    lines.push(
      "==================================================================",
    );
  }

  return lines.join("\n");
}

if (
  process.argv[1] &&
  process.argv[1].replace(/\\/g, "/").endsWith("check-tenant-scoping.ts")
) {
  const result = checkTenantScoping();
  const report = formatReport(result);

  if (result.compliant) {
    console.log(report);
    process.exit(0);
  } else {
    console.error(report);
    process.exit(1);
  }
}
