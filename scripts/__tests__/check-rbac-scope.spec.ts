import { describe, expect, it } from "vitest";
import {
  auditRbacScope,
  scanBackendContent,
  scanFrontendContent,
} from "../check-rbac-scope.ts";

describe("check-rbac-scope static AST gate", () => {
  it("flags raw application:view and interview:view permission helper calls in backend modules", () => {
    const badCode = `
      async function load(resolver: any, user: any) {
        const canApps = await resolveUserWorkspacePermission(resolver, user, "application:view");
        const canIntv = await this.hasWorkspacePermission(user, "interview:view");
        return canApps && canIntv;
      }
    `;
    const violations = scanBackendContent(
      "apps/api/src/jobs/jobs.controller.ts",
      badCode,
    );
    expect(violations).toHaveLength(2);
    expect(violations.every((v) => v.rule === "backend-centralization")).toBe(
      true,
    );
  });

  it("allows @RequireAnyPermission decorators and resolveWorkspaceReadScope in backend", () => {
    const goodCode = `
      @RequireAnyPermission("application:view", "application:view_assigned")
      async list(req: any) {
        return resolveWorkspaceReadScope(this.permissionResolver, req.user);
      }
    `;
    expect(
      scanBackendContent("apps/api/src/jobs/jobs.controller.ts", goodCode),
    ).toEqual([]);
  });

  it("flags single-permission hooks for two-tier view permissions in frontend", () => {
    const badFrontend = `
      const a = useHasPermission("application:view");
      const b = usePermissionState("interview:view");
    `;
    const violations = scanFrontendContent(
      "apps/web/src/components/example.tsx",
      badFrontend,
      false,
    );
    expect(violations).toHaveLength(2);
    expect(violations.every((v) => v.rule === "frontend-two-tier-view")).toBe(
      true,
    );
  });

  it("flags ungated cross-domain queries in workspace routes and allows enabled-gated ones", () => {
    const badWorkspace = `
      const { data: jobs = [] } = useAllJobs(user?.organizationId);
      const { data: members = [] } = useOrgMembers();
    `;
    const violations = scanFrontendContent(
      "apps/web/src/app/(workspace)/example/page.tsx",
      badWorkspace,
      true,
    );
    expect(violations).toHaveLength(2);
    expect(violations.every((v) => v.rule === "frontend-query-gating")).toBe(
      true,
    );

    const goodWorkspace = `
      const { data: jobs = [] } = useAllJobs(user?.organizationId, { enabled: canViewJobs });
      const { data: members = [] } = useOrgMembers({ enabled: canManageMembers });
      const { data: disabled = [] } = useOrgMembers({ enabled: false });
    `;
    expect(
      scanFrontendContent(
        "apps/web/src/app/(workspace)/example/page.tsx",
        goodWorkspace,
        true,
      ),
    ).toEqual([]);

    const unconditionalWorkspace = `
      const { data: alwaysOn = [] } = useOrgMembers({ enabled: true });
      const { data: undefOn = [] } = useOrgMembers({ enabled: undefined });
    `;
    const unconditionalViolations = scanFrontendContent(
      "apps/web/src/app/(workspace)/example/page.tsx",
      unconditionalWorkspace,
      true,
    );
    expect(unconditionalViolations).toHaveLength(2);
    expect(
      unconditionalViolations.every((v) => v.rule === "frontend-query-gating"),
    ).toBe(true);
  });

  it("passes cleanly across the entire haihire repository", () => {
    const result = auditRbacScope();
    expect(result.backendFilesScanned).toBeGreaterThan(10);
    expect(result.frontendFilesScanned).toBeGreaterThan(20);
    expect(result.violations).toEqual([]);
  }, 15_000);
});
