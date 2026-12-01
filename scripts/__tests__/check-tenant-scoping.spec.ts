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

  it("Test 16: enforces alias snapshots, full-path mismatch exits, branch polarity, batch write count checks, target ID reassignment, strict raw SQL rules, createMany row checks, and excludes nested include filters", () => {
    const cases: Array<{
      name: string;
      code: string;
      expectedCompliant: boolean;
    }> = [
      {
        name: "Alias captured before late mutation resolves initial empty filter (#4)",
        expectedCompliant: false,
        code: `export class AliasLateMutationService {
          async find(organizationId: string) {
            let filter = {};
            const where = filter;
            filter = { organizationId };
            return this.prisma.candidate.findMany({ where });
          }
        }`,
      },
      {
        name: "Alias captured from safe snapshot stays safe when original changes later (#4)",
        expectedCompliant: true,
        code: `export class AliasSafeSnapshotService {
          async find(organizationId: string) {
            let filter = { organizationId };
            const where = filter;
            filter = {};
            return this.prisma.candidate.findMany({ where });
          }
        }`,
      },
      {
        name: "Mismatch branch with non-exhaustive conditional return fails (#5)",
        expectedCompliant: false,
        code: `export class PartialExitGuardService {
          async run(row: { organizationId: string }, organizationId: string, id: string, flag: boolean) {
            if (row.organizationId !== organizationId) {
              if (flag) return;
            }
            return this.prisma.candidate.update({ where: { id }, data: { firstName: "X" } });
          }
        }`,
      },
      {
        name: "Mismatch branch where all paths exit passes (#5)",
        expectedCompliant: true,
        code: `export class ExhaustiveExitGuardService {
          async run(row: { organizationId: string }, organizationId: string, id: string, flag: boolean) {
            if (row.organizationId !== organizationId) {
              if (flag) return;
              throw new AppForbiddenException("Forbidden");
            }
            return this.prisma.candidate.update({ where: { id }, data: { firstName: "X" } });
          }
        }`,
      },
      {
        name: "Write inside mismatch if branch fails (#6)",
        expectedCompliant: false,
        code: `export class MismatchBranchWriteService {
          async run(row: { organizationId: string }, organizationId: string, id: string) {
            if (row.organizationId !== organizationId) {
              return this.prisma.candidate.update({ where: { id }, data: { firstName: "X" } });
            }
          }
        }`,
      },
      {
        name: "Write inside equality match if branch passes (#6)",
        expectedCompliant: true,
        code: `export class MatchBranchWriteService {
          async run(row: { organizationId: string }, organizationId: string, id: string) {
            if (row.organizationId === organizationId) {
              return this.prisma.candidate.update({ where: { id }, data: { firstName: "X" } });
            }
          }
        }`,
      },
      {
        name: "Empty-possible updateMany without positive count guard fails (#7)",
        expectedCompliant: false,
        code: `export class UncheckedBatchWriteService {
          async run(id: string, organizationId: string) {
            await this.prisma.candidate.updateMany({ where: { id, organizationId }, data: { firstName: "X" } });
            return this.prisma.candidate.update({ where: { id }, data: { lastName: "Y" } });
          }
        }`,
      },
      {
        name: "updateMany with positive count exit guard passes (#7)",
        expectedCompliant: true,
        code: `export class CheckedBatchWriteService {
          async run(id: string, organizationId: string) {
            const res = await this.prisma.candidate.updateMany({ where: { id, organizationId }, data: { firstName: "X" } });
            if (res.count === 0) throw new AppForbiddenException("Forbidden");
            return this.prisma.candidate.update({ where: { id }, data: { lastName: "Y" } });
          }
        }`,
      },
      {
        name: "Reassigned shared target ID after scoped lookup fails (#8)",
        expectedCompliant: false,
        code: `export class ReassignedIdGuardService {
          async run(id: string, otherId: string, organizationId: string) {
            await this.prisma.candidate.findFirstOrThrow({ where: { id, organizationId } });
            id = otherId;
            return this.prisma.candidate.update({ where: { id }, data: { firstName: "X" } });
          }
        }`,
      },
      {
        name: "Advisory lock followed by FROM candidate is not skipped (#9)",
        expectedCompliant: false,
        code: `export class LockWithFromService {
          async run() {
            return this.prisma.$queryRaw\`SELECT pg_advisory_xact_lock(1) FROM "candidate" WHERE (true)\`;
          }
        }`,
      },
      {
        name: "Standalone advisory lock passes as skipped infra (#9)",
        expectedCompliant: true,
        code: `export class StandaloneLockService {
          async run() {
            await this.prisma.$executeRaw\`SELECT pg_advisory_xact_lock(1)\`;
          }
        }`,
      },
      {
        name: "Raw SQL OR with unscoped alternative fails (#10)",
        expectedCompliant: false,
        code: `export class RawOrLeakService {
          async run(organizationId: string) {
            return this.prisma.$queryRaw\`SELECT "id" FROM "candidate" WHERE "organizationId" = \${organizationId} OR "deletedAt" IS NULL\`;
          }
        }`,
      },
      {
        name: "Raw SQL OR with tenant check in every branch passes (#10)",
        expectedCompliant: true,
        code: `export class RawOrSafeService {
          async run(id: string, organizationId: string) {
            return this.prisma.$queryRaw\`SELECT "id" FROM "candidate" WHERE ("organizationId" = \${organizationId} AND "id" = \${id}) OR ("organizationId" = \${organizationId} AND "email" = 'a')\`;
          }
        }`,
      },
      {
        name: "Joined whitelisted and tenant-scoped table fails without tenant filter (#11)",
        expectedCompliant: false,
        code: `export class RawJoinLeakService {
          async run() {
            return this.prisma.$queryRaw\`SELECT u."id" FROM "user" u JOIN "candidate" c ON c."userId" = u."id"\`;
          }
        }`,
      },
      {
        name: "Raw UPDATE RETURNING via $queryRaw is classified as write so post-query check fails (#12)",
        expectedCompliant: false,
        code: `export class RawReturningWriteService {
          async run(id: string, organizationId: string) {
            const rows = await this.prisma.$queryRaw\`UPDATE "candidate" SET "firstName" = 'X' WHERE "id" = \${id} RETURNING "organizationId"\`;
            if (rows[0].organizationId !== organizationId) {
              throw new AppForbiddenException("Forbidden");
            }
            return rows;
          }
        }`,
      },
      {
        name: "Raw SELECT FOR UPDATE passes post-query read guard (#12)",
        expectedCompliant: true,
        code: `export class RawForUpdateReadService {
          async run(id: string, organizationId: string) {
            const rows = await this.prisma.$queryRaw\`SELECT "id", "organizationId" FROM "candidate" WHERE "id" = \${id} FOR UPDATE\`;
            if (rows[0].organizationId !== organizationId) {
              throw new AppForbiddenException("Forbidden");
            }
            return rows;
          }
        }`,
      },
      {
        name: "createMany batch with one unscoped row fails (#13)",
        expectedCompliant: false,
        code: `export class BatchPartialInsertService {
          async run(organizationId: string) {
            return this.prisma.candidate.createMany({ data: [{ id: "1", organizationId }, { id: "2" }] });
          }
        }`,
      },
      {
        name: "createMany batch with all rows scoped passes (#13)",
        expectedCompliant: true,
        code: `export class BatchFullInsertService {
          async run(organizationId: string) {
            return this.prisma.candidate.createMany({ data: [{ id: "1", organizationId }, { id: "2", organizationId }] });
          }
        }`,
      },
      {
        name: "Root findMany with org filter only inside include.applications.where fails (#14)",
        expectedCompliant: false,
        code: `export class IncludeOnlyScopeService {
          async run(organizationId: string) {
            return this.prisma.candidate.findMany({ include: { applications: { where: { organizationId } } } });
          }
        }`,
      },
      {
        name: "Batch count >= 0 guard can be true on zero rows and fails (#7b)",
        expectedCompliant: false,
        code: `export class NonStrictBatchCountService {
          async run(id: string, organizationId: string) {
            const res = await this.prisma.candidate.updateMany({ where: { id, organizationId }, data: { firstName: "X" } });
            if (res.count >= 0) {
              return this.prisma.candidate.update({ where: { id }, data: { lastName: "Y" } });
            }
          }
        }`,
      },
      {
        name: "Batch array length !== 1 guard can be true on empty array and fails (#7c)",
        expectedCompliant: false,
        code: `export class NonStrictArrayLengthService {
          async run(id: string, organizationId: string) {
            const rows = await this.prisma.candidate.updateManyAndReturn({ where: { id, organizationId }, data: { firstName: "X" } });
            if (rows.length !== 1) {
              return this.prisma.candidate.update({ where: { id }, data: { lastName: "Y" } });
            }
          }
        }`,
      },
      {
        name: "Batch count >= 1 and array length !== 0 guards pass (#7d)",
        expectedCompliant: true,
        code: `export class StrictBatchGuardsService {
          async runCount(id: string, organizationId: string) {
            const res = await this.prisma.candidate.updateMany({ where: { id, organizationId }, data: { firstName: "X" } });
            if (res.count >= 1) {
              return this.prisma.candidate.update({ where: { id }, data: { lastName: "Y" } });
            }
          }
          async runArray(id: string, organizationId: string) {
            const rows = await this.prisma.candidate.updateManyAndReturn({ where: { id, organizationId }, data: { firstName: "X" } });
            if (rows.length !== 0) {
              return this.prisma.candidate.update({ where: { id }, data: { lastName: "Y" } });
            }
          }
        }`,
      },
    ];

    for (const tc of cases) {
      const file = path.join(
        tempDir,
        `test16-${tc.name.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.service.ts`,
      );
      fs.writeFileSync(file, tc.code, "utf-8");
      const res = checkTenantScoping({ files: [file] });
      expect(res.compliant, tc.name).toBe(tc.expectedCompliant);
    }
  });
});
