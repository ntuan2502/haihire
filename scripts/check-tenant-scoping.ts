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

const DEFAULT_EXCLUDED_OBJECT_KEYS = new Set([
  "select",
  "orderBy",
  "include",
  "_count",
  "distinct",
  "cursor",
]);
const NON_CREATE_EXCLUDED_OBJECT_KEYS = new Set([
  "select",
  "orderBy",
  "include",
  "_count",
  "distinct",
  "cursor",
  "data",
  "update",
  "create",
]);
const CREATE_METHODS = new Set(["create", "createMany", "createManyAndReturn"]);
const BATCH_CREATE_METHODS = new Set(["createMany", "createManyAndReturn"]);
const SINGLE_RECORD_WRITE_METHODS = new Set([
  "create",
  "update",
  "upsert",
  "delete",
]);
const BATCH_COUNT_WRITE_METHODS = new Set([
  "updateMany",
  "deleteMany",
  "createMany",
]);
const BATCH_ARRAY_WRITE_METHODS = new Set([
  "updateManyAndReturn",
  "createManyAndReturn",
]);
const WRITE_METHODS = new Set([
  "create",
  "createMany",
  "createManyAndReturn",
  "update",
  "updateMany",
  "updateManyAndReturn",
  "upsert",
  "delete",
  "deleteMany",
  "$executeRaw",
  "$executeRawUnsafe",
]);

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

function unwrapExpr(expr: ts.Expression): ts.Expression {
  let curr = expr;
  while (
    ts.isParenthesizedExpression(curr) ||
    ts.isAsExpression(curr) ||
    ts.isTypeAssertionExpression(curr) ||
    ts.isNonNullExpression(curr) ||
    ts.isSatisfiesExpression(curr)
  ) {
    curr = curr.expression;
  }
  return curr;
}

interface LocalBinding {
  expr: ts.Expression;
  env: Map<string, LocalBinding>;
}

function resolveIdentifierBinding(
  expr: ts.Expression,
  localVars: Map<string, LocalBinding>,
  visitedVars: Set<string>,
): { expr: ts.Expression; env: Map<string, LocalBinding> } | null {
  const unwrapped = unwrapExpr(expr);
  if (!ts.isIdentifier(unwrapped)) {
    return { expr: unwrapped, env: localVars };
  }
  if (visitedVars.has(unwrapped.text)) return null;
  const bound = localVars.get(unwrapped.text);
  if (!bound) return { expr: unwrapped, env: localVars };
  const nextVisited = new Set(visitedVars);
  nextVisited.add(unwrapped.text);
  return resolveIdentifierBinding(bound.expr, bound.env, nextVisited);
}

function collectReachingLocalBindings(
  boundary: ts.Node,
  beforePos: number,
): Map<string, LocalBinding> {
  const vars = new Map<string, LocalBinding>();

  const isConditionalOrLoop = (n: ts.Node): boolean =>
    ts.isIfStatement(n) ||
    ts.isConditionalExpression(n) ||
    ts.isForStatement(n) ||
    ts.isForOfStatement(n) ||
    ts.isForInStatement(n) ||
    ts.isWhileStatement(n) ||
    ts.isDoStatement(n) ||
    ts.isSwitchStatement(n) ||
    ts.isTryStatement(n);

  const deleteAliasesOf = (targetName: string): void => {
    for (const [k, binding] of Array.from(vars.entries())) {
      const inner = unwrapExpr(binding.expr);
      if (ts.isIdentifier(inner) && inner.text === targetName) {
        vars.delete(k);
      }
    }
    vars.delete(targetName);
  };

  const visit = (n: ts.Node, inCompletedBranch: boolean): void => {
    if (n.getStart() >= beforePos) return;

    if (ts.isForOfStatement(n) && beforePos <= n.getEnd()) {
      // Enclosing `for (const item of collection)` binds `item` to `collection` while inside the loop body
      if (ts.isVariableDeclarationList(n.initializer)) {
        const decl = n.initializer.declarations[0];
        if (decl && ts.isIdentifier(decl.name)) {
          if (!inCompletedBranch) {
            vars.set(decl.name.text, {
              expr: n.expression,
              env: new Map(vars),
            });
          } else {
            vars.delete(decl.name.text);
          }
        }
      }
    } else if (
      ts.isVariableDeclaration(n) &&
      ts.isIdentifier(n.name) &&
      n.initializer &&
      n.initializer.getStart() < beforePos
    ) {
      if (!inCompletedBranch) {
        vars.set(n.name.text, { expr: n.initializer, env: new Map(vars) });
      } else {
        vars.delete(n.name.text);
      }
    } else if (
      ts.isBinaryExpression(n) &&
      n.operatorToken.kind === ts.SyntaxKind.EqualsToken
    ) {
      if (ts.isIdentifier(n.left)) {
        if (!inCompletedBranch) {
          vars.set(n.left.text, { expr: n.right, env: new Map(vars) });
        } else {
          vars.delete(n.left.text);
        }
      } else if (
        ts.isPropertyAccessExpression(n.left) &&
        ts.isIdentifier(n.left.expression) &&
        isTenantFilterKey(n.left.name.text)
      ) {
        deleteAliasesOf(n.left.expression.text);
      }
    } else if (
      ts.isDeleteExpression(n) &&
      ts.isPropertyAccessExpression(n.expression) &&
      ts.isIdentifier(n.expression.expression) &&
      isTenantFilterKey(n.expression.name.text)
    ) {
      deleteAliasesOf(n.expression.expression.text);
    }

    // Branches/loops that ALREADY completed before `beforePos` cannot leak bindings or safe initializers;
    // branches/loops that ENCLOSE `beforePos` (`beforePos <= n.getEnd()`) are active on the reaching path.
    const childInCompletedBranch =
      inCompletedBranch || (isConditionalOrLoop(n) && n.getEnd() <= beforePos);
    ts.forEachChild(n, (child) => visit(child, childInCompletedBranch));
  };

  visit(boundary, false);
  return vars;
}

