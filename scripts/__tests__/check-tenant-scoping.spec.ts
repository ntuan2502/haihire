import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import * as fs from "node:fs";
import * as path from "node:path";
import * as os from "node:os";
import {
  findTenantServiceFiles,
  checkTenantScoping,
  formatReport,
} from "../check-tenant-scoping.ts";
import {
  MODELS_WITHOUT_ORG_COLUMN,
  NON_TENANT_SCOPED_FILES,
  TENANT_SCOPED_MODULES,
} from "../tenant-scoping.config.ts";

describe("Tenant Scoping Static Analysis Gate (check-tenant-scoping)", () => {
  let tempDir: string;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "tenant-scoping-test-"));
  });

  afterEach(() => {
    if (fs.existsSync(tempDir)) {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  // Test Case 1: Parses services directory correctly, covers all tenant-scoped modules
  it("Test 1: parses services directory correctly, covers all tenant-scoped modules", () => {
    const files = findTenantServiceFiles();
    expect(files.length).toBeGreaterThanOrEqual(8);
    for (const mod of TENANT_SCOPED_MODULES) {
      const matched = files.some((f) =>
        f.replace(/\\/g, "/").includes(`/${mod}/`),
      );
      expect(matched).toBe(true);
    }
  });

  // Test Case 2: Detects query with organizationId filter -> SAFE
  it("Test 2: detects query with organizationId filter -> SAFE", () => {
    const testFile = path.join(tempDir, "sample.service.ts");
    const code = `
@Injectable()
export class SampleService {
  async findJobs(organizationId: string) {
    return this.prisma.job.findMany({
      where: { organizationId },
    });
  }
}
`;
    fs.writeFileSync(testFile, code, "utf-8");

    const result = checkTenantScoping({ files: [testFile] });
    expect(result.compliant).toBe(true);
    expect(result.totalQueries).toBe(1);
    expect(result.safeQueries).toBe(1);
    expect(result.unsafeQueries).toBe(0);
    expect(result.explicitFilterCount).toBe(1);
    expect(result.violations).toHaveLength(0);
  });

  // Test Case 3: Detects query without organizationId in tenant-scoped context -> UNSAFE
  it("Test 3: detects query without organizationId in tenant-scoped context -> UNSAFE", () => {
    const testFile = path.join(tempDir, "unsafe.service.ts");
    const code = `
@Injectable()
export class UnsafeService {
  async getUnscopedCandidates() {
    return this.prisma.candidate.findMany();
  }
}
`;
    fs.writeFileSync(testFile, code, "utf-8");

    const result = checkTenantScoping({ files: [testFile] });
    expect(result.compliant).toBe(false);
    expect(result.totalQueries).toBe(1);
    expect(result.safeQueries).toBe(0);
    expect(result.unsafeQueries).toBe(1);
    expect(result.violations).toHaveLength(1);
    expect(result.violations[0].model).toBe("candidate");
    expect(result.violations[0].reason).toContain("No organizationId filter");
  });

  // Test Case 4: Whitelist model (Organization) query -> SAFE even without organizationId column
  it("Test 4: whitelist model (Organization) query -> SAFE even without organizationId", () => {
    const testFile = path.join(tempDir, "organization.service.ts");
    const code = `
@Injectable()
export class OrganizationService {
  async getOrgById(orgId: string) {
    return this.prisma.organization.findFirst({
      where: { id: orgId },
    });
  }
}
`;
    fs.writeFileSync(testFile, code, "utf-8");

    const result = checkTenantScoping({ files: [testFile] });
    expect(result.compliant).toBe(true);
    expect(result.totalQueries).toBe(1);
    expect(result.safeQueries).toBe(1);
    expect(result.modelWhitelistCount).toBe(1);
    expect(result.violations).toHaveLength(0);
  });

  // Test Case 5: Whitelist file (auth.service.ts, users.service.ts) -> skipped
  it("Test 5: whitelist file (auth.service.ts) -> skipped", () => {
    const allFiles = findTenantServiceFiles();
    const hasAuth = allFiles.some((f) => f.includes("auth.service.ts"));
    const hasUsers = allFiles.some((f) => f.includes("users.service.ts"));
    const hasApp = allFiles.some((f) => f.includes("app.service.ts"));

    expect(hasAuth).toBe(false);
    expect(hasUsers).toBe(false);
    expect(hasApp).toBe(false);
  });

  // Test Case 6: Query after parent verification (function has .organizationId !==) -> SAFE
  it("Test 6: query after parent verification (function has .organizationId !==) -> SAFE", () => {
    const testFile = path.join(tempDir, "guarded.service.ts");
    const code = `
@Injectable()
export class GuardedService {
  async updateCandidate(id: string, tenantOrgId: string) {
    const existing = await this.findOne(id, tenantOrgId);
    if (existing.organizationId !== tenantOrgId) {
      throw new AppForbiddenException("Denied");
    }
    return this.prisma.candidate.update({ where: { id }, data: { firstName: "Active" } });
  }
}
`;
    fs.writeFileSync(testFile, code, "utf-8");

    const result = checkTenantScoping({ files: [testFile] });
    expect(result.compliant).toBe(true);
    expect(result.totalQueries).toBe(1);
    expect(result.safeQueries).toBe(1);
    expect(result.parentGuardCount).toBe(1);
    expect(result.violations).toHaveLength(0);
  });

  // Test Case 7: Output format matches expected (contains CI GATE PASSED/FAILED)
  it("Test 7: output format matches expected (contains CI GATE PASSED/FAILED)", () => {
    const passedReport = formatReport({
      compliant: true,
      totalFiles: 8,
      totalQueries: 213,
      safeQueries: 213,
      unsafeQueries: 0,
      explicitFilterCount: 104,
      modelWhitelistCount: 75,
      parentGuardCount: 34,
      patternMatchCount: 0,
      violations: [],
      scannedFiles: ["file1.ts"],
    });

    expect(passedReport).toContain("[CI GATE PASSED]");
    expect(passedReport).toContain(
      "All 213 tenant-scoped queries are properly isolated!",
    );

    const failedReport = formatReport({
      compliant: false,
      totalFiles: 1,
      totalQueries: 1,
      safeQueries: 0,
      unsafeQueries: 1,
      explicitFilterCount: 0,
      modelWhitelistCount: 0,
      parentGuardCount: 0,
      patternMatchCount: 0,
      violations: [
        {
          file: "apps/api/src/candidates/candidates.service.ts",
          line: 42,
          model: "Candidate",
          snippet: "Candidate.findMany()",
          reason: "No organizationId filter and parent not verified.",
        },
      ],
      scannedFiles: ["candidates.service.ts"],
    });

    expect(failedReport).toContain("[CI GATE FAILED]");
    expect(failedReport).toContain("Found 1 unsafe queries:");
    expect(failedReport).toContain("ACTION REQUIRED:");
  });

  // Test Case 8: Non-compliant result yields violations and marks compliant = false
  it("Test 8: non-compliant result returns compliant: false with detailed violation info", () => {
    const testFile = path.join(tempDir, "multi-violation.service.ts");
    const code = `
@Injectable()
export class MultiViolationService {
  async dangerousDelete(id: string) {
    await this.prisma.job.delete({ where: { id } });
  }
}
`;
    fs.writeFileSync(testFile, code, "utf-8");

    const result = checkTenantScoping({ files: [testFile] });
    expect(result.compliant).toBe(false);
    expect(result.unsafeQueries).toBe(1);
    expect(result.violations[0].model).toBe("job");
    expect(result.violations[0].line).toBe(5);
  });

  // Test Case 9: Safe query patterns (/findBySlug/, /healthCheck/) -> SAFE
  it("Test 9: safe query patterns (/findBySlug/) -> SAFE", () => {
    const testFile = path.join(tempDir, "public.service.ts");
    const code = `
@Injectable()
export class PublicJobsService {
  async findBySlug(slug: string) {
    return this.prisma.job.findFirst({ where: { id: slug } });
  }
}
`;
    fs.writeFileSync(testFile, code, "utf-8");

    const result = checkTenantScoping({ files: [testFile] });
    expect(result.compliant).toBe(true);
    expect(result.patternMatchCount).toBe(1);
    expect(result.violations).toHaveLength(0);
  });

  it("Test 10: parent guard in an earlier method does not exempt an unscoped query in a later method", () => {
    const testFile = path.join(tempDir, "multi-method.service.ts");
    const code = `
@Injectable()
export class MultiMethodService {
  async verifiedMethod(orgId: string, id: string) {
    const item = await this.prisma.job.findFirst({ where: { id } });
    if (!item || item.organizationId !== orgId) {
      throw new AppForbiddenException("FORBIDDEN");
    }
    return item;
  }

  async unscopedLaterMethod(id: string) {
    return this.prisma.candidate.findUnique({ where: { id } });
  }
}
`;
    fs.writeFileSync(testFile, code, "utf-8");

    const result = checkTenantScoping({ files: [testFile] });
    expect(result.compliant).toBe(false);
    expect(result.violations.length).toBeGreaterThanOrEqual(1);
  });

  it("Test 11: selecting organizationId in select: { ... } without a where filter is flagged as unsafe", () => {
    const testFile = path.join(tempDir, "select-mask.service.ts");
    const code = `
@Injectable()
export class SelectMaskService {
  async leakyLookup(id: string) {
    return this.prisma.candidate.findUnique({
      where: { id },
      select: { id: true, organizationId: true },
    });
  }
}
`;
    fs.writeFileSync(testFile, code, "utf-8");

    const result = checkTenantScoping({ files: [testFile] });
    expect(result.compliant).toBe(false);
    expect(result.unsafeQueries).toBe(1);
  });

  it("Test 12: bare throw new AppForbiddenException without organizationId verification does not exempt subsequent queries", () => {
    const testFile = path.join(tempDir, "unrelated-forbidden.service.ts");
    const code = `
@Injectable()
export class UnrelatedForbiddenService {
  async listAll(hasFeatureFlag: boolean) {
    if (!hasFeatureFlag) {
      throw new AppForbiddenException("Feature disabled");
    }
    return this.prisma.candidate.findMany();
  }
}
`;
    fs.writeFileSync(testFile, code, "utf-8");

    const result = checkTenantScoping({ files: [testFile] });
    expect(result.compliant).toBe(false);
    expect(result.unsafeQueries).toBe(1);
  });

  it("Test 13: includes controllers and resolves local variable filter bindings while rejecting long select masks", () => {
    const allFiles = findTenantServiceFiles().map((f) => f.replace(/\\/g, "/"));
    expect(
      allFiles.some((f) => f.endsWith("notifications.controller.ts")),
    ).toBe(true);
    expect(allFiles.some((f) => f.endsWith("notification-recipient.ts"))).toBe(
      true,
    );

    const helperFile = path.join(tempDir, "notification.controller.ts");
    const safeCode = `
export class SampleController {
  async list(orgId: string, userId: string) {
    const baseWhere = { organizationId: orgId, userId };
    const filteredWhere = { ...baseWhere, readAt: null };
    return this.prisma.withTenantRls(orgId, async (tx) => {
      return tx.notification.findMany({ where: filteredWhere });
    });
  }
}
`;
    fs.writeFileSync(helperFile, safeCode, "utf-8");
    expect(checkTenantScoping({ files: [helperFile] }).compliant).toBe(true);

    const longSelectMaskFile = path.join(tempDir, "long-select.service.ts");
    const padding = "x".repeat(400);
    const unsafeCode = `
export class LongSelectService {
  async leaky(id: string) {
    return this.prisma.trackingLink.findFirst({
      where: { id },
      select: {
        id: true,
        // ${padding}
        organizationId: true,
      },
    });
  }
}
`;
    fs.writeFileSync(longSelectMaskFile, unsafeCode, "utf-8");
    const unsafeResult = checkTenantScoping({ files: [longSelectMaskFile] });
    expect(unsafeResult.compliant).toBe(false);
    expect(unsafeResult.unsafeQueries).toBe(1);
  });

  it("Test 14: audits $queryRaw queries and requires organizationId filter or safe pattern", () => {
    const testFile = path.join(tempDir, "raw-sql.service.ts");
    const code = `
export class RawSqlService {
  async unsafeRaw(id: string) {
    return this.prisma.$queryRaw\`SELECT "id" FROM "candidate" WHERE "id" = \${id}\`;
  }
  async safeRaw(id: string, organizationId: string) {
    return this.prisma.$queryRaw\`SELECT "id" FROM "candidate" WHERE "id" = \${id} AND "organizationId" = \${organizationId}\`;
  }
}
`;
    fs.writeFileSync(testFile, code, "utf-8");

    const result = checkTenantScoping({ files: [testFile] });
    expect(result.compliant).toBe(false);
    expect(result.totalQueries).toBe(2);
    expect(result.unsafeQueries).toBe(1);
    expect(result.explicitFilterCount).toBe(1);
  });

  it("Test 15: hardens OR, write data, reassigned local vars, non-branch comparisons, post-write checks, prior lookups, and raw SQL rules", () => {
    const cases: Array<{
      name: string;
      code: string;
      expectedCompliant: boolean;
    }> = [
      {
        name: "OR with only one tenant branch fails",
        expectedCompliant: false,
        code: `export class OrLeakService {
          async find(id: string, organizationId: string) {
            return this.prisma.candidate.findMany({ where: { OR: [{ organizationId }, { id }] } });
          }
        }`,
      },
      {
        name: "OR where every branch has tenant filter passes",
        expectedCompliant: true,
        code: `export class OrSafeService {
          async find(id: string, organizationId: string) {
            return this.prisma.candidate.findMany({ where: { OR: [{ organizationId, id }, { organizationId, email: "a@b.com" }] } });
          }
        }`,
      },
      {
        name: "Reassigned local where binding to {} fails",
        expectedCompliant: false,
        code: `export class ReassignService {
          async find(organizationId: string) {
            let where = { organizationId };
            where = {};
            return this.prisma.candidate.findMany({ where });
          }
        }`,
      },
      {
        name: "Reassigned local where binding inside completed branch fails",
        expectedCompliant: false,
        code: `export class ConditionalReassignService {
          async find(organizationId: string, overrideAll: boolean) {
            let where = { organizationId };
            if (overrideAll) {
              where = {};
            }
            return this.prisma.candidate.findMany({ where });
          }
        }`,
      },
      {
        name: "Unused org comparison without control-flow exit fails",
        expectedCompliant: false,
        code: `export class UnusedCompareService {
          async run(row: { organizationId: string }, organizationId: string) {
            const matches = row.organizationId === organizationId;
            return this.prisma.candidate.findMany();
          }
        }`,
      },
      {
        name: "updateMany with organizationId only in data fails",
        expectedCompliant: false,
        code: `export class WriteDataService {
          async run(id: string, organizationId: string) {
            return this.prisma.candidate.updateMany({ where: { id }, data: { organizationId } });
          }
        }`,
      },
      {
        name: "Post-write ownership check does not guard mutating write",
        expectedCompliant: false,
        code: `export class PostWriteService {
          async run(id: string, organizationId: string) {
            const updated = await this.prisma.candidate.update({ where: { id }, data: { firstName: "X" } });
            if (updated.organizationId !== organizationId) {
              throw new AppForbiddenException("Forbidden");
            }
            return updated;
          }
        }`,
      },
      {
        name: "Unrelated prior scoped lookup without non-null target match fails",
        expectedCompliant: false,
        code: `export class UnrelatedPriorService {
          async run(candA: string, candB: string, organizationId: string) {
            await this.prisma.candidate.findFirst({ where: { id: candA, organizationId } });
            return this.prisma.candidate.findUnique({ where: { id: candB } });
          }
        }`,
      },
      {
        name: "Raw SQL comment pg_advisory_xact_lock and projected organizationId fail",
        expectedCompliant: false,
        code: `export class RawTrapService {
          async commentBypass() {
            return this.prisma.$queryRaw\`SELECT "id" FROM "candidate" /* pg_advisory_xact_lock */\`;
          }
          async projectOnly() {
            return this.prisma.$queryRaw\`SELECT "organizationId" FROM "candidate"\`;
          }
        }`,
      },
    ];

    for (const tc of cases) {
      const file = path.join(
        tempDir,
        `${tc.name.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.service.ts`,
      );
      fs.writeFileSync(file, tc.code, "utf-8");
      const res = checkTenantScoping({ files: [file] });
      expect(res.compliant, tc.name).toBe(tc.expectedCompliant);
    }
  });
});
