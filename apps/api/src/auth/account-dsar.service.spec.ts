import { describe, expect, it, beforeEach, vi } from "vitest";
import bcrypt from "bcryptjs";
import type { Queue } from "bullmq";
import {
  APP_ERROR_CODES,
  AUDIT_ACTIONS,
  AUDIT_RESOURCES,
  USER_SECURITY_ACTIONS,
} from "@haihire/shared";
import { AccountDsarService } from "./account-dsar.service";
import {
  createMockTable,
  createMockPrismaService,
  type MockTable,
} from "../test/helpers/prisma-composer-mock";
import type { PrismaService } from "../prisma/prisma.service";
import type { UserSecurityService } from "./user-security.service";
import type { MinioService } from "../minio/minio.service";
import type { OrphanCleanupJobData } from "../applications/orphan-cleanup.processor";

describe("AccountDsarService", () => {
  const passwordPlain = "StrongPass123!";
  let passwordHash: string;

  let userTable: MockTable<Record<string, unknown>>;
  let orgTable: MockTable<Record<string, unknown>>;
  let memberTable: MockTable<Record<string, unknown>>;
  let sessionTable: MockTable<Record<string, unknown>>;
  let securityLogTable: MockTable<Record<string, unknown>>;
  let notificationPrefTable: MockTable<Record<string, unknown>>;
  let inviteLinkUsageTable: MockTable<Record<string, unknown>>;
  let emailLogTable: MockTable<Record<string, unknown>>;
  let activityLogTable: MockTable<Record<string, unknown>>;
  let orgAuditLogTable: MockTable<Record<string, unknown>>;
  let platformAuditLogTable: MockTable<Record<string, unknown>>;

  let mockPrisma: PrismaService;
  let logEvent: ReturnType<typeof vi.fn>;
  let deleteTenantPrefix: ReturnType<typeof vi.fn>;
  let deleteFile: ReturnType<typeof vi.fn>;
  let queueAdd: ReturnType<typeof vi.fn>;
  let service: AccountDsarService;

  beforeEach(async () => {
    passwordHash = await bcrypt.hash(passwordPlain, 4);
    const now = new Date();
    userTable = createMockTable([
      {
        id: "user-1",
        email: "alice@example.com",
        firstName: "Alice",
        lastName: "Nguyen",
        password: passwordHash,
        avatarSource: "UPLOAD",
        avatarObjectKey: "users/user-1/avatar.png",
        preferredLanguage: "vi",
        preferredTimezone: "Asia/Ho_Chi_Minh",
        emailVerifiedAt: now,
        termsAcceptedAt: now,
        termsVersion: "2026-01",
        privacyAcceptedAt: now,
        privacyVersion: "2026-01",
        createdAt: now,
        updatedAt: now,
      },
    ]);
    orgTable = createMockTable([
      {
        id: "org-member-only",
        name: "Team Org",
        slug: "team-org",
        ownerId: "someone-else",
        deletedAt: null,
        createdAt: now,
      },
    ]);
    memberTable = createMockTable([
      {
        id: "mem-1",
        organizationId: "org-member-only",
        userId: "user-1",
        role: "MEMBER",
        createdAt: now,
        lastAccessedAt: now,
      },
    ]);
    sessionTable = createMockTable([
      {
        id: "sess-1",
        userId: "user-1",
        ipAddress: "127.0.0.1",
        userAgent: "Vitest",
        createdAt: now,
        lastActiveAt: now,
        expiresAt: new Date(now.getTime() + 86400000),
        revokedAt: null,
      },
    ]);
    securityLogTable = createMockTable([
      {
        id: "log-1",
        userId: "user-1",
        action: USER_SECURITY_ACTIONS.AUTH_LOGIN,
        status: "SUCCESS",
        ipAddress: "127.0.0.1",
        userAgent: "Vitest",
        requestId: "req-1",
        metadata: { method: "password" },
        createdAt: now,
      },
    ]);
    notificationPrefTable = createMockTable([
      {
        organizationId: "org-member-only",
        userId: "user-1",
        applicationWebsite: true,
        interviewWebsite: true,
        applicationEmail: false,
        interviewEmail: true,
      },
    ]);
    inviteLinkUsageTable = createMockTable([
      {
        id: "usage-1",
        organizationId: "org-member-only",
        userId: "user-1",
        userEmailSnapshot: "alice@example.com",
      },
    ]);
    emailLogTable = createMockTable([]);
    activityLogTable = createMockTable([]);
    orgAuditLogTable = createMockTable([
      {
        id: "audit-other-org",
        organizationId: "org-member-only",
        actorId: "user-1",
        actorNameSnapshot: "Alice Nguyen",
        actorEmailSnapshot: "alice@example.com",
        action: "JOB_CREATED",
      },
    ]);
    platformAuditLogTable = createMockTable([]);

    mockPrisma = createMockPrismaService({
      user: userTable,
      organization: orgTable,
      organizationMember: memberTable,
      userSession: sessionTable,
      userSecurityLog: securityLogTable,
      notificationPreference: notificationPrefTable,
      inviteLinkUsage: inviteLinkUsageTable,
      emailLog: emailLogTable,
      activityLog: activityLogTable,
      organizationAuditLog: orgAuditLogTable,
      platformAuditLog: platformAuditLogTable,
    }) as unknown as PrismaService;

    logEvent = vi.fn().mockResolvedValue(undefined);
    deleteTenantPrefix = vi.fn().mockResolvedValue(undefined);
    deleteFile = vi.fn().mockResolvedValue(undefined);
    queueAdd = vi.fn().mockResolvedValue({ id: "q-avatar-1" });

    service = new AccountDsarService(
      mockPrisma,
      { logEvent } as unknown as UserSecurityService,
      { deleteTenantPrefix, deleteFile } as unknown as MinioService,
      { add: queueAdd } as unknown as Queue<OrphanCleanupJobData>,
    );
  });

  it("exports structured user data without password hash or avatarObjectKey and logs security event", async () => {
    const exported = await service.exportMyData("user-1");

    expect(exported.schemaVersion).toBe("1.0");
    expect(exported.user.email).toBe("alice@example.com");
    expect("password" in exported.user).toBe(false);
    expect("avatarObjectKey" in exported.user).toBe(false);
    expect(exported.organizations).toHaveLength(1);
    expect(exported.organizations[0]?.organizationId).toBe("org-member-only");
    expect(exported.sessions).toHaveLength(1);
    expect(exported.securityLogs).toHaveLength(1);
    expect(exported.notificationPreferences).toEqual([
      {
        organizationId: "org-member-only",
        applicationWebsite: true,
        interviewWebsite: true,
        applicationEmail: false,
        interviewEmail: true,
      },
    ]);
    expect(logEvent).toHaveBeenCalledWith(
      "user-1",
      USER_SECURITY_ACTIONS.ACCOUNT_DATA_EXPORTED,
      "SUCCESS",
      { schemaVersion: "1.0" },
    );
  });

  it("rejects deleteMyAccount on wrong password without modifying records", async () => {
    await expect(
      service.deleteMyAccount("user-1", {
        password: "WrongPassword!",
        purgeSoftDeletedOrganizations: false,
      }),
    ).rejects.toMatchObject({ code: APP_ERROR_CODES.INVALID_CURRENT_PASSWORD });

    expect(userTable.store).toHaveLength(1);
    expect(logEvent).toHaveBeenCalledWith(
      "user-1",
      USER_SECURITY_ACTIONS.ACCOUNT_DELETED,
      "WARNING",
      { reason: "invalid_password" },
    );
  });

  it("blocks deletion when user owns an active organization", async () => {
    orgTable.store.push({
      id: "org-owned-active",
      name: "My Active Org",
      slug: "my-active-org",
      ownerId: "user-1",
      deletedAt: null,
    });

    await expect(
      service.deleteMyAccount("user-1", {
        password: passwordPlain,
        purgeSoftDeletedOrganizations: true,
      }),
    ).rejects.toMatchObject({
      code: APP_ERROR_CODES.ACCOUNT_DELETE_ACTIVE_ORG_OWNER,
    });
    expect(userTable.store).toHaveLength(1);
  });

  it("requires explicit confirmation for soft-deleted owned organizations and purges them when confirmed", async () => {
    const now = new Date();
    orgTable.store.push({
      id: "org-owned-trashed",
      name: "Trashed Org",
      slug: "trashed-org",
      ownerId: "user-1",
      deletedAt: now,
    });
    emailLogTable.store.push({
      id: "em-1",
      organizationId: "org-owned-trashed",
    });
    activityLogTable.store.push({
      id: "act-1",
      organizationId: "org-owned-trashed",
    });
    orgAuditLogTable.store.push({
      id: "aud-1",
      organizationId: "org-owned-trashed",
    });

    await expect(
      service.deleteMyAccount("user-1", {
        password: passwordPlain,
        purgeSoftDeletedOrganizations: false,
      }),
    ).rejects.toMatchObject({
      code: APP_ERROR_CODES.ACCOUNT_DELETE_TRASH_ORG_CONFIRM_REQUIRED,
    });
    expect(userTable.store).toHaveLength(1);

    const res = await service.deleteMyAccount("user-1", {
      password: passwordPlain,
      purgeSoftDeletedOrganizations: true,
    });
    expect(res).toEqual({ success: true, purgedOrganizationsCount: 1 });
    expect(
      orgTable.store.find((o) => o.id === "org-owned-trashed"),
    ).toBeUndefined();
    expect(emailLogTable.store).toHaveLength(0);
    expect(activityLogTable.store).toHaveLength(0);
    expect(
      orgAuditLogTable.store.find((a) => a.id === "aud-1"),
    ).toBeUndefined();
    expect(platformAuditLogTable.store).toHaveLength(1);
    expect(platformAuditLogTable.store[0]).toMatchObject({
      organizationId: "org-owned-trashed",
      actorId: "SYSTEM",
      action: AUDIT_ACTIONS.ORG_PERMANENTLY_DELETED,
      resource: AUDIT_RESOURCES.ORGANIZATION,
      metadata: { reason: "account-deletion" },
    });
    expect(deleteTenantPrefix).toHaveBeenCalledWith("org-owned-trashed");
    expect(queueAdd).toHaveBeenCalledWith(
      "cleanup",
      expect.objectContaining({
        objectName: "users/user-1/avatar.png",
        reason: "account-deletion-avatar-cleanup",
      }),
      expect.any(Object),
    );
    expect(inviteLinkUsageTable.store[0]?.userEmailSnapshot).toBe(
      "[deleted-user]",
    );
    const preservedAudit = orgAuditLogTable.store.find(
      (a) => a.id === "audit-other-org",
    );
    expect(preservedAudit).toBeDefined();
    expect(preservedAudit?.actorNameSnapshot).toBeNull();
    expect(preservedAudit?.actorEmailSnapshot).toBeNull();
    expect(userTable.store).toHaveLength(0);
  });

  it("queues the replacement avatarObjectKey written before acquiring the FOR UPDATE user lock", async () => {
    const callOrder: string[] = [];
    let locked = false;
    (mockPrisma as unknown as { $queryRaw?: unknown }).$queryRaw = vi
      .fn()
      .mockImplementation(async (...args: unknown[]) => {
        const sqlArg = args[0] as
          readonly string[] | { strings?: readonly string[] } | undefined;
        const sqlText = Array.isArray(sqlArg)
          ? sqlArg.join(" ")
          : ((
              sqlArg as { strings?: readonly string[] } | undefined
            )?.strings?.join(" ") ?? "");
        if (sqlText.includes('"user"') && sqlText.includes("FOR UPDATE")) {
          locked = true;
          callOrder.push("lock:user");
        }
        return [];
      });

    vi.spyOn(mockPrisma.user, "findUnique").mockImplementation((async (
      args:
        | {
            where?: { id?: string };
            select?: { avatarObjectKey?: boolean; password?: boolean };
          }
        | undefined,
    ) => {
      if (args?.select?.avatarObjectKey && !args?.select?.password) {
        callOrder.push(
          locked ? "read:avatar:after-lock" : "read:avatar:before-lock",
        );
        if (locked) {
          return {
            avatarObjectKey: "users/user-1/replacement-avatar.png",
          };
        }
      }
      return userTable.store.find((u) => u.id === args?.where?.id) ?? null;
    }) as never);

    const res = await service.deleteMyAccount("user-1", {
      password: passwordPlain,
      purgeSoftDeletedOrganizations: false,
    });

    expect(res).toEqual({ success: true, purgedOrganizationsCount: 0 });
    expect(callOrder).toEqual(["lock:user", "read:avatar:after-lock"]);
    expect(queueAdd).toHaveBeenCalledWith(
      "cleanup",
      expect.objectContaining({
        objectName: "users/user-1/replacement-avatar.png",
        reason: "account-deletion-avatar-cleanup",
      }),
      expect.any(Object),
    );
  });

  it("skips deleting a soft-deleted org if ownership transferred concurrently before the FOR UPDATE recheck", async () => {
    const now = new Date();
    orgTable.store.push({
      id: "org-transferred",
      name: "Transferred Org",
      slug: "transferred-org",
      ownerId: "user-1",
      deletedAt: now,
    });
    const queryRawMock = vi
      .fn()
      .mockImplementation(async (...args: unknown[]) => {
        const sqlArg = args[0] as
          readonly string[] | { strings?: readonly string[] } | undefined;
        const sqlText = Array.isArray(sqlArg)
          ? sqlArg.join(" ")
          : ((
              sqlArg as { strings?: readonly string[] } | undefined
            )?.strings?.join(" ") ?? "");
        if (
          sqlText.includes('"organization"') &&
          sqlText.includes("FOR UPDATE")
        ) {
          // Simulate transferOwnership committing right before delete acquires org row lock
          const orgRow = orgTable.store.find((o) => o.id === "org-transferred");
          if (orgRow) orgRow.ownerId = "user-2";
        }
        return [];
      });
    (mockPrisma as unknown as { $queryRaw?: unknown }).$queryRaw = queryRawMock;

    const res = await service.deleteMyAccount("user-1", {
      password: passwordPlain,
      purgeSoftDeletedOrganizations: true,
    });

    expect(res).toEqual({ success: true, purgedOrganizationsCount: 0 });
    expect(
      orgTable.store.find((o) => o.id === "org-transferred"),
    ).toBeDefined();
    expect(deleteTenantPrefix).not.toHaveBeenCalled();
  });
});
