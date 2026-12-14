import { beforeEach, describe, expect, it, vi } from "vitest";
import { APP_ERROR_CODES, Role, type Permission } from "@haihire/shared";
import { OrganizationsNavCountsService } from "./organizations-nav-counts.service";
import { AppForbiddenException } from "../../common/app-exception";
import type { PrismaService } from "../../prisma/prisma.service";
import type { PermissionResolverService } from "../../auth/permission-resolver.service";

describe("OrganizationsNavCountsService", () => {
  let service: OrganizationsNavCountsService;
  let mockPrisma: {
    job: { count: ReturnType<typeof vi.fn> };
    candidate: { count: ReturnType<typeof vi.fn> };
    application: { count: ReturnType<typeof vi.fn> };
    interview: { count: ReturnType<typeof vi.fn> };
    trackingLink: { count: ReturnType<typeof vi.fn> };
  };
  let resolvePermission: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    mockPrisma = {
      job: { count: vi.fn().mockResolvedValue(4) },
      candidate: { count: vi.fn().mockResolvedValue(12) },
      application: { count: vi.fn().mockResolvedValue(19) },
      interview: { count: vi.fn().mockResolvedValue(3) },
      trackingLink: { count: vi.fn().mockResolvedValue(7) },
    };
    resolvePermission = vi.fn().mockResolvedValue(false);
    service = new OrganizationsNavCountsService(
      mockPrisma as unknown as PrismaService,
      { resolvePermission } as unknown as PermissionResolverService,
    );
  });

  it("throws FORBIDDEN when user lacks active organizationId", async () => {
    await expect(
      service.getNavCounts({
        id: "user-1",
        role: Role.ADMIN,
        organizationId: null,
      }),
    ).rejects.toMatchObject({
      constructor: AppForbiddenException,
      code: APP_ERROR_CODES.FORBIDDEN,
    });
  });

  it("returns all 5 tenant-scoped counts for organization owner without calling permissionResolver", async () => {
    const counts = await service.getNavCounts({
      id: "user-owner",
      role: Role.ADMIN,
      isOwner: true,
      organizationId: "org-1",
    });

    expect(counts).toEqual({
      jobs: 4,
      candidates: 12,
      applications: 19,
      interviews: 3,
      sourcing: 7,
    });
    expect(resolvePermission).not.toHaveBeenCalled();
    expect(mockPrisma.job.count).toHaveBeenCalledWith({
      where: { organizationId: "org-1", deletedAt: null },
    });
    expect(mockPrisma.candidate.count).toHaveBeenCalledWith({
      where: { organizationId: "org-1", deletedAt: null },
    });
    expect(mockPrisma.application.count).toHaveBeenCalledWith({
      where: {
        organizationId: "org-1",
        deletedAt: null,
        job: { deletedAt: null },
        candidate: { deletedAt: null },
      },
    });
    expect(mockPrisma.interview.count).toHaveBeenCalledWith({
      where: {
        organizationId: "org-1",
        deletedAt: null,
        application: {
          deletedAt: null,
          candidate: { deletedAt: null },
          job: { deletedAt: null },
        },
      },
    });
    expect(mockPrisma.trackingLink.count).toHaveBeenCalledWith({
      where: { organizationId: "org-1", deletedAt: null },
    });
  });

  it("only queries and returns counts for permitted views when non-owner", async () => {
    const allowed = new Set<Permission>(["job:view", "sourcing:view"]);
    resolvePermission.mockImplementation(
      async (_orgId: string, _role: string, permission: Permission) =>
        allowed.has(permission),
    );

    const counts = await service.getNavCounts({
      id: "user-recruiter",
      role: Role.RECRUITER,
      isOwner: false,
      organizationId: "org-2",
    });

    expect(counts).toEqual({
      jobs: 4,
      sourcing: 7,
    });
    expect(counts).not.toHaveProperty("candidates");
    expect(counts).not.toHaveProperty("applications");
    expect(counts).not.toHaveProperty("interviews");
    expect(mockPrisma.job.count).toHaveBeenCalledTimes(1);
    expect(mockPrisma.trackingLink.count).toHaveBeenCalledTimes(1);
    expect(mockPrisma.candidate.count).not.toHaveBeenCalled();
    expect(mockPrisma.application.count).not.toHaveBeenCalled();
    expect(mockPrisma.interview.count).not.toHaveBeenCalled();
  });

  it("uses interviewer-scoped queries when caller holds application:view_assigned and interview:view_own", async () => {
    const allowed = new Set<Permission>([
      "job:view",
      "application:view_assigned",
      "interview:view_own",
    ]);
    resolvePermission.mockImplementation(
      async (_orgId: string, _role: string, permission: Permission) =>
        allowed.has(permission),
    );

    const counts = await service.getNavCounts({
      id: "user-interviewer",
      role: Role.INTERVIEWER,
      isOwner: false,
      organizationId: "org-1",
    });

    expect(counts).toEqual({
      jobs: 4,
      applications: 19,
      interviews: 3,
    });
    expect(mockPrisma.application.count).toHaveBeenCalledWith({
      where: {
        organizationId: "org-1",
        deletedAt: null,
        job: { deletedAt: null },
        candidate: { deletedAt: null },
        interviews: {
          some: {
            interviewerId: "user-interviewer",
            deletedAt: null,
          },
        },
      },
    });
    expect(mockPrisma.interview.count).toHaveBeenCalledWith({
      where: {
        organizationId: "org-1",
        interviewerId: "user-interviewer",
        deletedAt: null,
        application: {
          deletedAt: null,
          candidate: { deletedAt: null },
          job: { deletedAt: null },
        },
      },
    });
  });
});
