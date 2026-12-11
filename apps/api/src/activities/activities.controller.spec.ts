import "reflect-metadata";
import { describe, expect, it, vi, beforeEach } from "vitest";
import type { ExecutionContext } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { Role } from "@haihire/shared";
import { ActivitiesController } from "./activities.controller";
import type { ActivitiesService } from "./activities.service";
import { RolesGuard } from "../auth/roles.guard";
import { AppForbiddenException } from "../common/app-exception";
import {
  ANY_PERMISSIONS_KEY,
  PERMISSION_KEY,
} from "../auth/require-permission.decorator";

describe("ActivitiesController RBAC & Guard Authorization", () => {
  let rolesGuard: RolesGuard;
  const mockActivitiesService = {
    findByCandidate: vi.fn(),
    findByApplication: vi.fn(),
    createActivity: vi.fn(),
  };

  const createMockContext = (
    user: {
      id?: string;
      name?: string;
      role?: string;
      organizationId?: string | null;
    },
    // eslint-disable-next-line @typescript-eslint/no-unsafe-function-type
    handler: Function,
  ): ExecutionContext => {
    return {
      getClass: () => ActivitiesController,
      getHandler: () => handler,
      switchToHttp: () => ({
        getRequest: () => ({ user }),
      }),
    } as unknown as ExecutionContext;
  };

  beforeEach(() => {
    vi.clearAllMocks();
    rolesGuard = new RolesGuard(new Reflector());
    new ActivitiesController(
      mockActivitiesService as unknown as ActivitiesService,
    );
  });

  it("POST /activities requires candidate:update permission", () => {
    const requiredPermission = Reflect.getMetadata(
      PERMISSION_KEY,
      ActivitiesController.prototype.create,
    );
    expect(requiredPermission).toBe("candidate:update");
  });

  it("POST /activities rejects MEMBER without candidate:update -> 403 Forbidden", () => {
    const context = createMockContext(
      { id: "member-1", role: Role.MEMBER, organizationId: "org-1" },
      ActivitiesController.prototype.create,
    );
    expect(() => rolesGuard.canActivate(context)).toThrow(
      AppForbiddenException,
    );
  });

  it("POST /activities rejects INTERVIEWER without candidate:update -> 403 Forbidden", () => {
    const context = createMockContext(
      { id: "intv-1", role: Role.INTERVIEWER, organizationId: "org-1" },
      ActivitiesController.prototype.create,
    );
    expect(() => rolesGuard.canActivate(context)).toThrow(
      AppForbiddenException,
    );
  });

  it("POST /activities allows RECRUITER with candidate:update", () => {
    const context = createMockContext(
      { id: "recruiter-1", role: Role.RECRUITER, organizationId: "org-1" },
      ActivitiesController.prototype.create,
    );
    expect(rolesGuard.canActivate(context)).toBe(true);
  });

  it("POST /activities allows ADMIN with candidate:update", () => {
    const context = createMockContext(
      { id: "admin-1", role: Role.ADMIN, organizationId: "org-1" },
      ActivitiesController.prototype.create,
    );
    expect(rolesGuard.canActivate(context)).toBe(true);
  });

  it("BUG-13: GET /activities/application/:applicationId requires application:view or application:view_assigned (allows INTERVIEWER, rejects MEMBER)", async () => {
    const requiredAnyPermissions = Reflect.getMetadata(
      ANY_PERMISSIONS_KEY,
      ActivitiesController.prototype.findByApplication,
    );
    expect(requiredAnyPermissions).toEqual([
      "application:view",
      "application:view_assigned",
    ]);

    const interviewerCtx = createMockContext(
      { id: "intv-1", role: Role.INTERVIEWER, organizationId: "org-1" },
      ActivitiesController.prototype.findByApplication,
    );
    const memberCtx = createMockContext(
      { id: "member-1", role: Role.MEMBER, organizationId: "org-1" },
      ActivitiesController.prototype.findByApplication,
    );
    expect(rolesGuard.canActivate(interviewerCtx)).toBe(true);
    expect(() => rolesGuard.canActivate(memberCtx)).toThrow(
      AppForbiddenException,
    );

    mockActivitiesService.findByApplication.mockResolvedValue({
      data: [],
      total: 0,
      page: 1,
      limit: 20,
      totalPages: 1,
    });
    const controller = new ActivitiesController(
      mockActivitiesService as unknown as ActivitiesService,
    );
    await controller.findByApplication(
      "00000000-0000-4000-8000-000000000010",
      {
        user: { id: "intv-1", role: Role.INTERVIEWER, organizationId: "org-1" },
      },
      { page: 1, limit: 20 },
    );
    expect(mockActivitiesService.findByApplication).toHaveBeenCalledWith(
      "00000000-0000-4000-8000-000000000010",
      undefined,
      { page: 1, limit: 20 },
      "org-1",
      "intv-1",
    );
  });

  it("ActivitiesService.findByApplication blocks unassigned interviewer with 403", async () => {
    const { ActivitiesService } = await import("./activities.service");
    const mockPrisma = {
      application: {
        findFirst: vi.fn().mockResolvedValue({
          id: "app-1",
          organizationId: "org-1",
        }),
      },
      interview: {
        findFirst: vi.fn().mockResolvedValue(null),
      },
      activityLog: { count: vi.fn(), findMany: vi.fn() },
    };
    const svc = new ActivitiesService(mockPrisma as never);

    await expect(
      svc.findByApplication("app-1", undefined, undefined, "org-1", "intv-2"),
    ).rejects.toThrow(AppForbiddenException);
  });

  it("POST /activities validates candidateId ownership when verifyTargets is enabled", async () => {
    const { ActivitiesService } = await import("./activities.service");
    const { AppNotFoundException } = await import("../common/app-exception");
    const mockPrisma = {
      candidate: { findFirst: vi.fn().mockResolvedValue(null) },
      application: { findFirst: vi.fn() },
      activityLog: { create: vi.fn() },
    };
    const svc = new ActivitiesService(mockPrisma as never);

    await expect(
      svc.createActivity(
        {
          organizationId: "org-1",
          candidateId: "cand-other-org",
          type: "NOTE_ADDED",
          title: "Note",
          description: "Cross-tenant attempt",
          actorName: "User",
        },
        { verifyTargets: true },
      ),
    ).rejects.toThrow(AppNotFoundException);
    expect(mockPrisma.activityLog.create).not.toHaveBeenCalled();
  });
});
