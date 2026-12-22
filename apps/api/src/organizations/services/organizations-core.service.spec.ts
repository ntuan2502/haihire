import { describe, expect, it, beforeEach, vi } from "vitest";
import { APP_ERROR_CODES } from "@haihire/shared";
import { OrganizationsCoreService } from "./organizations-core.service";
import {
  createMockTable,
  createMockPrismaService,
  type MockTable,
} from "../../test/helpers/prisma-composer-mock";
import type { PrismaService } from "../../prisma/prisma.service";
import type { MinioService } from "../../minio/minio.service";
import type { OrganizationsAuditLogService } from "./organizations-audit-log.service";
import type { EventsService } from "../../events/events.service";
import { Readable } from "node:stream";

describe("OrganizationsCoreService", () => {
  let service: OrganizationsCoreService;

  let userTable: MockTable<Record<string, unknown>>;
  let organizationTable: MockTable<Record<string, unknown>>;
  let organizationMemberTable: MockTable<Record<string, unknown>>;

  let mockPrisma: PrismaService;

  beforeEach(() => {
    userTable = createMockTable([
      {
        id: "user-owner",
        email: "owner@acme.com",
        name: "Acme Owner",
        role: "ADMIN",
        organizationId: "org-1",
      },
      {
        id: "user-admin",
        email: "admin@acme.com",
        name: "Acme Admin",
        role: "ADMIN",
        organizationId: "org-1",
      },
      {
        id: "user-member",
        email: "member@acme.com",
        name: "Acme Member",
        role: "MEMBER",
        organizationId: "org-1",
      },
      {
        id: "user-no-org",
        email: "lonely@example.com",
        name: "No Org User",
        role: "ADMIN",
        organizationId: null,
      },
    ]);

    organizationTable = createMockTable([
      {
        id: "org-1",
        name: "Acme Corporation",
        slug: "acme",
        ownerId: "user-owner",
        createdAt: new Date().toISOString(),
      },
      {
        id: "org-2",
        name: "Beta Industry",
        slug: "beta",
        ownerId: "user-beta-owner",
        createdAt: new Date().toISOString(),
      },
    ]);

    organizationMemberTable = createMockTable([
      {
        id: "mem-1",
        organizationId: "org-1",
        userId: "user-owner",
        role: "ADMIN",
      },
      {
        id: "mem-admin",
        organizationId: "org-1",
        userId: "user-admin",
        role: "ADMIN",
      },
      {
        id: "mem-2",
        organizationId: "org-1",
        userId: "user-member",
        role: "MEMBER",
      },
      {
        id: "mem-3",
        organizationId: "org-2",
        userId: "user-owner",
        role: "MEMBER",
      },
    ]);

    const mockOrm = {
      public: {
        User: userTable,
        Organization: organizationTable,
        OrganizationMember: organizationMemberTable,
      },
    };

    const _mockDb = {
      orm: mockOrm,
    };

    mockPrisma = createMockPrismaService({
      user: userTable,
      organization: organizationTable,
      organizationMember: organizationMemberTable,
    }) as unknown as PrismaService;

    service = new OrganizationsCoreService(mockPrisma);
  });

  it("rejects a concurrent slug insert without overwriting its owner", async () => {
    vi.spyOn(mockPrisma.organization, "create").mockRejectedValueOnce({
      code: "P2002",
    });
    await expect(
      service.create("user-owner", { name: "New Org", slug: "new-org" }),
    ).rejects.toMatchObject({ code: APP_ERROR_CODES.ORG_SLUG_ALREADY_EXISTS });
    expect(organizationMemberTable.store).toHaveLength(4);
    expect(organizationTable.store[0].ownerId).toBe("user-owner");
  });

  it("aborts deletion if ownership changes after authorization", async () => {
    vi.spyOn(mockPrisma.organization, "updateMany").mockResolvedValueOnce({
      count: 0,
    });
    const deleteOrg = vi.spyOn(mockPrisma.organization, "delete");
    await expect(service.deleteMyOrg("user-owner")).rejects.toMatchObject({
      code: APP_ERROR_CODES.ORG_FORBIDDEN_ACTION,
    });
    expect(deleteOrg).not.toHaveBeenCalled();
    expect(organizationMemberTable.store).toHaveLength(4);
    expect(organizationTable.store.find((o) => o.id === "org-1")?.ownerId).toBe(
      "user-owner",
    );
  });

  describe("Group 1: updateMyOrg", () => {
    it("updates organization name successfully", async () => {
      const updated = await service.updateMyOrg("user-owner", {
        name: "Acme Global Technologies",
      });

      expect(updated).toBeDefined();
      expect(updated?.name).toBe("Acme Global Technologies");
      expect(updated?.slug).toBe("acme");
    });

    it("updates organization slug when new slug is unique", async () => {
      const updated = await service.updateMyOrg("user-owner", {
        slug: "acme-global",
      });

      expect(updated).toBeDefined();
      expect(updated?.slug).toBe("acme-global");
    });

    it("updates both name and slug simultaneously", async () => {
      const updated = await service.updateMyOrg("user-owner", {
        name: "Acme Enterprise",
        slug: "acme-enterprise",
      });

      expect(updated).toBeDefined();
      expect(updated?.name).toBe("Acme Enterprise");
      expect(updated?.slug).toBe("acme-enterprise");
    });

    it("throws AppConflictException when requested slug already exists", async () => {
      await expect(
        service.updateMyOrg("user-owner", {
          slug: "beta",
        }),
      ).rejects.toMatchObject({
        code: APP_ERROR_CODES.ORG_SLUG_ALREADY_EXISTS,
      });
    });

    it("throws AppNotFoundException when user is not associated with an organization", async () => {
      await expect(
        service.updateMyOrg("user-no-org", {
          name: "Phantom Org",
        }),
      ).rejects.toMatchObject({
        code: APP_ERROR_CODES.ORG_USER_NO_ORG,
      });
    });

    it("throws AppNotFoundException when user does not exist", async () => {
      await expect(
        service.updateMyOrg("non-existent-user", {
          name: "Ghost Org",
        }),
      ).rejects.toMatchObject({
        code: APP_ERROR_CODES.ORG_USER_NO_ORG,
      });
    });

    it("throws AppForbiddenException when requester role is MEMBER", async () => {
      await expect(
        service.updateMyOrg("user-member", {
          name: "Unauthorized Update",
        }),
      ).rejects.toMatchObject({
        code: APP_ERROR_CODES.FORBIDDEN_READ_ONLY,
      });
    });

    it("throws AppNotFoundException when organization record cannot be found", async () => {
      userTable.store.push({
        id: "user-orphan-org",
        role: "ADMIN",
        organizationId: "non-existent-org",
      });

      await expect(
        service.updateMyOrg("user-orphan-org", {
          name: "Missing Org",
        }),
      ).rejects.toMatchObject({
        code: APP_ERROR_CODES.ORG_NOT_FOUND,
      });
    });

    it("updates organization localization settings and returns normalized fields", async () => {
      const updated = await service.updateMyOrg("user-owner", {
        defaultLanguage: "en",
        timezone: "Asia/Tokyo",
        dateFormat: "YYYY-MM-DD",
        timeFormat: "12H",
        nameDisplayOrder: "LAST_FIRST",
        defaultCurrency: "JPY",
      });

      expect(updated).toMatchObject({
        id: "org-1",
        defaultLanguage: "en",
        timezone: "Asia/Tokyo",
        dateFormat: "YYYY-MM-DD",
        timeFormat: "12H",
        nameDisplayOrder: "LAST_FIRST",
        defaultCurrency: "JPY",
      });

      const fetched = await service.getMyOrg("user-owner");
      expect(fetched).toMatchObject({
        defaultLanguage: "en",
        timezone: "Asia/Tokyo",
        dateFormat: "YYYY-MM-DD",
        timeFormat: "12H",
        nameDisplayOrder: "LAST_FIRST",
        defaultCurrency: "JPY",
      });
    });
  });

  describe("Group 2: getPublicOrg", () => {
    it("returns public organization details by valid slug", async () => {
      const org = await service.getPublicOrg("acme");
      expect(org).toBeDefined();
      expect(org.id).toBe("org-1");
      expect(org.name).toBe("Acme Corporation");
      expect(org.slug).toBe("acme");
    });

    it("throws AppNotFoundException when slug does not exist", async () => {
      await expect(
        service.getPublicOrg("non-existent-slug"),
      ).rejects.toMatchObject({
        code: APP_ERROR_CODES.ORG_NOT_FOUND,
      });
    });

    it("finds organization case-sensitively or by exact slug match", async () => {
      const org = await service.getPublicOrg("beta");
      expect(org.name).toBe("Beta Industry");
      expect(org.id).toBe("org-2");
    });
  });

  describe("Group 3: deleteMyOrg", () => {
    it("throws AppForbiddenException when requester is not the organization owner", async () => {
      await expect(service.deleteMyOrg("user-admin")).rejects.toMatchObject({
        code: APP_ERROR_CODES.ORG_FORBIDDEN_ACTION,
      });
    });

    it("throws AppForbiddenException when requester has MEMBER role", async () => {
      await expect(service.deleteMyOrg("user-member")).rejects.toMatchObject({
        code: APP_ERROR_CODES.FORBIDDEN_READ_ONLY,
      });
    });

    it("throws AppNotFoundException when user is not associated with an org", async () => {
      await expect(service.deleteMyOrg("user-no-org")).rejects.toMatchObject({
        code: APP_ERROR_CODES.ORG_USER_NO_ORG,
      });
    });

    it("atomically soft-deletes organization and preserves memberships on owner request", async () => {
      const membersBefore = organizationMemberTable.store.filter(
        (m) => m.organizationId === "org-1",
      );
      expect(membersBefore).toHaveLength(3);

      const res = await service.deleteMyOrg("user-owner");
      expect(res.success).toBe(true);
      expect(res.message).toBe("Organization moved to deleted organizations");

      const remainingOrg = organizationTable.store.find(
        (o) => o.id === "org-1",
      );
      expect(remainingOrg?.deletedAt).toBeInstanceOf(Date);
      expect(remainingOrg?.deletedById).toBe("user-owner");

      const remainingMembers = organizationMemberTable.store.filter(
        (m) => m.organizationId === "org-1",
      );
      expect(remainingMembers).toHaveLength(3);
    });

    it("preserves audit/activity logs and MinIO tenant prefix on soft delete", async () => {
      const emailLogDeleteMany = vi.fn().mockResolvedValue({ count: 2 });
      const activityLogDeleteMany = vi.fn().mockResolvedValue({ count: 3 });
      const orgAuditDeleteMany = vi.fn().mockResolvedValue({ count: 4 });
      const deleteTenantPrefix = vi.fn().mockResolvedValue(5);

      const dbWithLogs = createMockPrismaService({
        user: userTable,
        organization: organizationTable,
        organizationMember: organizationMemberTable,
      }) as unknown as PrismaService;
      Object.assign(dbWithLogs as unknown as Record<string, unknown>, {
        emailLog: { deleteMany: emailLogDeleteMany },
        activityLog: { deleteMany: activityLogDeleteMany },
        organizationAuditLog: { deleteMany: orgAuditDeleteMany },
      });

      const logCleanupService = new OrganizationsCoreService(
        dbWithLogs,
        undefined,
        undefined,
        { deleteTenantPrefix, deleteFile: vi.fn() } as unknown as MinioService,
      );

      const res = await logCleanupService.deleteMyOrg("user-owner");
      expect(res.success).toBe(true);
      expect(emailLogDeleteMany).not.toHaveBeenCalled();
      expect(activityLogDeleteMany).not.toHaveBeenCalled();
      expect(orgAuditDeleteMany).not.toHaveBeenCalled();
      expect(deleteTenantPrefix).not.toHaveBeenCalled();
    });
  });

  describe("Group 4: switchOrg", () => {
    it("throws AppForbiddenException when user has no membership in target organization", async () => {
      await expect(
        service.switchOrg("user-member", "org-2"),
      ).rejects.toMatchObject({
        code: APP_ERROR_CODES.ORG_FORBIDDEN_ACTION,
      });
    });

    it("throws AppNotFoundException when target organization does not exist", async () => {
      await expect(
        service.switchOrg("user-owner", "non-existent-org"),
      ).rejects.toMatchObject({
        code: APP_ERROR_CODES.ORG_NOT_FOUND,
      });
    });

    it("throws AppNotFoundException when user does not exist", async () => {
      await expect(
        service.switchOrg("ghost-user", "org-1"),
      ).rejects.toMatchObject({
        code: APP_ERROR_CODES.RESOURCE_NOT_FOUND,
      });
    });

    it("switches user organization context successfully when membership exists and stamps lastAccessedAt", async () => {
      const targetBefore = organizationMemberTable.store.find(
        (m) => m.userId === "user-owner" && m.organizationId === "org-2",
      );
      expect(targetBefore?.lastAccessedAt).toBeUndefined();

      const res = await service.switchOrg("user-owner", "org-2");
      expect(res.success).toBe(true);
      expect(res.organization.id).toBe("org-2");
      expect(res.user.organizationId).toBe("org-2");

      const targetAfter = organizationMemberTable.store.find(
        (m) => m.userId === "user-owner" && m.organizationId === "org-2",
      );
      expect(targetAfter?.lastAccessedAt).toBeInstanceOf(Date);
    });

    it("stamps lastAccessedAt on creator membership when creating an organization", async () => {
      const res = await service.create("user-no-org", {
        name: "Brand New Org",
        slug: "brand-new-org",
      });
      const membership = organizationMemberTable.store.find(
        (m) =>
          m.userId === "user-no-org" &&
          m.organizationId === res.organization.id,
      );
      expect(membership?.lastAccessedAt).toBeInstanceOf(Date);
    });
  });

  describe("transferOwnership (Enhancement P1 / F-016)", () => {
    it("allows organization owner to transfer ownership to another member", async () => {
      const res = await service.transferOwnership("user-owner", "user-admin");
      expect(res.success).toBe(true);
      expect(res.newOwnerId).toBe("user-admin");

      const org = organizationTable.store.find((o) => o.id === "org-1");
      expect(org?.ownerId).toBe("user-admin");
    });

    it("promotes target member to ADMIN in OrganizationMember on ownership transfer", async () => {
      const memberEntryBefore = organizationMemberTable.store.find(
        (m) => m.organizationId === "org-1" && m.userId === "user-member",
      );
      expect(memberEntryBefore?.role).toBe("MEMBER");

      const res = await service.transferOwnership("user-owner", "user-member");
      expect(res.success).toBe(true);
      expect(res.newOwnerId).toBe("user-member");

      const org = organizationTable.store.find((o) => o.id === "org-1");
      expect(org?.ownerId).toBe("user-member");

      const memberEntryAfter = organizationMemberTable.store.find(
        (m) => m.organizationId === "org-1" && m.userId === "user-member",
      );
      expect(memberEntryAfter?.role).toBe("ADMIN");
    });
    it("promotes an existing MEMBER row for user-admin to ADMIN on ownership transfer", async () => {
      const existingAdminRow = organizationMemberTable.store.find(
        (m) => m.organizationId === "org-1" && m.userId === "user-admin",
      );
      if (existingAdminRow) {
        existingAdminRow.role = "MEMBER";
      }

      const res = await service.transferOwnership("user-owner", "user-admin");
      expect(res.success).toBe(true);
      expect(res.newOwnerId).toBe("user-admin");

      const memberEntryAfter = organizationMemberTable.store.find(
        (m) => m.organizationId === "org-1" && m.userId === "user-admin",
      );
      expect(memberEntryAfter).toBeDefined();
      expect(memberEntryAfter?.role).toBe("ADMIN");
    });

    it("promotes membership in the transferred organization while preserving roles in other organizations", async () => {
      organizationMemberTable.store.push({
        id: "mem-4",
        organizationId: "org-2",
        userId: "user-member",
        role: "MEMBER",
      });

      await service.transferOwnership("user-owner", "user-member");

      expect(
        organizationTable.store.find((org) => org.id === "org-1")?.ownerId,
      ).toBe("user-member");
      expect(
        organizationMemberTable.store.find((m) => m.id === "mem-2")?.role,
      ).toBe("ADMIN");
      expect(
        organizationMemberTable.store.find((m) => m.id === "mem-4")?.role,
      ).toBe("MEMBER");
    });

    it("allows only one of two competing transfers by the same owner", async () => {
      const existingAdminRow = organizationMemberTable.store.find(
        (m) => m.organizationId === "org-1" && m.userId === "user-admin",
      );
      if (existingAdminRow) {
        existingAdminRow.role = "MEMBER";
      }

      const transfers = await Promise.allSettled([
        service.transferOwnership("user-owner", "user-member"),
        service.transferOwnership("user-owner", "user-admin"),
      ]);

      expect(
        transfers.filter((result) => result.status === "fulfilled"),
      ).toHaveLength(1);
      expect(transfers).toContainEqual(
        expect.objectContaining({
          status: "rejected",
          reason: expect.objectContaining({
            code: APP_ERROR_CODES.ORG_FORBIDDEN_ACTION,
          }),
        }),
      );
      const ownerId = organizationTable.store.find(
        (org) => org.id === "org-1",
      )?.ownerId;
      const loserId = ownerId === "user-member" ? "user-admin" : "user-member";
      expect(
        organizationMemberTable.store.find(
          (m) => m.organizationId === "org-1" && m.userId === loserId,
        )?.role,
      ).toBe("MEMBER");
    });

    it("throws AppForbiddenException when non-owner attempts to transfer ownership", async () => {
      await expect(
        service.transferOwnership("user-admin", "user-member"),
      ).rejects.toMatchObject({
        code: APP_ERROR_CODES.ORG_FORBIDDEN_ACTION,
      });
    });

    it("throws AppBadRequestException when owner attempts to transfer ownership to self", async () => {
      await expect(
        service.transferOwnership("user-owner", "user-owner"),
      ).rejects.toMatchObject({
        code: APP_ERROR_CODES.ORG_CANNOT_TRANSFER_TO_SELF,
      });
    });

    it("throws AppBadRequestException when target user is not a member of the organization", async () => {
      await expect(
        service.transferOwnership("user-owner", "ghost-member-uuid"),
      ).rejects.toMatchObject({
        code: APP_ERROR_CODES.ORG_TRANSFER_TARGET_NOT_MEMBER,
      });
    });

    it("throws AppNotFoundException when caller has no organization", async () => {
      await expect(
        service.transferOwnership("user-no-org", "user-admin"),
      ).rejects.toMatchObject({
        code: APP_ERROR_CODES.ORG_USER_NO_ORG,
      });
    });

    it("after ownership transfer: old owner calling deleteMyOrg throws 403, new owner calling deleteMyOrg succeeds (200 OK)", async () => {
      // 1. Initial state: user-owner is the owner
      const initialOrg = organizationTable.store.find((o) => o.id === "org-1");
      expect(initialOrg?.ownerId).toBe("user-owner");

      // 2. Transfer ownership to user-admin
      const transferRes = await service.transferOwnership(
        "user-owner",
        "user-admin",
      );
      expect(transferRes.success).toBe(true);
      expect(transferRes.newOwnerId).toBe("user-admin");
      expect(initialOrg?.ownerId).toBe("user-admin");

      // 3. Old owner calls deleteMyOrg -> throws 403 AppForbiddenException
      await expect(service.deleteMyOrg("user-owner")).rejects.toMatchObject({
        code: APP_ERROR_CODES.ORG_FORBIDDEN_ACTION,
      });

      // 4. New owner calls deleteMyOrg -> succeeds 200 OK
      const deleteRes = await service.deleteMyOrg("user-admin");
      expect(deleteRes.success).toBe(true);
      expect(deleteRes.message).toBe(
        "Organization moved to deleted organizations",
      );
    });
  });

  describe("Organization Logo Upload, Remove, and Public Stream", () => {
    const pngBuffer = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00,
    ]);
    const validPngFile = {
      originalname: "acme-logo.png",
      mimetype: "image/png",
      size: pngBuffer.length,
      buffer: pngBuffer,
    } as Express.Multer.File;

    const createLogoMocks = () => {
      const mockMinio = {
        uploadFile: vi.fn().mockResolvedValue({
          url: "http://minio/haihire-resumes/tenants/org-1/logos/new.png",
          fileName: "tenants/org-1/logos/new.png",
          originalName: "acme-logo.png",
          size: pngBuffer.length,
          mimeType: "image/png",
        }),
        deleteFile: vi.fn().mockResolvedValue(undefined),
        extractObjectName: vi.fn((v: string) => v),
        getObjectStream: vi.fn().mockResolvedValue(Readable.from([pngBuffer])),
      };
      const mockAuditLog = {
        logOrg: vi.fn().mockResolvedValue(undefined),
        logPlatform: vi.fn().mockResolvedValue(undefined),
      };
      const mockEvents = { emit: vi.fn() };
      const logoService = new OrganizationsCoreService(
        mockPrisma,
        mockAuditLog as unknown as OrganizationsAuditLogService,
        mockEvents as unknown as EventsService,
        mockMinio as unknown as MinioService,
      );
      return { logoService, mockMinio, mockAuditLog, mockEvents };
    };

    it("uploads a new logo, removes the replaced object, logs audit, and emits ORG_UPDATED", async () => {
      organizationTable.store[0].logoObjectKey =
        "tenants/org-1/logos/previous.png";
      const { logoService, mockMinio, mockAuditLog, mockEvents } =
        createLogoMocks();

      const updated = await logoService.uploadMyOrgLogo(
        "user-owner",
        validPngFile,
        "org-1",
      );

      expect(mockMinio.uploadFile).toHaveBeenCalledWith(
        validPngFile,
        "logos",
        "org-1",
        expect.any(Set),
      );
      expect(mockMinio.deleteFile).toHaveBeenCalledWith(
        "tenants/org-1/logos/previous.png",
      );
      expect(mockAuditLog.logOrg).toHaveBeenCalledWith(
        "org-1",
        "user-owner",
        "ORG_LOGO_UPDATED",
        "ORGANIZATION",
        expect.objectContaining({ mimeType: "image/png" }),
        undefined,
        expect.objectContaining({
          targetId: "org-1",
          changes: [
            expect.objectContaining({
              field: "logoObjectKey",
              after: "tenants/org-1/logos/new.png",
            }),
          ],
        }),
      );
      expect(mockEvents.emit).toHaveBeenCalledWith(
        expect.objectContaining({
          type: "ORG_UPDATED",
          organizationId: "org-1",
        }),
      );
      expect(updated.logoUrl).toMatch(
        /^\/organizations\/public\/org-1\/logo\?v=\d+$/,
      );
      expect("logoObjectKey" in updated).toBe(false);
    });

    it("compensates MinIO upload if DB transaction fails while saving logo metadata", async () => {
      const { logoService, mockMinio } = createLogoMocks();
      vi.spyOn(mockPrisma.organization, "update").mockRejectedValueOnce(
        new Error("DB write failure"),
      );

      await expect(
        logoService.uploadMyOrgLogo("user-owner", validPngFile, "org-1"),
      ).rejects.toThrow("DB write failure");

      expect(mockMinio.deleteFile).toHaveBeenCalledWith(
        "tenants/org-1/logos/new.png",
      );
    });

    it("denies uploadMyOrgLogo and deleteMyOrgLogo when caller lacks org:update", async () => {
      const { logoService, mockMinio } = createLogoMocks();

      await expect(
        logoService.uploadMyOrgLogo("user-member", validPngFile, "org-1"),
      ).rejects.toMatchObject({
        code: APP_ERROR_CODES.FORBIDDEN_READ_ONLY,
      });

      await expect(
        logoService.deleteMyOrgLogo("user-member", "org-1"),
      ).rejects.toMatchObject({
        code: APP_ERROR_CODES.FORBIDDEN_READ_ONLY,
      });

      expect(mockMinio.uploadFile).not.toHaveBeenCalled();
    });

    it("clears logo metadata, deletes object, and logs ORG_LOGO_REMOVED on deleteMyOrgLogo", async () => {
      organizationTable.store[0].logoObjectKey =
        "tenants/org-1/logos/current.png";
      organizationTable.store[0].logoMimeType = "image/png";
      const { logoService, mockMinio, mockAuditLog, mockEvents } =
        createLogoMocks();

      const updated = await logoService.deleteMyOrgLogo("user-owner", "org-1");

      expect(updated.logoUrl).toBeNull();
      expect(mockMinio.deleteFile).toHaveBeenCalledWith(
        "tenants/org-1/logos/current.png",
      );
      expect(mockAuditLog.logOrg).toHaveBeenCalledWith(
        "org-1",
        "user-owner",
        "ORG_LOGO_REMOVED",
        "ORGANIZATION",
        null,
        undefined,
        expect.objectContaining({
          targetId: "org-1",
          changes: [
            expect.objectContaining({
              field: "logoObjectKey",
              before: "tenants/org-1/logos/current.png",
              after: null,
            }),
          ],
        }),
      );
      expect(mockEvents.emit).toHaveBeenCalledWith(
        expect.objectContaining({ type: "ORG_UPDATED" }),
      );
    });

    it("streams tenant logo via preparePublicOrgLogo and throws 404 when missing", async () => {
      const { logoService, mockMinio } = createLogoMocks();

      await expect(
        logoService.preparePublicOrgLogo("org-1"),
      ).rejects.toMatchObject({ code: APP_ERROR_CODES.DOCUMENT_NOT_FOUND });

      organizationTable.store[0].logoObjectKey =
        "tenants/org-1/logos/brand.png";
      organizationTable.store[0].logoMimeType = "image/png";

      const result = await logoService.preparePublicOrgLogo("org-1");
      expect(result.mimeType).toBe("image/png");
      expect(mockMinio.getObjectStream).toHaveBeenCalledWith(
        "tenants/org-1/logos/brand.png",
        "org-1",
      );
    });
  });

  describe("getMyOrgs deterministic ordering", () => {
    it("preserves stable organization order after updating owned and member organizations", async () => {
      organizationTable.store[0].createdAt = "2026-01-01T00:00:00.000Z";
      organizationTable.store[1].createdAt = "2026-01-03T00:00:00.000Z";
      organizationTable.store.push(
        {
          id: "org-3",
          name: "Gamma Holdings",
          slug: "gamma",
          ownerId: "user-owner",
          createdAt: "2026-01-02T00:00:00.000Z",
        },
        {
          id: "org-4",
          name: "Delta Partners",
          slug: "delta",
          ownerId: "user-delta-owner",
          createdAt: "2026-01-04T00:00:00.000Z",
        },
      );
      organizationMemberTable.store.push({
        id: "mem-4",
        organizationId: "org-4",
        userId: "user-owner",
        role: "MEMBER",
      });

      const findManySpy = vi.spyOn(mockPrisma.organization, "findMany");

      const beforeUpdate = await service.getMyOrgs("user-owner");
      expect(beforeUpdate.map((o) => o.id)).toEqual([
        "org-1",
        "org-3",
        "org-2",
        "org-4",
      ]);

      await service.updateMyOrg(
        "user-owner",
        { name: "Acme Corporation Renamed" },
        "org-1",
      );

      // Simulate PostgreSQL MVCC tuple relocation to end of heap after UPDATE
      const [movedOwned] = organizationTable.store.splice(0, 1);
      organizationTable.store.push(movedOwned);

      const afterUpdate = await service.getMyOrgs("user-owner");
      expect(afterUpdate.map((o) => o.id)).toEqual([
        "org-1",
        "org-3",
        "org-2",
        "org-4",
      ]);
      expect(afterUpdate[0]?.name).toBe("Acme Corporation Renamed");
      expect(findManySpy).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { ownerId: "user-owner", deletedAt: null },
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        }),
      );
      expect(findManySpy).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: { in: ["org-2", "org-4"] }, deletedAt: null },
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        }),
      );
    });
  });

  describe("Group 5: 30-Day Slug Reservation, Deleted Orgs & RestoreOrg", () => {
    const daysAgo = (days: number) =>
      new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    it("reserves deleted org slug for 30 days and releases it after 30 days", async () => {
      await organizationTable.create({
        id: "org-del-recent",
        name: "Recent Deleted",
        slug: "reserved-slug",
        ownerId: "user-owner",
        deletedAt: daysAgo(10),
        deletedById: "user-owner",
      });
      await organizationTable.create({
        id: "org-del-expired",
        name: "Expired Deleted",
        slug: "reusable-slug",
        ownerId: "user-owner",
        deletedAt: daysAgo(31),
        deletedById: "user-owner",
      });

      await expect(
        service.create("user-admin", {
          name: "Clone Org",
          slug: "reserved-slug",
        }),
      ).rejects.toMatchObject({
        code: APP_ERROR_CODES.ORG_SLUG_ALREADY_EXISTS,
      });

      const created = await service.create("user-admin", {
        name: "Fresh Org",
        slug: "reusable-slug",
      });
      expect(created.organization.slug).toBe("reusable-slug");
    });

    it("lists deleted orgs within 30 days and throws ORG_DELETED on switchOrg", async () => {
      await organizationTable.create({
        id: "org-del-29",
        name: "Recoverable Org",
        slug: "rec-org",
        ownerId: "user-owner",
        deletedAt: daysAgo(29),
        deletedById: "user-owner",
      });
      await organizationTable.create({
        id: "org-del-31",
        name: "Expired Org",
        slug: "exp-org",
        ownerId: "user-owner",
        deletedAt: daysAgo(31),
        deletedById: "user-owner",
      });

      const list = await service.getDeletedOrgs("user-owner");
      expect(list.map((o) => o.id)).toEqual(["org-del-29"]);
      expect(list[0]?.daysRemaining).toBe(1);
      expect(list[0]?.slugAvailable).toBe(true);

      await expect(
        service.switchOrg("user-owner", "org-del-29"),
      ).rejects.toMatchObject({ code: APP_ERROR_CODES.ORG_DELETED });
    });

    it("restores deleted org within 30 days, blocks after 30 days, and supports newSlug on conflict", async () => {
      await organizationTable.create({
        id: "org-rec-1",
        name: "Taken Slug Org",
        slug: "acme", // Taken by active org-1
        ownerId: "user-owner",
        deletedAt: daysAgo(5),
        deletedById: "user-owner",
      });
      await organizationTable.create({
        id: "org-exp-1",
        name: "Too Late Org",
        slug: "too-late",
        ownerId: "user-owner",
        deletedAt: daysAgo(31),
        deletedById: "user-owner",
      });

      await expect(
        service.restoreOrg("user-owner", "org-exp-1"),
      ).rejects.toMatchObject({
        code: APP_ERROR_CODES.RECOVERY_WINDOW_EXPIRED,
      });

      await expect(
        service.restoreOrg("user-owner", "org-rec-1"),
      ).rejects.toMatchObject({ code: APP_ERROR_CODES.RESTORE_CONFLICT_SLUG });

      const restored = await service.restoreOrg(
        "user-owner",
        "org-rec-1",
        "acme-restored",
      );
      expect(restored.success).toBe(true);
      expect(restored.organization.slug).toBe("acme-restored");

      const updatedRow = organizationTable.store.find(
        (o) => o.id === "org-rec-1",
      );
      expect(updatedRow?.deletedAt).toBeNull();
      expect(updatedRow?.deletedById).toBeNull();
    });

    it("rejects restoring a stale org deletion snapshot when deletedAt changed concurrently", async () => {
      const initialDeletedAt = daysAgo(5);
      await organizationTable.create({
        id: "org-race-1",
        name: "Race Org",
        slug: "race-org",
        ownerId: "user-owner",
        deletedAt: initialDeletedAt,
        deletedById: "user-owner",
      });

      const newerDeletedAt = new Date();
      const originalFindFirst = organizationTable.findFirst;
      organizationTable.findFirst = vi
        .fn()
        .mockImplementationOnce(async (args) => {
          const snapshot = await originalFindFirst(args);
          // Concurrent commit advances deletedAt before restore transaction runs
          const row = organizationTable.store.find(
            (o) => o.id === "org-race-1",
          );
          if (row) {
            row.deletedAt = newerDeletedAt;
          }
          return snapshot;
        });

      await expect(
        service.restoreOrg("user-owner", "org-race-1"),
      ).rejects.toMatchObject({ code: APP_ERROR_CODES.ORG_NOT_FOUND });

      const orgAfter = organizationTable.store.find(
        (o) => o.id === "org-race-1",
      );
      expect((orgAfter?.deletedAt as Date | undefined)?.getTime()).toBe(
        newerDeletedAt.getTime(),
      );
      organizationTable.findFirst = originalFindFirst;
    });

    it("rolls back org restoration when transactional platform audit log fails, allowing clean retry", async () => {
      const deletedAt = daysAgo(4);
      await organizationTable.create({
        id: "org-audit-atomic",
        name: "Atomic Org",
        slug: "atomic-org",
        ownerId: "user-owner",
        deletedAt,
        deletedById: "user-owner",
      });

      const mockAuditLog = {
        logOrg: vi.fn().mockResolvedValue(undefined),
        logPlatform: vi
          .fn()
          .mockRejectedValueOnce(new Error("audit insert failed"))
          .mockResolvedValueOnce(undefined),
      };
      const mockEvents = { emit: vi.fn() };
      const restoreService = new OrganizationsCoreService(
        mockPrisma,
        mockAuditLog as unknown as OrganizationsAuditLogService,
        mockEvents as unknown as EventsService,
      );

      await expect(
        restoreService.restoreOrg("user-owner", "org-audit-atomic"),
      ).rejects.toThrow("audit insert failed");

      // Rollback must preserve deletedAt and suppress ORG_UPDATED event
      const rolledBack = organizationTable.store.find(
        (o) => o.id === "org-audit-atomic",
      );
      expect((rolledBack?.deletedAt as Date | undefined)?.getTime()).toBe(
        deletedAt.getTime(),
      );
      expect(mockEvents.emit).not.toHaveBeenCalled();

      // Retry succeeds atomically with tx client passed to logPlatform
      const retryResult = await restoreService.restoreOrg(
        "user-owner",
        "org-audit-atomic",
      );
      expect(retryResult.success).toBe(true);
      expect(
        organizationTable.store.find((o) => o.id === "org-audit-atomic")
          ?.deletedAt,
      ).toBeNull();
      expect(mockAuditLog.logPlatform).toHaveBeenLastCalledWith(
        "org-audit-atomic",
        "user-owner",
        "ORG_RESTORED",
        "ORGANIZATION",
        { organizationName: "Atomic Org", slug: "atomic-org" },
        expect.anything(),
      );
      expect(mockEvents.emit).toHaveBeenCalledTimes(1);
    });

    it("maps concurrent P2002 slug conflicts inside updateMyOrg to ORG_SLUG_ALREADY_EXISTS (H-06)", async () => {
      vi.spyOn(mockPrisma.organization, "updateMany").mockRejectedValueOnce(
        Object.assign(
          new Error("Unique violation on uq_organization_slug_active"),
          {
            code: "P2002",
          },
        ),
      );

      await expect(
        service.updateMyOrg("user-owner", { slug: "raced-slug" }, "org-1"),
      ).rejects.toMatchObject({
        code: APP_ERROR_CODES.ORG_SLUG_ALREADY_EXISTS,
      });
    });

    it("executes deleteMyOrg platform audit log inside atomic transaction with tx client (M-07)", async () => {
      let deletedInTx = false;
      const mockAuditLog = {
        logOrg: vi.fn().mockResolvedValue(undefined),
        logPlatform: vi.fn(
          async (
            orgId: string,
            _actorId: string | null,
            _action: string,
            _resource: string,
            _metadata: unknown,
            txClient?: typeof mockPrisma,
          ) => {
            const orgInTx = await (
              txClient ?? mockPrisma
            ).organization.findFirst({
              where: { id: orgId },
            });
            deletedInTx = orgInTx?.deletedAt != null;
            throw new Error("audit down");
          },
        ),
      };
      const mockEvents = { emit: vi.fn() };
      const coreSvc = new OrganizationsCoreService(
        mockPrisma,
        mockAuditLog as unknown as OrganizationsAuditLogService,
        mockEvents as unknown as EventsService,
      );

      await expect(coreSvc.deleteMyOrg("user-owner", "org-1")).rejects.toThrow(
        "audit down",
      );
      expect(deletedInTx).toBe(true);
      const orgAfterRollback = await mockPrisma.organization.findFirst({
        where: { id: "org-1" },
      });
      expect(orgAfterRollback?.deletedAt ?? null).toBeNull();
      expect(mockAuditLog.logPlatform).toHaveBeenCalledWith(
        "org-1",
        "user-owner",
        "ORG_DELETED",
        "ORGANIZATION",
        { organizationName: "Acme Corporation" },
        expect.anything(),
      );
      expect(mockEvents.emit).not.toHaveBeenCalled();
    });

    it("enforces MAX_OWNED_ORGS_PER_USER via AbuseGuardService on restoreOrg and transferOwnership", async () => {
      const deletedAt = new Date();
      organizationTable.store.push({
        id: "org-cap-restore",
        name: "Restore Cap Org",
        slug: "restore-cap-org",
        ownerId: "user-owner",
        deletedAt,
        deletedById: "user-owner",
        createdAt: deletedAt.toISOString(),
      });
      const mockAbuseGuard = {
        assertCanCreateOrganization: vi
          .fn()
          .mockRejectedValueOnce(new Error("MAX_OWNED_ORGS_REACHED"))
          .mockRejectedValueOnce(new Error("MAX_OWNED_ORGS_REACHED")),
      };
      const guardedService = new OrganizationsCoreService(
        mockPrisma,
        undefined,
        undefined,
        undefined,
        mockAbuseGuard as never,
      );

      await expect(
        guardedService.restoreOrg("user-owner", "org-cap-restore"),
      ).rejects.toThrow("MAX_OWNED_ORGS_REACHED");
      expect(mockAbuseGuard.assertCanCreateOrganization).toHaveBeenCalledWith(
        "user-owner",
        expect.anything(),
        { skipEmailVerificationCheck: true },
      );

      await expect(
        guardedService.transferOwnership("user-owner", "user-admin"),
      ).rejects.toThrow("MAX_OWNED_ORGS_REACHED");
      expect(mockAbuseGuard.assertCanCreateOrganization).toHaveBeenCalledWith(
        "user-admin",
        expect.anything(),
        { skipEmailVerificationCheck: true },
      );
    });
  });

  describe("rejectedApplicationRetentionDays", () => {
    it("allows OWNER and ADMIN to update retention days and records audit diff", async () => {
      organizationTable.store[0].rejectedApplicationRetentionDays = 30;
      const logOrg = vi.fn().mockResolvedValue(undefined);
      const auditedService = new OrganizationsCoreService(mockPrisma, {
        logOrg,
      } as unknown as OrganizationsAuditLogService);

      const ownerUpdated = await auditedService.updateMyOrg("user-owner", {
        rejectedApplicationRetentionDays: 60,
      });
      expect(ownerUpdated?.rejectedApplicationRetentionDays).toBe(60);
      expect(logOrg).toHaveBeenCalledWith(
        "org-1",
        "user-owner",
        "ORG_UPDATED",
        "ORGANIZATION",
        { rejectedApplicationRetentionDays: 60 },
        expect.anything(),
        expect.objectContaining({
          targetId: "org-1",
          skipSse: true,
          changes: [
            expect.objectContaining({
              field: "rejectedApplicationRetentionDays",
              before: 30,
              after: 60,
            }),
          ],
        }),
      );

      const adminUpdated = await auditedService.updateMyOrg("user-admin", {
        rejectedApplicationRetentionDays: 90,
      });
      expect(adminUpdated?.rejectedApplicationRetentionDays).toBe(90);

      // Audit failure rolls back retention policy update atomically
      logOrg.mockRejectedValueOnce(new Error("Audit insert failed"));
      await expect(
        auditedService.updateMyOrg("user-owner", {
          rejectedApplicationRetentionDays: 120,
        }),
      ).rejects.toThrow("Audit insert failed");
      expect(
        organizationTable.store.find((o) => o.id === "org-1")
          ?.rejectedApplicationRetentionDays,
      ).toBe(90);
    });

    it("rejects non-OWNER/non-ADMIN roles trying to update retention days", async () => {
      organizationMemberTable.store.push({
        id: "mem-recruiter",
        organizationId: "org-1",
        userId: "user-recruiter",
        role: "RECRUITER",
      });
      userTable.store.push({
        id: "user-recruiter",
        email: "recruiter@acme.com",
        name: "Acme Recruiter",
        role: "RECRUITER",
        organizationId: "org-1",
      });
      const rolePermissionTable = createMockTable([
        {
          id: "perm-1",
          organizationId: "org-1",
          role: "RECRUITER",
          permission: "org:update",
          granted: true,
        },
      ]);
      const dbWithPerm = createMockPrismaService({
        user: userTable,
        organization: organizationTable,
        organizationMember: organizationMemberTable,
        organizationRolePermission: rolePermissionTable,
      }) as unknown as PrismaService;
      const permService = new OrganizationsCoreService(dbWithPerm);

      await expect(
        permService.updateMyOrg("user-recruiter", {
          rejectedApplicationRetentionDays: 45,
        }),
      ).rejects.toMatchObject({
        code: APP_ERROR_CODES.ORG_FORBIDDEN_ACTION,
      });
    });
  });
});