function exprContainsTenantFilter(
  expr: ts.Node,
  localVars: Map<string, LocalBinding>,
  visitedVars: Set<string>,
  inExcludedSubtree = false,
  excludedKeys: Set<string> = DEFAULT_EXCLUDED_OBJECT_KEYS,
): boolean {
  if (inExcludedSubtree) return false;

  if (ts.isPropertyAssignment(expr)) {
    const key = getPropertyNameText(expr.name);
    if (excludedKeys.has(key) || key === "NOT") {
      return false;
    }
    if (key === "OR") {
      const resolved = ts.isExpression(expr.initializer)
        ? resolveIdentifierBinding(expr.initializer, localVars, visitedVars)
        : null;
      if (
        !resolved ||
        !ts.isArrayLiteralExpression(resolved.expr) ||
        resolved.expr.elements.length === 0
      ) {
        return false;
      }
      return resolved.expr.elements.every((branch) =>
        exprContainsTenantFilter(
          branch,
          resolved.env,
          new Set(visitedVars),
          false,
          excludedKeys,
        ),
      );
    }
    if (isTenantFilterKey(key)) {
      return true;
    }
    return exprContainsTenantFilter(
      expr.initializer,
      localVars,
      new Set(visitedVars),
      false,
      excludedKeys,
    );
  }

  if (ts.isShorthandPropertyAssignment(expr)) {
    if (isTenantFilterKey(expr.name.text)) {
      return true;
    }
    const referenced = localVars.get(expr.name.text);
    if (referenced && !visitedVars.has(expr.name.text)) {
      const nextVisited = new Set(visitedVars);
      nextVisited.add(expr.name.text);
      return exprContainsTenantFilter(
        referenced.expr,
        referenced.env,
        nextVisited,
        false,
        excludedKeys,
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
      const nextVisited = new Set(visitedVars);
      nextVisited.add(expr.text);
      return exprContainsTenantFilter(
        referenced.expr,
        referenced.env,
        nextVisited,
        false,
        excludedKeys,
      );
    }
    return false;
  }

  let found = false;
  ts.forEachChild(expr, (child) => {
    if (
      !found &&
      exprContainsTenantFilter(
        child,
        localVars,
        new Set(visitedVars),
        false,
        excludedKeys,
      )
    ) {
      found = true;
    }
  });
  return found;
}

function getObjectPropertyInitializer(
  obj: ts.ObjectLiteralExpression,
  propName: string,
): ts.Expression | null {
  for (const prop of obj.properties) {
    if (
      ts.isPropertyAssignment(prop) &&
      getPropertyNameText(prop.name) === propName
    ) {
      return prop.initializer;
    }
    if (ts.isShorthandPropertyAssignment(prop) && prop.name.text === propName) {
      return prop.name;
    }
  }
  return null;
}

function queryArgsHaveExplicitTenantScope(
  methodName: string,
  args: readonly ts.Expression[],
  localVars: Map<string, LocalBinding>,
): boolean {
  if (args.length === 0) return false;

  if (BATCH_CREATE_METHODS.has(methodName)) {
    const firstArg = resolveIdentifierBinding(args[0], localVars, new Set());
    if (!firstArg || !ts.isObjectLiteralExpression(firstArg.expr)) {
      return args.some((arg) =>
        exprContainsTenantFilter(
          arg,
          localVars,
          new Set(),
          false,
          DEFAULT_EXCLUDED_OBJECT_KEYS,
        ),
      );
    }
    const dataInit = getObjectPropertyInitializer(firstArg.expr, "data");
    if (!dataInit) return false;
    const resolvedData = resolveIdentifierBinding(
      dataInit,
      firstArg.env,
      new Set(),
    );
    if (!resolvedData) return false;
    if (ts.isArrayLiteralExpression(resolvedData.expr)) {
      return (
        resolvedData.expr.elements.length > 0 &&
        resolvedData.expr.elements.every(
          (el) =>
            !ts.isSpreadElement(el) &&
            exprContainsTenantFilter(
              el,
              resolvedData.env,
              new Set(),
              false,
              DEFAULT_EXCLUDED_OBJECT_KEYS,
            ),
        )
      );
    }
    return exprContainsTenantFilter(
      resolvedData.expr,
      resolvedData.env,
      new Set(),
      false,
      DEFAULT_EXCLUDED_OBJECT_KEYS,
    );
  }

  if (CREATE_METHODS.has(methodName)) {
    return args.some((arg) =>
      exprContainsTenantFilter(
        arg,
        localVars,
        new Set(),
        false,
        DEFAULT_EXCLUDED_OBJECT_KEYS,
      ),
    );
  }

  // Reads, updates, upserts, deletes, counts, aggregates: scope must constrain top-level `where`
  const firstArg = resolveIdentifierBinding(args[0], localVars, new Set());
  if (firstArg && ts.isObjectLiteralExpression(firstArg.expr)) {
    const whereInit = getObjectPropertyInitializer(firstArg.expr, "where");
    if (whereInit) {
      return exprContainsTenantFilter(
        whereInit,
        firstArg.env,
        new Set(),
        false,
        NON_CREATE_EXCLUDED_OBJECT_KEYS,
      );
    }
    // Support top-level spread args like `{ ...scopedArgs }` that supply `where`
    return firstArg.expr.properties.some(
      (prop) =>
        ts.isSpreadAssignment(prop) &&
        exprContainsTenantFilter(
          prop.expression,
          firstArg.env,
          new Set(),
          false,
          NON_CREATE_EXCLUDED_OBJECT_KEYS,
        ),
    );
  }

  return args.some((arg) =>
    exprContainsTenantFilter(
      arg,
      localVars,
      new Set(),
      false,
      NON_CREATE_EXCLUDED_OBJECT_KEYS,
    ),
  );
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

function statementAlwaysThrowsAuthOrAppError(stmt: ts.Statement): boolean {
  if (ts.isThrowStatement(stmt) && stmt.expression) {
    const txt = stmt.expression.getText();
    return (
      txt.includes("AppForbiddenException") ||
      txt.includes("ForbiddenException") ||
      txt.includes("AppNotFoundException") ||
      txt.includes("NotFoundException") ||
      txt.includes("AppBadRequestException") ||
      txt.includes("BadRequestException")
    );
  }
  if (ts.isBlock(stmt)) {
    return stmt.statements.some((s) => statementAlwaysThrowsAuthOrAppError(s));
  }
  if (ts.isIfStatement(stmt)) {
    return (
      stmt.elseStatement !== undefined &&
      statementAlwaysThrowsAuthOrAppError(stmt.thenStatement) &&
      statementAlwaysThrowsAuthOrAppError(stmt.elseStatement)
    );
  }
  if (ts.isTryStatement(stmt)) {
    const tryThrows = statementAlwaysThrowsAuthOrAppError(stmt.tryBlock);
    const catchThrows =
      !stmt.catchClause ||
      statementAlwaysThrowsAuthOrAppError(stmt.catchClause.block);
    const finallyThrows =
      stmt.finallyBlock !== undefined &&
      statementAlwaysThrowsAuthOrAppError(stmt.finallyBlock);
    return finallyThrows || (tryThrows && catchThrows);
  }
  return false;
}

function statementAlwaysExits(stmt: ts.Statement): boolean {
  if (ts.isThrowStatement(stmt) || ts.isReturnStatement(stmt)) {
    return true;
  }
  if (ts.isBlock(stmt)) {
    return stmt.statements.some((s) => statementAlwaysExits(s));
  }
  if (ts.isIfStatement(stmt)) {
    return (
      stmt.elseStatement !== undefined &&
      statementAlwaysExits(stmt.thenStatement) &&
      statementAlwaysExits(stmt.elseStatement)
    );
  }
  if (ts.isTryStatement(stmt)) {
    const tryExits = statementAlwaysExits(stmt.tryBlock);
    const catchExits =
      !stmt.catchClause || statementAlwaysExits(stmt.catchClause.block);
    const finallyExits =
      stmt.finallyBlock !== undefined &&
      statementAlwaysExits(stmt.finallyBlock);
    return finallyExits || (tryExits && catchExits);
  }
  return false;
}

function classifyOrgGuardCondition(
  expr: ts.Expression,
): "match" | "mismatch" | "conditional_mismatch" | "unknown" {
  const unwrapped = unwrapExpr(expr);
  if (
    ts.isPrefixUnaryExpression(unwrapped) &&
    unwrapped.operator === ts.SyntaxKind.ExclamationToken
  ) {
    const inner = classifyOrgGuardCondition(unwrapped.operand);
    if (inner === "match") return "mismatch";
    if (inner === "mismatch") return "match";
    return "unknown";
  }
  if (ts.isBinaryExpression(unwrapped)) {
    const op = unwrapped.operatorToken.kind;
    if (
      op === ts.SyntaxKind.ExclamationEqualsEqualsToken ||
      op === ts.SyntaxKind.ExclamationEqualsToken
    ) {
      if (
        expressionReferencesOrgIdCheck(unwrapped.left) ||
        expressionReferencesOrgIdCheck(unwrapped.right)
      ) {
        return "mismatch";
      }
    }
    if (
      op === ts.SyntaxKind.EqualsEqualsEqualsToken ||
      op === ts.SyntaxKind.EqualsEqualsToken
    ) {
      if (
        expressionReferencesOrgIdCheck(unwrapped.left) ||
        expressionReferencesOrgIdCheck(unwrapped.right)
      ) {
        return "match";
      }
    }
    if (op === ts.SyntaxKind.BarBarToken) {
      const l = classifyOrgGuardCondition(unwrapped.left);
      const r = classifyOrgGuardCondition(unwrapped.right);
      if (l === "mismatch" || r === "mismatch") return "mismatch";
      if (l === "match" && r === "match") return "match";
      if (l === "conditional_mismatch" && r !== "match" && r !== "unknown") {
        return "conditional_mismatch";
      }
      if (r === "conditional_mismatch" && l !== "match" && l !== "unknown") {
        return "conditional_mismatch";
      }
      return "unknown";
    }
    if (op === ts.SyntaxKind.AmpersandAmpersandToken) {
      const l = classifyOrgGuardCondition(unwrapped.left);
      const r = classifyOrgGuardCondition(unwrapped.right);
      if (l === "match" || r === "match") return "match";
      if (l === "mismatch" && r === "mismatch") return "mismatch";
      if ((l === "mismatch" || l === "conditional_mismatch") && r !== "match") {
        return "conditional_mismatch";
      }
      if ((r === "mismatch" || r === "conditional_mismatch") && l !== "match") {
        return "conditional_mismatch";
      }
      return "unknown";
    }
  }
  return "unknown";
}

function getAssignedBindingName(callNode: ts.Node): string | null {
  let curr: ts.Node | undefined = callNode.parent;
  while (
    curr &&
    (ts.isAwaitExpression(curr) || ts.isParenthesizedExpression(curr))
  ) {
    curr = curr.parent;
  }
  if (curr && ts.isVariableDeclaration(curr) && ts.isIdentifier(curr.name)) {
    return curr.name.text;
  }
  if (
    curr &&
    ts.isBinaryExpression(curr) &&
    curr.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
    ts.isIdentifier(curr.left)
  ) {
    return curr.left.text;
  }
  return null;
}

function collectWhereTargetIdentifiers(
  args: readonly ts.Expression[],
): Set<string> {
  const ids = new Set<string>();
  const skipKeys = new Set([
    "organizationId",
    "targetOrgId",
    "deletedAt",
    "select",
    "orderBy",
    "include",
    "_count",
    "distinct",
    "cursor",
    "data",
    "update",
    "create",
    "take",
    "skip",
  ]);
  const skipVals = new Set(["null", "undefined", "true", "false"]);

  const visit = (n: ts.Node): void => {
    if (ts.isPropertyAssignment(n)) {
      const key = getPropertyNameText(n.name);
      if (skipKeys.has(key) || isTenantFilterKey(key)) return;
      visit(n.initializer);
      return;
    }
    if (ts.isShorthandPropertyAssignment(n)) {
      const t = n.name.text;
      if (!skipKeys.has(t) && !isTenantFilterKey(t) && !skipVals.has(t)) {
        ids.add(t);
      }
      return;
    }
    if (ts.isIdentifier(n)) {
      if (
        !skipKeys.has(n.text) &&
        !isTenantFilterKey(n.text) &&
        !skipVals.has(n.text)
      ) {
        ids.add(n.text);
      }
      return;
    }
    if (ts.isPropertyAccessExpression(n)) {
      ids.add(n.getText());
      return;
    }
    ts.forEachChild(n, visit);
  };

  for (const arg of args) {
    visit(arg);
  }
  return ids;
}

function hasNullExitGuardForVar(
  varName: string,
  afterPos: number,
  beforePos: number,
  boundary: ts.Node,
  sourceFile: ts.SourceFile,
): boolean {
  const esc = varName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  let guarded = false;
  const visit = (n: ts.Node): void => {
    if (guarded) return;
    if (
      ts.isIfStatement(n) &&
      n.getStart(sourceFile) >= afterPos &&
      n.getEnd() <= beforePos
    ) {
      const condText = n.expression.getText(sourceFile);
      const checksMissing =
        new RegExp(`!\\s*${esc}\\b`).test(condText) ||
        new RegExp(`\\b${esc}\\b\\s*===?\\s*(?:null|undefined)`).test(condText);
      if (checksMissing && statementAlwaysExits(n.thenStatement)) {
        guarded = true;
        return;
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(boundary);
  return guarded;
}

function hasPositiveCountExitGuardForVar(
  varName: string,
  afterPos: number,
  beforePos: number,
  queryNode: ts.Node,
  boundary: ts.Node,
  sourceFile: ts.SourceFile,
): boolean {
  const esc = varName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  let guarded = false;
  const visit = (n: ts.Node): void => {
    if (guarded) return;
    if (ts.isIfStatement(n) && n.getStart(sourceFile) >= afterPos) {
      const condText = n.expression.getText(sourceFile);
      if (n.getEnd() <= beforePos) {
        const checksEmpty =
          new RegExp(`!\\s*${esc}\\.count\\b`).test(condText) ||
          new RegExp(`\\b${esc}\\.count\\s*(?:===?\\s*0|<=\\s*0|<\\s*1)`).test(
            condText,
          ) ||
          new RegExp(
            `\\b(?:0\\s*===?|0\\s*>=|1\\s*>)\\s*${esc}\\.count\\b`,
          ).test(condText);
        if (checksEmpty && statementAlwaysExits(n.thenStatement)) {
          guarded = true;
          return;
        }
      }
      if (isNodeContainedIn(queryNode, n.thenStatement)) {
        const checksPositive =
          new RegExp(`\\b${esc}\\.count\\s*(?:>\\s*(?:0|1)|>=\\s*1)\\b`).test(
            condText,
          ) || new RegExp(`\\b${esc}\\.count\\s*!==?\\s*0\\b`).test(condText);
        if (checksPositive) {
          guarded = true;
          return;
        }
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(boundary);
  return guarded;
}

function hasNonEmptyArrayExitGuardForVar(
  varName: string,
  afterPos: number,
  beforePos: number,
  queryNode: ts.Node,
  boundary: ts.Node,
  sourceFile: ts.SourceFile,
): boolean {
  const esc = varName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  let guarded = false;
  const visit = (n: ts.Node): void => {
    if (guarded) return;
    if (ts.isIfStatement(n) && n.getStart(sourceFile) >= afterPos) {
      const condText = n.expression.getText(sourceFile);
      if (n.getEnd() <= beforePos) {
        const checksEmpty =
          new RegExp(`\\b${esc}\\.length\\s*(?:===?\\s*0|<=\\s*0|<\\s*1)`).test(
            condText,
          ) || new RegExp(`!\\s*${esc}\\.length\\b`).test(condText);
        if (checksEmpty && statementAlwaysExits(n.thenStatement)) {
          guarded = true;
          return;
        }
      }
      if (isNodeContainedIn(queryNode, n.thenStatement)) {
        const checksNonEmpty = new RegExp(
          `\\b${esc}\\.length\\s*(?:>\\s*(?:0|1)|>=\\s*1|!==?\\s*0)\\b`,
        ).test(condText);
        if (checksNonEmpty) {
          guarded = true;
          return;
        }
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(boundary);
  return guarded;
}

function assignmentTargetsIdentifier(
  target: ts.Expression,
  rootName: string,
  fullExpr: string,
  sourceFile: ts.SourceFile,
): boolean {
  const unwrapped = unwrapExpr(target);
  if (ts.isIdentifier(unwrapped)) {
    return unwrapped.text === rootName || unwrapped.text === fullExpr;
  }
  if (ts.isPropertyAccessExpression(unwrapped)) {
    const txt = unwrapped.getText(sourceFile);
    return txt === fullExpr || txt === rootName;
  }
  if (ts.isObjectLiteralExpression(unwrapped)) {
    return unwrapped.properties.some((prop) => {
      if (ts.isShorthandPropertyAssignment(prop)) {
        return prop.name.text === rootName;
      }
      if (ts.isPropertyAssignment(prop)) {
        return assignmentTargetsIdentifier(
          prop.initializer,
          rootName,
          fullExpr,
          sourceFile,
        );
      }
      if (ts.isSpreadAssignment(prop)) {
        return assignmentTargetsIdentifier(
          prop.expression,
          rootName,
          fullExpr,
          sourceFile,
        );
      }
      return false;
    });
  }
  if (ts.isArrayLiteralExpression(unwrapped)) {
    return unwrapped.elements.some((el) =>
      assignmentTargetsIdentifier(el, rootName, fullExpr, sourceFile),
    );
  }
  return false;
}

function isIdentifierReassignedBetween(
  identExpr: string,
  afterPos: number,
  beforePos: number,
  boundary: ts.Node,
  sourceFile: ts.SourceFile,
): boolean {
  const rootName = identExpr.split(".")[0];
  let reassigned = false;
  const ASSIGNMENT_OPS = new Set([
    ts.SyntaxKind.EqualsToken,
    ts.SyntaxKind.PlusEqualsToken,
    ts.SyntaxKind.MinusEqualsToken,
    ts.SyntaxKind.QuestionQuestionEqualsToken,
    ts.SyntaxKind.BarBarEqualsToken,
    ts.SyntaxKind.AmpersandAmpersandEqualsToken,
  ]);

  const visit = (n: ts.Node): void => {
    if (reassigned) return;
    const start = n.getStart(sourceFile);
    if (start >= beforePos || n.getEnd() <= afterPos) return;

    if (
      start >= afterPos &&
      ts.isBinaryExpression(n) &&
      ASSIGNMENT_OPS.has(n.operatorToken.kind) &&
      assignmentTargetsIdentifier(n.left, rootName, identExpr, sourceFile)
    ) {
      reassigned = true;
      return;
    }

    if (
      start >= afterPos &&
      (ts.isPrefixUnaryExpression(n) || ts.isPostfixUnaryExpression(n)) &&
      (n.operator === ts.SyntaxKind.PlusPlusToken ||
        n.operator === ts.SyntaxKind.MinusMinusToken) &&
      assignmentTargetsIdentifier(n.operand, rootName, identExpr, sourceFile)
    ) {
      reassigned = true;
      return;
    }

    if (
      start >= afterPos &&
      ts.isVariableDeclaration(n) &&
      ts.isIdentifier(n.name) &&
      n.name.text === rootName
    ) {
      reassigned = true;
      return;
    }

    ts.forEachChild(n, visit);
  };

  visit(boundary);
  return reassigned;
}

function queryReferencesIdentifier(
  queryNode: ts.Node,
  identName: string,
  sourceFile: ts.SourceFile,
): boolean {
  const txt = queryNode.getText(sourceFile);
  return new RegExp(`\\b${identName}\\b`).test(txt);
}

function isNodeContainedIn(inner: ts.Node, container: ts.Node): boolean {
  let curr: ts.Node | undefined = inner;
  while (curr) {
    if (curr === container) return true;
    curr = curr.parent;
  }
  return false;
}

function hasValidParentGuard(
  queryNode: ts.Node,
  boundary: ts.Node,
  sourceFile: ts.SourceFile,
  isWrite = false,
): boolean {
  const queryStart = queryNode.getStart(sourceFile);
  const queryEnd = queryNode.getEnd();
  const queryText = queryNode.getText(sourceFile);
  const queryTargets = collectWhereTargetIdentifiers(
    extractPrismaCall(queryNode)?.args ?? [],
  );
  let verified = false;

  const inspectPre = (n: ts.Node): void => {
    if (verified) return;
    if (n.getStart(sourceFile) >= queryStart) return;

    // 1. If-statement guard before query whose condition controls execution on org mismatch
    if (ts.isIfStatement(n) && n.getEnd() <= queryStart) {
      const condKind = classifyOrgGuardCondition(n.expression);
      if (
        ((condKind === "mismatch" || condKind === "conditional_mismatch") &&
          statementAlwaysExits(n.thenStatement)) ||
        (condKind === "match" &&
          n.elseStatement !== undefined &&
          statementAlwaysExits(n.elseStatement))
      ) {
        verified = true;
        return;
      }
    }

    // 2. Enclosing If-statement branch guaranteeing org match around queryNode
    if (ts.isIfStatement(n)) {
      const condKind = classifyOrgGuardCondition(n.expression);
      if (
        (isNodeContainedIn(queryNode, n.thenStatement) &&
          condKind === "match") ||
        (n.elseStatement !== undefined &&
          isNodeContainedIn(queryNode, n.elseStatement) &&
          condKind === "mismatch")
      ) {
        verified = true;
        return;
      }
    }

    // 3. Prior helper verification or parent lookup call on `this` (or `this.<service>`) referencing organizationId/tenantOrgId
    if (
      ts.isCallExpression(n) &&
      n !== queryNode &&
      !n.getText(sourceFile).includes("AppForbiddenException") &&
      ts.isPropertyAccessExpression(n.expression) &&
      (n.expression.expression.kind === ts.SyntaxKind.ThisKeyword ||
        (ts.isPropertyAccessExpression(n.expression.expression) &&
          n.expression.expression.expression.kind ===
            ts.SyntaxKind.ThisKeyword))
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

    // 4. Prior scoped Prisma query inside the same method verified non-empty and tied to queryNode's non-reassigned target
    const priorCall = n !== queryNode ? extractPrismaCall(n) : null;
    if (priorCall && !priorCall.isRaw) {
      const localVars = collectReachingLocalBindings(
        boundary,
        n.getStart(sourceFile),
      );
      const isScopedPrior = queryArgsHaveExplicitTenantScope(
        priorCall.methodName,
        priorCall.args,
        localVars,
      );
      if (isScopedPrior) {
        const boundVar = getAssignedBindingName(n);
        let guaranteedNonEmpty = false;
        if (
          priorCall.methodName === "findFirstOrThrow" ||
          priorCall.methodName === "findUniqueOrThrow" ||
          SINGLE_RECORD_WRITE_METHODS.has(priorCall.methodName)
        ) {
          guaranteedNonEmpty = true;
        } else if (
          BATCH_COUNT_WRITE_METHODS.has(priorCall.methodName) &&
          boundVar !== null
        ) {
          guaranteedNonEmpty = hasPositiveCountExitGuardForVar(
            boundVar,
            n.getEnd(),
            queryStart,
            queryNode,
            boundary,
            sourceFile,
          );
        } else if (
          BATCH_ARRAY_WRITE_METHODS.has(priorCall.methodName) &&
          boundVar !== null
        ) {
          guaranteedNonEmpty = hasNonEmptyArrayExitGuardForVar(
            boundVar,
            n.getEnd(),
            queryStart,
            queryNode,
            boundary,
            sourceFile,
          );
        } else if (boundVar !== null) {
          guaranteedNonEmpty = hasNullExitGuardForVar(
            boundVar,
            n.getEnd(),
            queryStart,
            boundary,
            sourceFile,
          );
        }

        const priorTargets = collectWhereTargetIdentifiers(priorCall.args);
        const tiedToBoundVar =
          boundVar !== null &&
          queryReferencesIdentifier(queryNode, boundVar, sourceFile) &&
          !isIdentifierReassignedBetween(
            boundVar,
            n.getEnd(),
            queryStart,
            boundary,
            sourceFile,
          );
        const sharesTargetId = Array.from(priorTargets).some(
          (id) =>
            (queryTargets.has(id) ||
              new RegExp(
                `\\b${id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`,
              ).test(queryText)) &&
            !isIdentifierReassignedBetween(
              id,
              n.getEnd(),
              queryStart,
              boundary,
              sourceFile,
            ),
        );

        if (guaranteedNonEmpty && (tiedToBoundVar || sharesTargetId)) {
          verified = true;
          return;
        }
      }
    }

    ts.forEachChild(n, inspectPre);
  };

  inspectPre(boundary);
  if (verified || isWrite) return verified;

  // Post-query verification is ONLY permitted for verified read-only queries (never writes)
  const inspectPost = (n: ts.Node): void => {
    if (verified) return;
    if (ts.isIfStatement(n) && n.getStart(sourceFile) >= queryEnd) {
      const condKind = classifyOrgGuardCondition(n.expression);
      if (
        (condKind === "mismatch" || condKind === "conditional_mismatch") &&
        statementAlwaysThrowsAuthOrAppError(n.thenStatement)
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

function stripSqlComments(sqlText: string): string {
  return sqlText
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/--[^\r\n]*/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function unwrapSqlTemplate(sqlText: string): string {
  const stripped = stripSqlComments(sqlText);
  return stripped.replace(/^`|`$/g, "").trim();
}

function findMatchingParenEnd(text: string, openParenIdx: number): number {
  let depth = 0;
  let inSingleQuote = false;
  let inDoubleQuote = false;
  for (let i = openParenIdx; i < text.length; i++) {
    const ch = text[i];
    if (inSingleQuote) {
      if (ch === "'" && text[i + 1] === "'") {
        i++;
        continue;
      }
      if (ch === "'") inSingleQuote = false;
      continue;
    }
    if (inDoubleQuote) {
      if (ch === '"' && text[i + 1] === '"') {
        i++;
        continue;
      }
      if (ch === '"') inDoubleQuote = false;
      continue;
    }
    if (ch === "'") {
      inSingleQuote = true;
      continue;
    }
    if (ch === '"') {
      inDoubleQuote = true;
      continue;
    }
    if (ch === "(") depth++;
    else if (ch === ")") {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function isStandaloneSqlCall(
  inner: string,
  fnName: string,
  argValidator?: (argsInner: string) => boolean,
): boolean {
  const prefixMatch = inner.match(
    new RegExp(`^SELECT\\s+${fnName}\\s*\\(`, "i"),
  );
  if (!prefixMatch) return false;
  const openIdx = inner.indexOf("(", prefixMatch[0].length - 1);
  if (openIdx < 0) return false;
  const closeIdx = findMatchingParenEnd(inner, openIdx);
  if (closeIdx < 0) return false;
  const trailing = inner.slice(closeIdx + 1).trim();
  if (trailing !== "" && trailing !== ";") return false;
  const argsInner = inner.slice(openIdx + 1, closeIdx);
  const maskedArgs = argsInner.replace(/'(?:''|[^'])*'/g, "''");
  if (/\b(?:FROM|JOIN|SELECT)\b/i.test(maskedArgs)) return false;
  if (argValidator && !argValidator(argsInner)) return false;
  return true;
}

function isRawSqlSafeInfrastructure(sqlText: string): boolean {
  const inner = unwrapSqlTemplate(sqlText);
  return (
    /^SELECT\s+1\s*;?$/i.test(inner) ||
    isStandaloneSqlCall(inner, "pg_advisory_xact_lock") ||
    isStandaloneSqlCall(inner, "set_config", (argsInner) =>
      /^\s*'app\.current_tenant_id'\s*,/i.test(argsInner),
    ) ||
    /^SET\s+LOCAL\s+ROLE\s+[A-Za-z0-9_"]+;?$/i.test(inner)
  );
}

function splitTopLevelSqlKeyword(
  clause: string,
  keyword: "AND" | "OR",
): string[] {
  const parts: string[] = [];
  let depth = 0;
  let inSingleQuote = false;
  let inDoubleQuote = false;
  let inTemplateHole = 0;
  let lastSplit = 0;
  const kwLen = keyword.length;

  const isIdentChar = (c: string | undefined): boolean =>
    Boolean(c && /[A-Za-z0-9_$]/.test(c));

  for (let i = 0; i < clause.length; i++) {
    const ch = clause[i];
    if (inTemplateHole > 0) {
      if (ch === "{") inTemplateHole++;
      else if (ch === "}") inTemplateHole--;
      continue;
    }
    if (ch === "$" && clause[i + 1] === "{") {
      inTemplateHole = 1;
      i++;
      continue;
    }
    if (inSingleQuote) {
      if (ch === "'" && clause[i + 1] === "'") {
        i++;
        continue;
      }
      if (ch === "'") inSingleQuote = false;
      continue;
    }
    if (inDoubleQuote) {
      if (ch === '"' && clause[i + 1] === '"') {
        i++;
        continue;
      }
      if (ch === '"') inDoubleQuote = false;
      continue;
    }
    if (ch === "'") {
      inSingleQuote = true;
      continue;
    }
    if (ch === '"') {
      inDoubleQuote = true;
      continue;
    }
    if (ch === "(") {
      depth++;
      continue;
    }
    if (ch === ")") {
      if (depth > 0) depth--;
      continue;
    }
    if (
      depth === 0 &&
      clause.slice(i, i + kwLen).toUpperCase() === keyword &&
      !isIdentChar(clause[i - 1]) &&
      !isIdentChar(clause[i + kwLen])
    ) {
      parts.push(clause.slice(lastSplit, i).trim());
      lastSplit = i + kwLen;
      i += kwLen - 1;
    }
  }
  parts.push(clause.slice(lastSplit).trim());
  return parts.filter(Boolean);
}

function unwrapOuterSqlParens(clause: string): string {
  let curr = clause.trim();
  while (curr.startsWith("(") && curr.endsWith(")")) {
    if (findMatchingParenEnd(curr, 0) === curr.length - 1) {
      curr = curr.slice(1, -1).trim();
    } else {
      break;
    }
  }
  return curr;
}

function sqlExprEnforcesTenant(clause: string): boolean {
  const trimmed = unwrapOuterSqlParens(clause);
  if (!trimmed) return false;

  const orParts = splitTopLevelSqlKeyword(trimmed, "OR");
  if (orParts.length > 1) {
    return orParts.every((part) => sqlExprEnforcesTenant(part));
  }

  const andParts = splitTopLevelSqlKeyword(trimmed, "AND");
  if (andParts.length > 1) {
    return andParts.some((part) => sqlExprEnforcesTenant(part));
  }

  if (/^NOT\b/i.test(trimmed)) {
    return false;
  }

  return (
    /(?:^|[\s(])(?:[a-zA-Z0-9_"]+\.)?"?(?:organizationId|organization_id)"?\s*(?:=|IN\s*\(|IS\s+NOT\s+DISTINCT\s+FROM\b)/i.test(
      trimmed,
    ) ||
    /^(?:\$\{[^}]+\}|\$\d+)\s*=\s*(?:[a-zA-Z0-9_"]+\.)?"?(?:organizationId|organization_id)"?/i.test(
      trimmed,
    )
  );
}

function extractTopLevelWhereClauses(inner: string): string[] {
  const clauses: string[] = [];
  let depth = 0;
  let inSingleQuote = false;
  let inDoubleQuote = false;
  let inTemplateHole = 0;

  const isIdentChar = (c: string | undefined): boolean =>
    Boolean(c && /[A-Za-z0-9_$]/.test(c));

  const TERMINATORS =
    /^(?:GROUP\s+BY|ORDER\s+BY|LIMIT|OFFSET|HAVING|RETURNING|FOR\s+(?:NO\s+KEY\s+)?(?:UPDATE|SHARE)|UNION|INTERSECT|EXCEPT)\b/i;

  let whereStart = -1;
  for (let i = 0; i < inner.length; i++) {
    const ch = inner[i];
    if (inTemplateHole > 0) {
      if (ch === "{") inTemplateHole++;
      else if (ch === "}") inTemplateHole--;
      continue;
    }
    if (ch === "$" && inner[i + 1] === "{") {
      inTemplateHole = 1;
      i++;
      continue;
    }
    if (inSingleQuote) {
      if (ch === "'" && inner[i + 1] === "'") {
        i++;
        continue;
      }
      if (ch === "'") inSingleQuote = false;
      continue;
    }
    if (inDoubleQuote) {
      if (ch === '"' && inner[i + 1] === '"') {
        i++;
        continue;
      }
      if (ch === '"') inDoubleQuote = false;
      continue;
    }
    if (ch === "'") {
      inSingleQuote = true;
      continue;
    }
    if (ch === '"') {
      inDoubleQuote = true;
      continue;
    }
    if (ch === "(") {
      depth++;
      continue;
    }
    if (ch === ")") {
      if (whereStart >= 0 && depth === 0) {
        clauses.push(inner.slice(whereStart, i).trim());
        whereStart = -1;
      }
      if (depth > 0) depth--;
      continue;
    }
    if (ch === ";" && depth === 0 && whereStart >= 0) {
      clauses.push(inner.slice(whereStart, i).trim());
      whereStart = -1;
      continue;
    }

    if (depth === 0 && !isIdentChar(inner[i - 1])) {
      if (
        whereStart < 0 &&
        inner.slice(i, i + 5).toUpperCase() === "WHERE" &&
        !isIdentChar(inner[i + 5])
      ) {
        whereStart = i + 5;
        i += 4;
        continue;
      }
      if (whereStart >= 0 && TERMINATORS.test(inner.slice(i))) {
        clauses.push(inner.slice(whereStart, i).trim());
        whereStart = -1;
      }
    }
  }
  if (whereStart >= 0) {
    clauses.push(inner.slice(whereStart).trim());
  }
  return clauses.filter(Boolean);
}

function rawSqlHasTenantPredicate(sqlText: string): boolean {
  const inner = unwrapSqlTemplate(sqlText);
  const whereClauses = extractTopLevelWhereClauses(inner);
  return whereClauses.some((clause) => sqlExprEnforcesTenant(clause));
}

function extractReferencedRawTables(sqlText: string): string[] {
  const inner = unwrapSqlTemplate(sqlText)
    .replace(/'(?:''|[^'])*'/g, "''")
    .replace(/\$\{[^}]+\}/g, " $param ");

  const cteNames = new Set<string>();
  const cteRegex =
    /(?:^|,|\bWITH(?:\s+RECURSIVE)?)\s+"?([A-Za-z_][A-Za-z0-9_]*)"?\s+AS\s*\(/gi;
  let cteMatch: RegExpExecArray | null;
  while ((cteMatch = cteRegex.exec(inner)) !== null) {
    cteNames.add(cteMatch[1].toLowerCase());
  }

  const ignoredTokens = new Set([
    "lateral",
    "only",
    "select",
    "values",
    "unnest",
    "generate_series",
    "json_to_recordset",
    "jsonb_to_recordset",
  ]);
  const tables: string[] = [];
  const tableRegex =
    /\b(?:FROM|JOIN|UPDATE|INTO)\s+(?:ONLY\s+)?(?:(?:"?[A-Za-z0-9_]+"?\.)?"?([A-Za-z_][A-Za-z0-9_]*)"?)/gi;
  let m: RegExpExecArray | null;
  while ((m = tableRegex.exec(inner)) !== null) {
    const rawName = m[1];
    const lower = rawName.toLowerCase();
    if (ignoredTokens.has(lower) || cteNames.has(lower)) {
      continue;
    }
    tables.push(rawName);
  }
  return tables;
}

function isRawSqlMutating(sqlText: string, methodName: string): boolean {
  if (methodName === "$executeRaw" || methodName === "$executeRawUnsafe") {
    return true;
  }
  const inner = unwrapSqlTemplate(sqlText);
  if (!inner) return true;
  const masked = inner
    .replace(/'(?:''|[^'])*'/g, "''")
    .replace(
      /\bFOR\s+(?:NO\s+KEY\s+)?(?:UPDATE|SHARE)(?:\s+OF\s+[^\s;]+)?(?:\s+(?:NOWAIT|SKIP\s+LOCKED))?\b/gi,
      " ",
    )
    .trim();

  if (!/^(?:SELECT|WITH)\b/i.test(masked)) {
    return true;
  }

  return /\b(?:INSERT\s+INTO|UPDATE\s+["A-Za-z_]|DELETE\s+FROM|MERGE\s+INTO|TRUNCATE\b|ALTER\s+(?:TABLE|INDEX|VIEW)|DROP\b|CREATE\b)/i.test(
    masked,
  );
}

function analyzeRawSql(
  sqlText: string,
  methodNameText: string,
  queryNode: ts.Node,
  boundary: ts.Node,
  sourceFile: ts.SourceFile,
  isWrite = false,
): "skip" | "whitelist" | "explicit" | "parent" | "pattern" | "unsafe" {
  if (isRawSqlSafeInfrastructure(sqlText)) {
    return "skip";
  }

  if (rawSqlHasTenantPredicate(sqlText)) {
    return "explicit";
  }

  const referencedTables = extractReferencedRawTables(sqlText);
  if (
    referencedTables.length > 0 &&
    referencedTables.every((t) => isModelWithoutOrg(t.replace(/_/g, "")))
  ) {
    return "whitelist";
  }

  if (hasValidParentGuard(queryNode, boundary, sourceFile, isWrite)) {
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
            isRawSqlMutating(detected.rawSqlText, detected.methodName),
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
            const localVars = collectReachingLocalBindings(
              boundary,
              node.getStart(sourceFile),
            );
            const hasExplicit = queryArgsHaveExplicitTenantScope(
              detected.methodName,
              detected.args,
              localVars,
            );

            if (hasExplicit) {
              explicitFilterCount++;
            } else if (
              hasValidParentGuard(
                node,
                boundary,
                sourceFile,
                WRITE_METHODS.has(detected.methodName),
              )
            ) {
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
