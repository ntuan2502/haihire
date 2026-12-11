import { describe, it, expect } from "vitest";
import {
  parseControllerContent,
  runPermissionAudit,
} from "../audit-permissions.ts";

describe("audit-permissions: class-level inheritance & AST extraction", () => {
  it("extracts class-level @RequirePermission when method does not declare one", () => {
    const mockControllerCode = `
import { Controller, Get, Post, UseGuards } from "@nestjs/common";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { RolesGuard } from "../auth/guards/roles.guard";
import { RequirePermission } from "../auth/decorators/permissions.decorator";

@Controller("test-settings")
@UseGuards(JwtAuthGuard, RolesGuard)
@RequirePermission("org:view")
export class TestSettingsController {
  @Get()
  async getSettings() {
    return [];
  }

  @Post()
  @RequirePermission("org:update")
  async createSetting() {
    return {};
  }
}
`;

    const { endpoints, violations } = parseControllerContent(
      mockControllerCode,
      "test-settings.controller.ts",
    );

    expect(violations).toHaveLength(0);
    expect(endpoints).toHaveLength(2);

    const getEndpoint = endpoints.find((e) => e.httpMethod === "GET");
    expect(getEndpoint).toBeDefined();
    expect(getEndpoint?.permission).toBe("org:view");
    expect(getEndpoint?.permissionSource).toBe("class");
    expect(getEndpoint?.hasJwtGuard).toBe(true);
    expect(getEndpoint?.hasRolesGuard).toBe(true);

    const postEndpoint = endpoints.find((e) => e.httpMethod === "POST");
    expect(postEndpoint).toBeDefined();
    expect(postEndpoint?.permission).toBe("org:update");
    expect(postEndpoint?.permissionSource).toBe("method");
  });

  it("detects violations when class has @RequirePermission but lacks RolesGuard", () => {
    const mockCode = `
@Controller("missing-roles")
@UseGuards(JwtAuthGuard)
@RequirePermission("org:view")
export class MissingRolesController {
  @Get()
  async getSettings() {
    return [];
  }
}
`;

    const { violations } = parseControllerContent(
      mockCode,
      "missing-roles.controller.ts",
    );

    expect(violations.length).toBeGreaterThan(0);
    expect(violations[0]).toContain("[MISSING ROLES_GUARD]");
  });

  it("detects violations when class has @RequirePermission but lacks JwtAuthGuard", () => {
    const mockCode = `
@Controller("missing-jwt")
@UseGuards(RolesGuard)
@RequirePermission("org:view")
export class MissingJwtController {
  @Get()
  async getSettings() {
    return [];
  }
}
`;

    const { violations } = parseControllerContent(
      mockCode,
      "missing-jwt.controller.ts",
    );

    expect(violations.length).toBeGreaterThan(0);
    expect(violations[0]).toContain("[MISSING JWT_GUARD]");
  });

  it("does not treat imports or OptionalJwtAuthGuard as JwtAuthGuard and supports multiline decorators (C-05)", () => {
    const mockCode = `
import { JwtAuthGuard, OptionalJwtAuthGuard, RolesGuard } from "../auth";

@Controller("traps")
export class TrapsController {
  @Get("optional")
  @UseGuards(
    OptionalJwtAuthGuard,
    RolesGuard,
  )
  @RequirePermission("job:view")
  async optionalTrap() {
    return [];
  }

  @Post("multiline-ok")
  @UseGuards(
    AuthGuard("jwt"),
    TenantGuard,
    RolesGuard,
  )
  @RequirePermission(
    "job:create",
  )
  async multilineOk() {
    return {};
  }
}
`;
    const { endpoints, violations } = parseControllerContent(
      mockCode,
      "traps.controller.ts",
    );

    expect(endpoints).toHaveLength(2);
    expect(endpoints[0].hasJwtGuard).toBe(false);
    expect(endpoints[1].hasJwtGuard).toBe(true);
    expect(endpoints[1].hasRolesGuard).toBe(true);
    expect(endpoints[1].permission).toBe("job:create");
    expect(violations).toHaveLength(1);
    expect(violations[0]).toContain("[MISSING JWT_GUARD]");
    expect(violations[0]).toContain("optionalTrap");
  });

  it("flags inverted guard order and unknown permissions not in PERMISSION_LIST (C-05)", () => {
    const mockCode = `
@Controller("order-and-perm")
export class OrderAndPermController {
  @Get("bad-order")
  @UseGuards(RolesGuard, AuthGuard("jwt"))
  @RequirePermission("job:view")
  async badOrder() {
    return [];
  }

  @Post("tenant-after-roles")
  @UseGuards(AuthGuard("jwt"), RolesGuard, TenantGuard)
  @RequirePermission("job:create")
  async tenantAfterRoles() {
    return {};
  }

  @Patch("unknown-perm")
  @UseGuards(AuthGuard("jwt"), RolesGuard)
  @RequirePermission("nonexistent:permission")
  async unknownPerm() {
    return {};
  }
}
`;
    const { violations } = parseControllerContent(
      mockCode,
      "order-and-perm.controller.ts",
    );

    expect(
      violations.some(
        (v) => v.includes("[INVALID_GUARD_ORDER]") && v.includes("badOrder"),
      ),
    ).toBe(true);
    expect(
      violations.some(
        (v) =>
          v.includes("[INVALID_GUARD_ORDER]") && v.includes("tenantAfterRoles"),
      ),
    ).toBe(true);
    expect(
      violations.some(
        (v) =>
          v.includes("[UNKNOWN_PERMISSION]") &&
          v.includes("nonexistent:permission"),
      ),
    ).toBe(true);
  });

  it("requires explicit method decorators on permission-protected production routes", () => {
    const result = runPermissionAudit();

    expect(result.violations).toHaveLength(0);
    expect(result.controllersScanned).toBe(15);
    expect(result.endpoints.length).toBe(154);
    expect(result.permissionProtectedCount).toBe(107);
    expect(result.methodExplicitCount).toBe(107);
    expect(result.classInheritedCount).toBe(0);
  });

  it("checks runtime bottom-up order for stacked @UseGuards, audits @Sse() routes, and rejects unknown guard named JWT", () => {
    const stackedAndSseCode = `
@Controller("stacked")
export class StackedController {
  @Get("stacked-order")
  @UseGuards(JwtAuthGuard)
  @UseGuards(RolesGuard)
  @RequirePermission("job:view")
  stackedOrder() { return []; }

  @Sse("stream")
  @RequirePermission("job:view")
  stream() { return null; }

  @Get("fake-jwt")
  @UseGuards(JWT, RolesGuard)
  @RequirePermission("job:view")
  fakeJwt() { return []; }
}
`;
    const { violations } = parseControllerContent(
      stackedAndSseCode,
      "stacked.controller.ts",
    );
    expect(
      violations.some(
        (v) =>
          v.includes("[INVALID_GUARD_ORDER]") && v.includes("stackedOrder"),
      ),
    ).toBe(true);
    expect(
      violations.some(
        (v) =>
          v.includes("[MISSING JWT_GUARD]") &&
          v.includes("SSE /stacked/stream"),
      ),
    ).toBe(true);
    expect(
      violations.some(
        (v) => v.includes("[MISSING JWT_GUARD]") && v.includes("fakeJwt"),
      ),
    ).toBe(true);
  });

  it("validates @RequireAnyPermission literals, rejects unknown permissions, and requires RolesGuard", () => {
    const anyPermCode = `
@Controller("any-perm")
export class AnyPermController {
  @Get("status")
  @UseGuards(AuthGuard("jwt"), RolesGuard)
  @RequireAnyPermission("job:view", "candidate:create")
  getStatus() { return {}; }

  @Get("bad-perm")
  @UseGuards(AuthGuard("jwt"), RolesGuard)
  @RequireAnyPermission("job:view", "unknown:perm")
  getBadPerm() { return {}; }

  @Get("no-roles")
  @UseGuards(AuthGuard("jwt"))
  @RequireAnyPermission("job:view", "candidate:create")
  getNoRoles() { return {}; }
}
`;
    const { endpoints, violations } = parseControllerContent(
      anyPermCode,
      "any-perm.controller.ts",
    );
    expect(endpoints[0].permission).toBe("job:view | candidate:create");
    expect(
      violations.some(
        (v) => v.includes("[UNKNOWN_PERMISSION]") && v.includes("unknown:perm"),
      ),
    ).toBe(true);
    expect(
      violations.some(
        (v) => v.includes("[MISSING ROLES_GUARD]") && v.includes("getNoRoles"),
      ),
    ).toBe(true);
  });

  it("mirrors RolesGuard precedence when class declares @RequirePermission and method declares @RequireAnyPermission", () => {
    const precedenceCode = `
@Controller("precedence")
@UseGuards(AuthGuard("jwt"), RolesGuard)
@RequirePermission("org:view")
export class PrecedenceController {
  @Get("status")
  @RequireAnyPermission("job:view", "candidate:create")
  getStatus() { return {}; }
}
`;
    const { endpoints, violations } = parseControllerContent(
      precedenceCode,
      "precedence.controller.ts",
    );
    expect(violations).toHaveLength(0);
    expect(endpoints).toHaveLength(1);
    expect(endpoints[0].permission).toBe("org:view");
    expect(endpoints[0].permissionSource).toBe("class");
  });

  it("evaluates stacked @RequirePermission and @RequireAnyPermission bottom-up so the upper declaration wins", () => {
    const stackedPermCode = `
@Controller("stacked-perms")
@UseGuards(AuthGuard("jwt"), RolesGuard)
export class StackedPermsController {
  @Get("single")
  @RequirePermission("org:view")
  @RequirePermission("job:view")
  getSingle() { return {}; }

  @Get("any")
  @RequireAnyPermission("org:view", "job:view")
  @RequireAnyPermission("candidate:view")
  getAny() { return {}; }
}
`;
    const { endpoints, violations } = parseControllerContent(
      stackedPermCode,
      "stacked-perms.controller.ts",
    );
    expect(violations).toHaveLength(0);
    expect(endpoints).toHaveLength(2);
    expect(endpoints[0].permission).toBe("org:view");
    expect(endpoints[1].permission).toBe("org:view | job:view");
  });
});
