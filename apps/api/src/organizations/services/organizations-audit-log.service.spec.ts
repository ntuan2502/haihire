import { describe, it, expect, beforeEach, vi } from "vitest";
import { OrganizationsAuditLogService } from "./organizations-audit-log.service";
import { createMockPrismaService } from "../../test/helpers/prisma-composer-mock";
import { correlationStorage } from "../../common/middleware/correlation-id.middleware";
import type { PrismaService } from "../../prisma/prisma.service";

describe("OrganizationsAuditLogService", () => {
  let service: OrganizationsAuditLogService;
  let mockOrgLogs: Array<{
    id: string;
    organizationId: string;
    actorId: string | null;
    action: string;
    resource: string;
    metadata: string | null;
    createdAt: string;
  }>;
  let mockPlatformLogs: Array<{
    id: string;
    organizationId: string;
    actorId: string;
    action: string;
    resource: string;
    metadata: string | null;
    createdAt: string;
  }>;
  let mockOrgs: Array<{
    id: string;
    name: string;
    slug: string;
    auditLogRetentionDays: number | null;
  }>;
  let mockUsers: Array<{
    id: string;
    name: string;
    email: string;
    role: string;
    avatarUrl: string | null;
  }>;

  beforeEach(() => {
    mockOrgLogs = [];
    mockPlatformLogs = [];
    mockOrgs = [
      {
        id: "org-1",
        name: "Acme Corp",
        slug: "acme-corp",
        auditLogRetentionDays: 90,
      },
      {
        id: "org-2",
        name: "Beta Corp",
        slug: "beta-corp",
        auditLogRetentionDays: null,
      },
    ];
    mockUsers = [
      {
        id: "user-1",
        name: "Admin User",
        email: "admin@test.com",
        role: "ADMIN",
        avatarUrl: null,
      },
    ];

    const mockPrisma = createMockPrismaService({
      organizationAuditLog: mockOrgLogs,
      platformAuditLog: mockPlatformLogs,
      organization: mockOrgs,
      user: mockUsers,
    });

    service = new OrganizationsAuditLogService(mockPrisma as never);
  });

  describe("logOrg", () => {
    it("creates an organization audit log record with serialized metadata", async () => {
      const result = await service.logOrg(
        "org-1",
        "user-1",
        "ROLE_PERMISSIONS_UPDATED",
        "ROLE_PERMISSIONS",
        { role: "RECRUITER", count: 2 },
      );

      expect(result).toBeDefined();
      expect(result.organizationId).toBe("org-1");
      expect(result.actorId).toBe("user-1");
      expect(result.action).toBe("ROLE_PERMISSIONS_UPDATED");
      expect(result.resource).toBe("ROLE_PERMISSIONS");
      expect(result.metadata).toMatchObject({ role: "RECRUITER" });
      expect(mockOrgLogs).toHaveLength(1);
    });

    it("handles null actorId and null metadata gracefully", async () => {
      const result = await service.logOrg(
        "org-1",
        null,
        "SYSTEM_ACTION",
        "SYSTEM",
      );

      expect(result.actorId).toBeNull();
      expect(result.metadata).toBeNull();
      expect(mockOrgLogs).toHaveLength(1);
    });

    it("auto-captures requestId, ipAddress, userAgent from correlationStorage and stores event envelope fields", async () => {
      const result = await correlationStorage.run(
        {
          requestId: "req-xyz-789",
          ipAddress: "198.51.100.42",
          userAgent: "Mozilla/5.0 Chrome/131.0.0.0",
        },
        () =>
          service.logOrg(
            "org-1",
            "user-1",
            "INVITE_CREATED",
            "INVITATION",
            { role: "RECRUITER" },
            undefined,
            {
              targetId: "inv-1",
              targetLabel: "candidate@example.com",
              changes: [
                {
                  field: "invitedEmail",
                  before: null,
                  after: "candidate@example.com",
                },
              ],
            },
          ),
      );

      expect(result.requestId).toBe("req-xyz-789");
      expect(result.ipAddress).toBe("198.51.100.42");
      expect(result.userAgent).toBe("Mozilla/5.0 Chrome/131.0.0.0");
      expect(result.targetId).toBe("inv-1");
      expect(result.targetLabel).toBe("candidate@example.com");
      expect(result.actorEmailSnapshot).toBe("admin@test.com");
    });
  });

  describe("logPlatform", () => {
    it("creates a platform audit log record for platform-level actions", async () => {
      const result = await service.logPlatform(
        "org-deleted-id",
        "user-admin",
        "ORG_DELETED",
        "ORGANIZATION",
        { organizationName: "Acme Corp" },
      );

      expect(result).toBeDefined();
      expect(result.organizationId).toBe("org-deleted-id");
      expect(result.actorId).toBe("user-admin");
      expect(result.action).toBe("ORG_DELETED");
      expect(result.metadata).toMatchObject({ organizationName: "Acme Corp" });
      expect(mockPlatformLogs).toHaveLength(1);
    });

    it("delegates to the provided transaction client when tx is passed", async () => {
      const txCreate = vi.fn().mockResolvedValue({
        id: "tx-log-1",
        organizationId: "org-tx",
        actorId: "user-admin",
        action: "ORG_RESTORED",
        resource: "ORGANIZATION",
      });
      const fakeTx = {
        platformAuditLog: { create: txCreate },
      } as unknown as PrismaService;

      const result = await service.logPlatform(
        "org-tx",
        "user-admin",
        "ORG_RESTORED",
        "ORGANIZATION",
        { organizationName: "Acme Corp" },
        fakeTx,
      );

      expect(txCreate).toHaveBeenCalledTimes(1);
      expect(result.id).toBe("tx-log-1");
      expect(mockPlatformLogs).toHaveLength(0);
    });
  });

  describe("findAllOrg", () => {
    beforeEach(async () => {
      await service.logOrg(
        "org-1",
        "user-1",
        "ROLE_PERMISSIONS_UPDATED",
        "ROLE_PERMISSIONS",
        {
          change: 1,
        },
      );
      await service.logOrg("org-1", "user-1", "MEMBER_ROLE_CHANGED", "MEMBER", {
        role: "RECRUITER",
      });
      await service.logOrg("org-2", "user-2", "OTHER_ACTION", "OTHER", null);
    });

    it("retrieves organization logs scoped to organizationId and enriches with actor data", async () => {
      const result = await service.findAllOrg("org-1");

      expect(result.total).toBe(2);
      expect(result.data).toHaveLength(2);
      expect(result.data[0].actor).toBeDefined();
      expect(result.data[0].actor?.email).toBe("admin@test.com");
      expect(result.data[0].metadata).toEqual(expect.any(Object));
    });

    it("filters logs by action and resource when provided", async () => {
      const result = await service.findAllOrg("org-1", {
        action: "MEMBER_ROLE_CHANGED",
        resource: "MEMBER",
      });

      expect(result.total).toBe(1);
      expect(result.data[0].action).toBe("MEMBER_ROLE_CHANGED");
    });

    it("filters logs by actorId, targetId, search, and date range, with actor snapshot fallback", async () => {
      await service.logOrg(
        "org-1",
        "former-user",
        "WEBHOOK_CREATED",
        "WEBHOOK",
        { provider: "SLACK" },
        undefined,
        {
          targetId: "wh-1",
          targetLabel: "=HYPERLINK(bad)",
          actorNameSnapshot: "Former Admin",
          actorEmailSnapshot: "former@example.com",
          changes: [{ field: "provider", before: null, after: "DISCORD" }],
        },
      );

      const searchMatch = await service.findAllOrg("org-1", {
        search: "former@example.com",
        targetId: "wh-1",
      });

      expect(searchMatch.total).toBe(1);
      expect(searchMatch.data[0].actor?.name).toBe("Former Admin");
      expect(searchMatch.data[0].actor?.email).toBe("former@example.com");
      expect(searchMatch.data[0].changes).toEqual([
        { field: "provider", before: null, after: "DISCORD" },
      ]);

      const futureCutoff = new Date(Date.now() + 86_400_000).toISOString();
      const emptyFuture = await service.findAllOrg("org-1", {
        from: futureCutoff,
      });
      expect(emptyFuture.total).toBe(0);
    });
  });

  describe("exportOrgLogs", () => {
    it("exports filtered CSV with UTF-8 BOM, CRLF line endings, formula-injection neutralization, and clean JSON format", async () => {
      await service.logOrg(
        "org-1",
        null,
        "ORG_UPDATED",
        "ORGANIZATION",
        null,
        undefined,
        {
          targetId: "org-1",
          targetLabel: "=SUM(1,2)",
          actorNameSnapshot: "Nguyễn Anh Tuấn",
          changes: [{ field: "name", before: "Cũ", after: "Mới" }],
        },
      );

      const csv = await service.exportOrgLogs(
        "org-1",
        { action: "ORG_UPDATED" },
        "csv",
      );
      expect(csv.mimeType).toContain("text/csv; charset=utf-8");
      expect(csv.filename).toMatch(/^audit-log-\d{4}-\d{2}-\d{2}\.csv$/);
      expect(csv.content.startsWith("\uFEFF")).toBe(true);
      expect(csv.content).toContain("\r\n");
      expect(csv.content).toContain("Nguyễn Anh Tuấn");
      expect(csv.content).toContain('"\'=SUM(1,2)"');

      const json = await service.exportOrgLogs(
        "org-1",
        { action: "ORG_UPDATED" },
        "json",
      );
      expect(json.mimeType).toContain("application/json; charset=utf-8");
      expect(json.content.startsWith("\uFEFF")).toBe(false);
      const parsed = JSON.parse(json.content) as Array<{
        action: string;
        actorNameSnapshot?: string;
      }>;
      expect(parsed).toHaveLength(1);
      expect(parsed[0].action).toBe("ORG_UPDATED");
      expect(parsed[0].actorNameSnapshot).toBe("Nguyễn Anh Tuấn");
    });
  });

  describe("findAllPlatform", () => {
    it("retrieves platform logs with filtering and pagination", async () => {
      await service.logPlatform(
        "org-1",
        "user-1",
        "ORG_DELETED",
        "ORGANIZATION",
        { name: "Org 1" },
      );
      await service.logPlatform(
        "org-2",
        "user-2",
        "ORG_DELETED",
        "ORGANIZATION",
        { name: "Org 2" },
      );

      const result = await service.findAllPlatform({ organizationId: "org-1" });

      expect(result.total).toBe(1);
      expect(result.data[0].organizationId).toBe("org-1");
      expect(result.data[0].metadata).toEqual({ name: "Org 1" });
    });
  });

  describe("stats, retention policy, and cleanup", () => {
    it("getOrgLogStats returns 24h count, 7d sensitive changes, and configured retentionDays", async () => {
      await service.logOrg(
        "org-1",
        "user-1",
        "ROLE_PERMISSIONS_UPDATED",
        "ROLE_PERMISSIONS",
      );
      await service.logOrg("org-1", "user-1", "JOB_CREATED", "JOB");

      const stats = await service.getOrgLogStats("org-1");

      expect(stats.total24h).toBe(2);
      expect(stats.sensitive7d).toBe(1);
      expect(stats.retentionDays).toBe(90);
    });

    it("updateRetentionPolicy updates org retention and records ORG_AUDIT_RETENTION_UPDATED diff", async () => {
      const updated = await service.updateRetentionPolicy(
        "org-1",
        "user-1",
        180,
      );

      expect(updated).toEqual({ retentionDays: 180 });
      expect(mockOrgs[0].auditLogRetentionDays).toBe(180);
      expect(mockOrgLogs).toHaveLength(1);
      expect(mockOrgLogs[0].action).toBe("ORG_AUDIT_RETENTION_UPDATED");
    });

    it("purgeExpiredOrgLogs deletes logs older than configured retentionDays", async () => {
      const oldDate = new Date(
        Date.now() - 120 * 24 * 60 * 60 * 1000,
      ).toISOString();
      const recentDate = new Date(
        Date.now() - 5 * 24 * 60 * 60 * 1000,
      ).toISOString();

      mockOrgLogs.push(
        {
          id: "old-log",
          organizationId: "org-1",
          actorId: "user-1",
          action: "JOB_CREATED",
          resource: "JOB",
          metadata: null,
          createdAt: oldDate,
        },
        {
          id: "recent-log",
          organizationId: "org-1",
          actorId: "user-1",
          action: "JOB_CREATED",
          resource: "JOB",
          metadata: null,
          createdAt: recentDate,
        },
        {
          id: "unlimited-old-log",
          organizationId: "org-2",
          actorId: "user-1",
          action: "JOB_CREATED",
          resource: "JOB",
          metadata: null,
          createdAt: oldDate,
        },
      );

      const res = await service.purgeExpiredOrgLogs();

      expect(res.deletedCount).toBe(1);
      expect(mockOrgLogs.map((l) => l.id)).toEqual([
        "recent-log",
        "unlimited-old-log",
      ]);
    });
  });

  describe("logOrgChange", () => {
    it("auto-infers resource from registry and computes redacted diffs", async () => {
      const result = await service.logOrgChange({
        organizationId: "org-1",
        actorId: "user-1",
        action: "AI_CONNECTION_UPDATED",
        targetId: "conn-1",
        targetLabel: "Gemini Primary",
        before: {
          defaultModelId: "gemini-4-hydrogen",
          apiKey: "old-secret-1111",
        },
        after: {
          defaultModelId: "gemini-4-carbon",
          apiKey: "new-secret-2222",
        },
      });

      expect(result).not.toBeNull();
      expect(result!.resource).toBe("AI");
      expect(result!.targetId).toBe("conn-1");
      expect(result!.targetLabel).toBe("Gemini Primary");
      expect(result!.changes).toEqual([
        {
          field: "defaultModelId",
          before: "gemini-4-hydrogen",
          after: "gemini-4-carbon",
        },
        {
          field: "apiKey",
          before: "[REDACTED]",
          after: "[REDACTED]",
        },
      ]);
    });
  });

  describe("purgeExpiredOperationalData", () => {
    it("deletes expired sessions, stale security logs, old read/unread notifications, and old PROCESSED outbox rows", async () => {
      const now = Date.now();
      const dayMs = 24 * 60 * 60 * 1000;
      const daysAgo = (d: number) => new Date(now - d * dayMs);

      const userSession = [
        { id: "sess-exp", expiresAt: daysAgo(31), revokedAt: null },
        { id: "sess-rev", expiresAt: daysAgo(-10), revokedAt: daysAgo(31) },
        { id: "sess-active", expiresAt: daysAgo(-5), revokedAt: null },
      ];
      const userSecurityLog = [
        { id: "sec-old", createdAt: daysAgo(181) },
        { id: "sec-recent", createdAt: daysAgo(10) },
      ];
      const notification = [
        { id: "n-read-old", readAt: daysAgo(91), createdAt: daysAgo(95) },
        { id: "n-unread-old", readAt: null, createdAt: daysAgo(181) },
        { id: "n-unread-recent", readAt: null, createdAt: daysAgo(30) },
      ];
      const outboxEvent = [
        { id: "evt-old-proc", status: "PROCESSED", processedAt: daysAgo(31) },
        { id: "evt-recent-proc", status: "PROCESSED", processedAt: daysAgo(5) },
        { id: "evt-pending", status: "PENDING", processedAt: null },
      ];
      const userActionToken = [
        { id: "tok-expired", expiresAt: daysAgo(1), consumedAt: null },
        {
          id: "tok-consumed-old",
          expiresAt: daysAgo(-1),
          consumedAt: daysAgo(8),
        },
        { id: "tok-active", expiresAt: daysAgo(-1), consumedAt: null },
      ];

      const prisma = createMockPrismaService({
        userSession,
        userSecurityLog,
        notification,
        outboxEvent,
        userActionToken,
      }) as unknown as PrismaService;

      const retentionService = new OrganizationsAuditLogService(prisma);
      const summary = await retentionService.purgeExpiredOperationalData();

      expect(summary).toEqual({
        expiredSessions: 2,
        oldSecurityLogs: 1,
        oldNotifications: 2,
        processedOutboxEvents: 1,
        expiredActionTokens: 2,
      });
      expect(userSession.map((s) => s.id)).toEqual(["sess-active"]);
      expect(userSecurityLog.map((s) => s.id)).toEqual(["sec-recent"]);
      expect(notification.map((n) => n.id)).toEqual(["n-unread-recent"]);
      expect(outboxEvent.map((e) => e.id)).toEqual([
        "evt-recent-proc",
        "evt-pending",
      ]);
      expect(userActionToken.map((t) => t.id)).toEqual(["tok-active"]);
    });
  });

  describe("auto-SSE, skipIfEmptyChanges, SYSTEM actor filter, and getAuditActors", () => {
    it("emits AUDIT_LOGS_CHANGED by default, skips when skipSse is true, and skips empty diffs", async () => {
      const emit = vi.fn();
      const orgAuditLogs: Array<Record<string, unknown>> = [];
      const prisma = createMockPrismaService({
        organizationAuditLog: orgAuditLogs,
        user: [
          {
            id: "u-1",
            email: "alice@haihire.local",
            firstName: "Alice",
            lastName: "Admin",
          },
        ],
      }) as unknown as PrismaService;
      const svc = new OrganizationsAuditLogService(prisma, { emit } as never);

      await svc.logOrg("org-1", "u-1", "JOB_CREATED", "JOB", { title: "BE" });
      expect(emit).toHaveBeenCalledTimes(1);
      expect(emit).toHaveBeenCalledWith({
        type: "AUDIT_LOGS_CHANGED",
        organizationId: "org-1",
      });

      await svc.logOrg(
        "org-1",
        null,
        "APPLICATION_AI_SCORED",
        "APPLICATION",
        { overallScore: 88 },
        undefined,
        { skipSse: true },
      );
      expect(emit).toHaveBeenCalledTimes(1);

      const skipped = await svc.logOrgChange({
        organizationId: "org-1",
        actorId: "u-1",
        action: "AI_POLICY_UPDATED",
        before: { isEnabled: true },
        after: { isEnabled: true },
        skipIfEmptyChanges: true,
      });
      expect(skipped).toBeNull();
      expect(orgAuditLogs).toHaveLength(2);

      const systemFiltered = await svc.findAllOrg("org-1", {
        actorId: "SYSTEM",
      });
      expect(systemFiltered.data).toHaveLength(1);
      expect(systemFiltered.data[0].actorId).toBeNull();

      const actors = await svc.getAuditActors("org-1");
      expect(actors.some((a) => a.id === "u-1")).toBe(true);
    });

    it("defers AUDIT_LOGS_CHANGED until registerAfterCommit flushes for transactional writes", async () => {
      const emit = vi.fn();
      const callbacks: Array<() => void> = [];
      const basePrisma = createMockPrismaService({
        organizationAuditLog: [],
      }) as Record<string, unknown>;
      basePrisma.registerAfterCommit = vi.fn((cb: () => void) => {
        callbacks.push(cb);
        return true;
      });
      const prisma = basePrisma as unknown as PrismaService;
      const svc = new OrganizationsAuditLogService(prisma, { emit } as never);

      await svc.logOrg("org-1", null, "JOB_RESTORED", "JOB", {}, prisma);
      expect(emit).not.toHaveBeenCalled();
      expect(callbacks).toHaveLength(1);
      callbacks[0]();
      expect(emit).toHaveBeenCalledWith({
        type: "AUDIT_LOGS_CHANGED",
        organizationId: "org-1",
      });
    });

    it("matches job-linked metadata.jobId when filtering by targetId", async () => {
      const findMany = vi.fn().mockResolvedValue([]);
      const count = vi.fn().mockResolvedValue(0);
      const prisma = {
        organizationAuditLog: { findMany, count },
        organization: { findFirst: vi.fn().mockResolvedValue(null) },
        user: { findMany: vi.fn().mockResolvedValue([]) },
      } as unknown as PrismaService;
      const svc = new OrganizationsAuditLogService(prisma);

      await svc.findAllOrg("org-1", { targetId: "job-77", search: "csv" });
      expect(findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            organizationId: "org-1",
            AND: expect.arrayContaining([
              {
                OR: [
                  { targetId: "job-77" },
                  { metadata: { path: ["jobId"], equals: "job-77" } },
                ],
              },
            ]),
          }),
        }),
      );
    });
  });
});
