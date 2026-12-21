import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  auditActionRegistryAndI18n,
  auditControllerMutationCoverage,
  findControllerMutatingRoutes,
  findUnregisteredAuditActionUsages,
  hasAuditLogCallInSource,
  runAuditCoverageCheck,
} from "../check-audit-coverage.ts";

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("check-audit-coverage CI gate", () => {
  it("passes on the live repository", () => {
    const report = runAuditCoverageCheck();
    expect(report.actions.compliant).toBe(true);
    expect(report.mutations.compliant).toBe(true);
    expect(report.compliant).toBe(true);
  });

  it("flags missing registry entries and vi/en translations", () => {
    const res = auditActionRegistryAndI18n({
      auditActions: { DEMO_CREATED: "DEMO_CREATED" },
      actionRegistry: {},
      securityActions: { SEC_EVENT: "SEC_EVENT" },
      viAuditActions: {},
      enAuditActions: { DEMO_CREATED: "Demo Created" },
      viSecurityActions: { SEC_EVENT: "Su kien" },
      enSecurityActions: {},
      apiSrcDir: path.join(os.tmpdir(), "non-existent-api-src-audit"),
    });

    expect(res.compliant).toBe(false);
    expect(res.missingRegistry).toEqual(["DEMO_CREATED"]);
    expect(res.missingAuditVi).toEqual(["DEMO_CREATED"]);
    expect(res.missingAuditEn).toEqual([]);
    expect(res.missingSecurityVi).toEqual([]);
    expect(res.missingSecurityEn).toEqual(["SEC_EVENT"]);
  });

  it("detects unregistered AUDIT_ACTIONS usages in TypeScript source", () => {
    const issues = findUnregisteredAuditActionUsages(
      "await auditLog.logOrg(orgId, null, AUDIT_ACTIONS.KNOWN_OP, 'JOB');\nawait auditLog.logOrg(orgId, null, AUDIT_ACTIONS.GHOST_OP, 'JOB');",
      "demo.service.ts",
      { KNOWN_OP: {} },
    );
    expect(issues).toEqual([
      { file: "demo.service.ts", line: 2, action: "GHOST_OP" },
    ]);
  });

  it("flags mutating controller routes in modules without audit calls or exemption", () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "audit-cov-"));
    tempDirs.push(tmpRoot);
    const modDir = path.join(tmpRoot, "apps/api/src/widgets");
    fs.mkdirSync(modDir, { recursive: true });
    fs.writeFileSync(
      path.join(modDir, "widgets.controller.ts"),
      `
      import { Controller, Post, Delete } from "@nestjs/common";
      @Controller("widgets")
      export class WidgetsController {
        @Post() createWidget() {}
        @Delete(":id") removeWidget() {}
      }`,
    );
    fs.writeFileSync(
      path.join(modDir, "widgets.service.ts"),
      "export class WidgetsService { create() {} }",
    );

    const parsed = findControllerMutatingRoutes(
      fs.readFileSync(path.join(modDir, "widgets.controller.ts"), "utf8"),
      "apps/api/src/widgets/widgets.controller.ts",
    );
    expect(parsed).toHaveLength(2);

    const failing = auditControllerMutationCoverage({
      workspaceRoot: tmpRoot,
      apiSrcDir: path.join(tmpRoot, "apps/api/src"),
      exemptRoutes: {
        "apps/api/src/widgets/widgets.controller.ts::removeWidget":
          "Exempt test",
      },
    });
    expect(failing.compliant).toBe(false);
    expect(failing.exemptCount).toBe(1);
    expect(failing.violations.map((v) => v.method)).toEqual(["createWidget"]);

    fs.writeFileSync(
      path.join(modDir, "widgets.service.ts"),
      "export class WidgetsService { constructor(private readonly auditLog: unknown) {} create() { /* TODO: logOrg */ } }",
    );
    const falsePositiveCheck = auditControllerMutationCoverage({
      workspaceRoot: tmpRoot,
      apiSrcDir: path.join(tmpRoot, "apps/api/src"),
      exemptRoutes: {},
    });
    expect(falsePositiveCheck.compliant).toBe(false);
    expect(
      hasAuditLogCallInSource(
        "class S { constructor(private readonly auditLog: any) {} // logOrg()\n }",
        "s.ts",
      ),
    ).toBe(false);
    expect(
      hasAuditLogCallInSource(
        "class S { run() { this.auditLog?.logOrg(); } }",
        "s.ts",
      ),
    ).toBe(true);

    fs.writeFileSync(
      path.join(modDir, "widgets.service.ts"),
      "export class WidgetsService { create() { this.auditLog.logOrg(); } }",
    );
    const passing = auditControllerMutationCoverage({
      workspaceRoot: tmpRoot,
      apiSrcDir: path.join(tmpRoot, "apps/api/src"),
      exemptRoutes: {},
    });
    expect(passing.compliant).toBe(true);
  });
});
