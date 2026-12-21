import * as fs from "node:fs";
import * as path from "node:path";
import ts from "typescript";
import {
  AUDIT_ACTIONS,
  AUDIT_ACTION_REGISTRY,
  USER_SECURITY_ACTIONS,
} from "../packages/shared/src/audit-log";
import { en } from "../apps/web/src/i18n/locales/en";
import { vi } from "../apps/web/src/i18n/locales/vi";

export interface AuditActionI18nResult {
  totalAuditActions: number;
  totalSecurityActions: number;
  missingRegistry: string[];
  missingAuditVi: string[];
  missingAuditEn: string[];
  missingSecurityVi: string[];
  missingSecurityEn: string[];
  unregisteredUsages: Array<{ file: string; line: number; action: string }>;
  compliant: boolean;
}

export interface ControllerMutationViolation {
  file: string;
  line: number;
  method: string;
  decorator: "Post" | "Put" | "Patch" | "Delete";
}

export interface ControllerMutationResult {
  totalControllers: number;
  totalMutatingRoutes: number;
  exemptCount: number;
  violations: ControllerMutationViolation[];
  compliant: boolean;
}

export interface AuditCoverageReport {
  actions: AuditActionI18nResult;
  mutations: ControllerMutationResult;
  compliant: boolean;
}

const HTTP_MUTATION_DECORATORS = new Set(["Post", "Put", "Patch", "Delete"]);

/**
 * Explicitly documented exemptions for mutating routes that intentionally do not
 * write to OrganizationAuditLog (pure-read POSTs, public telemetry, auth flows
 * tracked in UserSecurityLog, notification read state, and dev seed helpers).
 */
export const EXEMPT_MUTATION_ROUTES: Record<string, string> = {
  // Public telemetry / health / utility
  "apps/api/src/sourcing/sourcing.controller.ts::recordPublicClick":
    "High-volume public click telemetry excluded by design",
  "apps/api/src/notifications/notifications.controller.ts::readAll":
    "Per-user notification read state excluded by design",
  "apps/api/src/notifications/notifications.controller.ts::readOne":
    "Per-user notification read state excluded by design",
  "apps/api/src/notifications/notifications.controller.ts::unreadOne":
    "Per-user notification read state excluded by design",
  "apps/api/src/notifications/notifications.controller.ts::updatePreferences":
    "Per-user notification preference toggle excluded by design",
  // Pure-read POST endpoints (preview / test / AI generation without config mutation)
  "apps/api/src/candidates/candidates.controller.ts::previewImport":
    "Read-only import preview (no DB mutation)",
  "apps/api/src/ai/ai-settings.controller.ts::testConnection":
    "Connection probe only",
  "apps/api/src/ai/ai-settings.controller.ts::testFeatureRoute":
    "Route probe only",
  "apps/api/src/ai/ai-settings.controller.ts::generateScreeningQuestions":
    "Read-only AI generation helper",
  "apps/api/src/ai/ai-settings.controller.ts::generateScoringCriteria":
    "Read-only AI generation helper",
  "apps/api/src/webhook-settings/webhook-settings.controller.ts::testConnection":
    "Webhook connectivity probe only",
  "apps/api/src/email/email.controller.ts::previewTemplate":
    "Read-only template preview",
  "apps/api/src/email/email.controller.ts::renderEmailPreview":
    "Read-only email preview",
  // Auth endpoints use UserSecurityService (checked at module level too)
  "apps/api/src/auth/auth.controller.ts::refresh":
    "Session rotation logged only on reuse detection",
  "apps/api/src/auth/auth.controller.ts::register":
    "Self-service registration creates new user account",
  "apps/api/src/auth/auth.controller.ts::seedDemo":
    "Development demo seed helper",
  // Public contact/lead/support or cache-only endpoints (if any)
  "apps/api/src/jobs/jobs.controller.ts::generateDescription":
    "Read-only AI description helper",
  "apps/api/src/jobs/jobs.controller.ts::previewDescription":
    "Read-only job preview helper",
};

const AUDIT_CALL_METHODS = new Set([
  "logOrg",
  "logOrgChange",
  "logPlatform",
  "logEvent",
]);

/**
 * Inspects TypeScript AST for actual CallExpression invocations of audit/security
 * logging helpers (supports direct calls, property access, and optional chaining).
 */
export function hasAuditLogCallInSource(
  sourceText: string,
  filePath: string,
): boolean {
  const sourceFile = ts.createSourceFile(
    filePath,
    sourceText,
    ts.ScriptTarget.Latest,
    true,
  );
  let found = false;

  const visit = (node: ts.Node): void => {
    if (found) return;
    if (ts.isCallExpression(node)) {
      const expr = node.expression;
      const methodName = ts.isIdentifier(expr)
        ? expr.text
        : ts.isPropertyAccessExpression(expr)
          ? expr.name.text
          : null;
      if (methodName && AUDIT_CALL_METHODS.has(methodName)) {
        found = true;
        return;
      }
    }
    ts.forEachChild(node, visit);
  };

  visit(sourceFile);
  return found;
}

function resolveWorkspaceRoot(): string {
  let curr = process.cwd();
  while (curr && curr !== path.dirname(curr)) {
    if (fs.existsSync(path.join(curr, "pnpm-workspace.yaml"))) {
      return curr;
    }
    curr = path.dirname(curr);
  }
  return process.cwd();
}

function normalizeRel(root: string, filePath: string): string {
  return path.relative(root, filePath).replace(/\\/g, "/");
}

function collectSourceFiles(
  dir: string,
  predicate: (name: string) => boolean,
): string[] {
  const results: string[] = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir)) {
    const full = path.join(dir, entry);
    const stat = fs.statSync(full);
    if (stat.isDirectory()) {
      results.push(...collectSourceFiles(full, predicate));
    } else if (
      predicate(entry) &&
      !entry.endsWith(".spec.ts") &&
      !entry.endsWith(".test.ts")
    ) {
      results.push(full);
    }
  }
  return results;
}

function hasNonBlankString(obj: Record<string, unknown>, key: string): boolean {
  return (
    Object.prototype.hasOwnProperty.call(obj, key) &&
    typeof obj[key] === "string" &&
    (obj[key] as string).trim().length > 0
  );
}

/**
 * Scans TypeScript source text for `AUDIT_ACTIONS.<KEY>` accesses and returns
 * any keys missing from the provided registry.
 */
export function findUnregisteredAuditActionUsages(
  sourceText: string,
  filePath: string,
  registry: Record<string, unknown> = AUDIT_ACTION_REGISTRY,
): Array<{ file: string; line: number; action: string }> {
  const sourceFile = ts.createSourceFile(
    filePath,
    sourceText,
    ts.ScriptTarget.Latest,
    true,
  );
  const issues: Array<{ file: string; line: number; action: string }> = [];

  const visit = (node: ts.Node): void => {
    if (
      ts.isPropertyAccessExpression(node) &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === "AUDIT_ACTIONS"
    ) {
      const actionKey = node.name.text;
      if (!Object.prototype.hasOwnProperty.call(registry, actionKey)) {
        const { line } = sourceFile.getLineAndCharacterOfPosition(
          node.getStart(sourceFile),
        );
        issues.push({ file: filePath, line: line + 1, action: actionKey });
      }
    }
    ts.forEachChild(node, visit);
  };

  visit(sourceFile);
  return issues;
}

/**
 * Verifies every AUDIT_ACTIONS and USER_SECURITY_ACTIONS key is registered and
 * localized in both en.ts and vi.ts, and scans API sources for unregistered keys.
 */
export function auditActionRegistryAndI18n(
  options: {
    auditActions?: Record<string, string>;
    actionRegistry?: Record<string, unknown>;
    securityActions?: Record<string, string>;
    viAuditActions?: Record<string, unknown>;
    enAuditActions?: Record<string, unknown>;
    viSecurityActions?: Record<string, unknown>;
    enSecurityActions?: Record<string, unknown>;
    apiSrcDir?: string;
    workspaceRoot?: string;
  } = {},
): AuditActionI18nResult {
  const root = options.workspaceRoot ?? resolveWorkspaceRoot();
  const auditActions = options.auditActions ?? AUDIT_ACTIONS;
  const actionRegistry = options.actionRegistry ?? AUDIT_ACTION_REGISTRY;
  const securityActions = options.securityActions ?? USER_SECURITY_ACTIONS;
  const viAuditActions = options.viAuditActions ?? vi.settings.auditLog.actions;
  const enAuditActions = options.enAuditActions ?? en.settings.auditLog.actions;
  const viSecurityActions =
    options.viSecurityActions ?? vi.settings.accountSecurity.actions;
  const enSecurityActions =
    options.enSecurityActions ?? en.settings.accountSecurity.actions;

  const missingRegistry: string[] = [];
  const missingAuditVi: string[] = [];
  const missingAuditEn: string[] = [];
  const missingSecurityVi: string[] = [];
  const missingSecurityEn: string[] = [];

  for (const key of Object.keys(auditActions)) {
    if (!Object.prototype.hasOwnProperty.call(actionRegistry, key)) {
      missingRegistry.push(key);
    }
    if (!hasNonBlankString(viAuditActions, key)) missingAuditVi.push(key);
    if (!hasNonBlankString(enAuditActions, key)) missingAuditEn.push(key);
  }

  for (const key of Object.keys(securityActions)) {
    if (!hasNonBlankString(viSecurityActions, key)) missingSecurityVi.push(key);
    if (!hasNonBlankString(enSecurityActions, key)) missingSecurityEn.push(key);
  }

  const unregisteredUsages: Array<{
    file: string;
    line: number;
    action: string;
  }> = [];
  const apiSrcDir = options.apiSrcDir ?? path.join(root, "apps/api/src");
  if (fs.existsSync(apiSrcDir)) {
    const files = collectSourceFiles(apiSrcDir, (name) => name.endsWith(".ts"));
    for (const file of files) {
      const content = fs.readFileSync(file, "utf8");
      if (!content.includes("AUDIT_ACTIONS.")) continue;
      unregisteredUsages.push(
        ...findUnregisteredAuditActionUsages(
          content,
          normalizeRel(root, file),
          actionRegistry,
        ),
      );
    }
  }

  const compliant =
    missingRegistry.length === 0 &&
    missingAuditVi.length === 0 &&
    missingAuditEn.length === 0 &&
    missingSecurityVi.length === 0 &&
    missingSecurityEn.length === 0 &&
    unregisteredUsages.length === 0;

  return {
    totalAuditActions: Object.keys(auditActions).length,
    totalSecurityActions: Object.keys(securityActions).length,
    missingRegistry,
    missingAuditVi,
    missingAuditEn,
    missingSecurityVi,
    missingSecurityEn,
    unregisteredUsages,
    compliant,
  };
}

/**
 * Inspects a single controller file's AST for mutating route handlers.
 */
export function findControllerMutatingRoutes(
  sourceText: string,
  filePath: string,
): Array<{
  file: string;
  line: number;
  method: string;
  decorator: "Post" | "Put" | "Patch" | "Delete";
}> {
  const sourceFile = ts.createSourceFile(
    filePath,
    sourceText,
    ts.ScriptTarget.Latest,
    true,
  );
  const routes: Array<{
    file: string;
    line: number;
    method: string;
    decorator: "Post" | "Put" | "Patch" | "Delete";
  }> = [];

  const visit = (node: ts.Node): void => {
    if (ts.isMethodDeclaration(node) && node.name) {
      const decorators = ts.getDecorators(node);
      if (decorators) {
        for (const decorator of decorators) {
          const expr = decorator.expression;
          const ident = ts.isCallExpression(expr)
            ? ts.isIdentifier(expr.expression)
              ? expr.expression.text
              : null
            : ts.isIdentifier(expr)
              ? expr.text
              : null;
          if (ident && HTTP_MUTATION_DECORATORS.has(ident)) {
            const { line } = sourceFile.getLineAndCharacterOfPosition(
              decorator.getStart(sourceFile),
            );
            routes.push({
              file: filePath,
              line: line + 1,
              method: node.name.getText(sourceFile),
              decorator: ident as "Post" | "Put" | "Patch" | "Delete",
            });
            break;
          }
        }
      }
    }
    ts.forEachChild(node, visit);
  };

  visit(sourceFile);
  return routes;
}

/**
 * Verifies every non-exempt mutating controller route belongs to a module that
 * invokes audit or security logging.
 */
export function auditControllerMutationCoverage(
  options: {
    apiSrcDir?: string;
    workspaceRoot?: string;
    exemptRoutes?: Record<string, string>;
  } = {},
): ControllerMutationResult {
  const root = options.workspaceRoot ?? resolveWorkspaceRoot();
  const apiSrcDir = options.apiSrcDir ?? path.join(root, "apps/api/src");
  const exemptRoutes = options.exemptRoutes ?? EXEMPT_MUTATION_ROUTES;
  const controllers = collectSourceFiles(apiSrcDir, (name) =>
    name.endsWith(".controller.ts"),
  );

  const moduleAuditCache = new Map<string, boolean>();
  const moduleHasAuditCall = (controllerFile: string): boolean => {
    const dir = path.dirname(controllerFile);
    if (moduleAuditCache.has(dir)) {
      return moduleAuditCache.get(dir)!;
    }
    const tsFiles = collectSourceFiles(dir, (name) => name.endsWith(".ts"));
    const hasAudit = tsFiles.some((f) =>
      hasAuditLogCallInSource(
        fs.readFileSync(f, "utf8"),
        normalizeRel(root, f),
      ),
    );
    moduleAuditCache.set(dir, hasAudit);
    return hasAudit;
  };

  let totalMutatingRoutes = 0;
  let exemptCount = 0;
  const violations: ControllerMutationViolation[] = [];

  for (const controllerFile of controllers) {
    const relPath = normalizeRel(root, controllerFile);
    const content = fs.readFileSync(controllerFile, "utf8");
    const routes = findControllerMutatingRoutes(content, relPath);
    const hasModuleAudit = moduleHasAuditCall(controllerFile);

    for (const route of routes) {
      totalMutatingRoutes += 1;
      const routeKey = `${relPath}::${route.method}`;
      if (Object.prototype.hasOwnProperty.call(exemptRoutes, routeKey)) {
        exemptCount += 1;
        continue;
      }
      if (!hasModuleAudit) {
        violations.push(route);
      }
    }
  }

  return {
    totalControllers: controllers.length,
    totalMutatingRoutes,
    exemptCount,
    violations,
    compliant: violations.length === 0,
  };
}

export function runAuditCoverageCheck(): AuditCoverageReport {
  const actions = auditActionRegistryAndI18n();
  const mutations = auditControllerMutationCoverage();
  return {
    actions,
    mutations,
    compliant: actions.compliant && mutations.compliant,
  };
}

if (
  process.argv[1] &&
  process.argv[1]
    .replace(/\\/g, "/")
    .endsWith("scripts/check-audit-coverage.ts")
) {
  const report = runAuditCoverageCheck();
  console.log("=================================================");
  console.log("Audit Log Registry, i18n & Mutation Coverage Gate");
  console.log("=================================================");
  console.log(
    `Actions: ${report.actions.totalAuditActions} org audit, ${report.actions.totalSecurityActions} security`,
  );
  console.log(
    `Controllers: ${report.mutations.totalControllers}, Mutating routes: ${report.mutations.totalMutatingRoutes} (${report.mutations.exemptCount} exempt)`,
  );

  if (!report.actions.compliant) {
    if (report.actions.missingRegistry.length) {
      console.error(
        "[FAIL] Missing in AUDIT_ACTION_REGISTRY:",
        report.actions.missingRegistry,
      );
    }
    if (report.actions.missingAuditVi.length) {
      console.error(
        "[FAIL] Missing audit actions in vi.ts:",
        report.actions.missingAuditVi,
      );
    }
    if (report.actions.missingAuditEn.length) {
      console.error(
        "[FAIL] Missing audit actions in en.ts:",
        report.actions.missingAuditEn,
      );
    }
    if (report.actions.missingSecurityVi.length) {
      console.error(
        "[FAIL] Missing security actions in vi.ts:",
        report.actions.missingSecurityVi,
      );
    }
    if (report.actions.missingSecurityEn.length) {
      console.error(
        "[FAIL] Missing security actions in en.ts:",
        report.actions.missingSecurityEn,
      );
    }
    if (report.actions.unregisteredUsages.length) {
      console.error(
        "[FAIL] Unregistered AUDIT_ACTIONS usages:",
        report.actions.unregisteredUsages,
      );
    }
  } else {
    console.log(
      "[PASS] 100% audit & security actions registered and localized (vi + en)",
    );
  }

  if (!report.mutations.compliant) {
    console.error("[FAIL] Un-audited mutating controller routes:");
    for (const v of report.mutations.violations) {
      console.error(`  - ${v.file}:${v.line} @${v.decorator} ${v.method}`);
    }
  } else {
    console.log(
      "[PASS] 100% non-exempt mutating routes live in audited modules",
    );
  }

  if (!report.compliant) {
    process.exit(1);
  }
  console.log("\n[SUCCESS] Audit coverage gate passed!");
}
