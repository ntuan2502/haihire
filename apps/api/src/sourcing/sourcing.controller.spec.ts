import "reflect-metadata";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { GUARDS_METADATA } from "@nestjs/common/constants";
import type { ExecutionContext } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { Role } from "@haihire/shared";
import { SourcingController } from "./sourcing.controller";
import type { SourcingService } from "./sourcing.service";
import { RolesGuard } from "../auth/roles.guard";
import { AppForbiddenException } from "../common/app-exception";

describe("SourcingController RBAC & Guard Authorization", () => {
  let rolesGuard: RolesGuard;
  const mockSourcingService = {
    getStats: vi.fn(),
    getLinks: vi.fn(),
    getLinkDetails: vi.fn(),
    getAttributionLog: vi.fn(),
    createLink: vi.fn(),
    updateLink: vi.fn(),
    deleteLink: vi.fn(),
    recordClick: vi.fn(),
  };

  const createMockContext = (
    user: { id?: string; role?: string; organizationId?: string | null },
    // eslint-disable-next-line @typescript-eslint/no-unsafe-function-type
    handler: Function,
  ): ExecutionContext => {
    return {
      getClass: () => SourcingController,
      getHandler: () => handler,
      switchToHttp: () => ({
        getRequest: () => ({ user }),
      }),
    } as unknown as ExecutionContext;
  };

  beforeEach(() => {
    vi.clearAllMocks();
    rolesGuard = new RolesGuard(new Reflector());
    new SourcingController(mockSourcingService as unknown as SourcingService);
  });

  const endpoints = [
    ["getStats", SourcingController.prototype.getStats],
    ["getLinks", SourcingController.prototype.getLinks],
    ["getLinkDetails", SourcingController.prototype.getLinkDetails],
    ["getAttributionLog", SourcingController.prototype.getAttributionLog],
  ] as const;

  it.each(endpoints)(
    "%s endpoint has RolesGuard configured",
    (_name, handler) => {
      const guards = Reflect.getMetadata(GUARDS_METADATA, handler) ?? [];
      expect(guards).toContain(RolesGuard);
    },
  );

  it.each(endpoints)(
    "%s rejects MEMBER without sourcing:view -> 403 Forbidden",
    (_name, handler) => {
      const context = createMockContext(
        { id: "member-1", role: Role.MEMBER, organizationId: "org-1" },
        handler,
      );
      expect(() => rolesGuard.canActivate(context)).toThrow(
        AppForbiddenException,
      );
    },
  );

  it.each(endpoints)(
    "%s rejects INTERVIEWER without sourcing:view -> 403 Forbidden",
    (_name, handler) => {
      const context = createMockContext(
        { id: "intv-1", role: Role.INTERVIEWER, organizationId: "org-1" },
        handler,
      );
      expect(() => rolesGuard.canActivate(context)).toThrow(
        AppForbiddenException,
      );
    },
  );

  it.each(endpoints)(
    "%s allows RECRUITER with sourcing:view",
    (_name, handler) => {
      const context = createMockContext(
        { id: "recruiter-1", role: Role.RECRUITER, organizationId: "org-1" },
        handler,
      );
      expect(rolesGuard.canActivate(context)).toBe(true);
    },
  );

  it.each(endpoints)(
    "%s allows HIRING_MANAGER with sourcing:view",
    (_name, handler) => {
      const context = createMockContext(
        { id: "hm-1", role: Role.HIRING_MANAGER, organizationId: "org-1" },
        handler,
      );
      expect(rolesGuard.canActivate(context)).toBe(true);
    },
  );

  describe("handler delegation & tenant boundary validation", () => {
    it("delegates stats, links CRUD, attribution log, and public click tracking", async () => {
      const ctrl = new SourcingController(
        mockSourcingService as unknown as SourcingService,
      );
      const req = { user: { id: "usr-1", organizationId: "org-1" } };

      mockSourcingService.getStats.mockResolvedValue({ totalClicks: 10 });
      await expect(
        ctrl.getStats(req, { timeRange: "30d", jobId: "job-1" } as never),
      ).resolves.toEqual({ totalClicks: 10 });
      expect(mockSourcingService.getStats).toHaveBeenCalledWith(
        "org-1",
        "30d",
        "job-1",
      );

      mockSourcingService.getLinks.mockResolvedValue({ data: [], total: 0 });
      await ctrl.getLinks(req, {
        page: "2",
        limit: "25",
        search: "linkedin",
        jobId: "job-1",
        isActive: "true",
      } as never);
      expect(mockSourcingService.getLinks).toHaveBeenCalledWith("org-1", {
        page: 2,
        limit: 25,
        search: "linkedin",
        jobId: "job-1",
        isActive: true,
      });

      mockSourcingService.getLinkDetails.mockResolvedValue({ id: "lnk-1" });
      await ctrl.getLinkDetails(req, "lnk-1", "7d" as never);
      expect(mockSourcingService.getLinkDetails).toHaveBeenCalledWith(
        "org-1",
        "lnk-1",
        "7d",
      );

      mockSourcingService.createLink.mockResolvedValue({ id: "lnk-2" });
      await ctrl.createLink(req, { name: "LinkedIn" } as never);
      expect(mockSourcingService.createLink).toHaveBeenCalledWith(
        "org-1",
        "usr-1",
        { name: "LinkedIn" },
      );

      await expect(
        ctrl.updateLink(req, "lnk-1", { name: "Renamed" } as never),
      ).resolves.toEqual({ success: true });
      expect(mockSourcingService.updateLink).toHaveBeenCalledWith(
        "org-1",
        "lnk-1",
        { name: "Renamed" },
        "usr-1",
      );

      await expect(ctrl.deleteLink(req, "lnk-1")).resolves.toEqual({
        success: true,
      });
      expect(mockSourcingService.deleteLink).toHaveBeenCalledWith(
        "org-1",
        "lnk-1",
        "usr-1",
      );

      await ctrl.getAttributionLog(req, {
        page: "1",
        limit: "10",
        search: "alice",
        jobId: "job-1",
        source: "LINKEDIN",
        timeRange: "30d",
      } as never);
      expect(mockSourcingService.getAttributionLog).toHaveBeenCalledWith(
        "org-1",
        {
          page: 1,
          limit: 10,
          search: "alice",
          jobId: "job-1",
          source: "LINKEDIN",
          timeRange: "30d",
        },
      );

      mockSourcingService.recordClick.mockResolvedValue({ ok: true });
      await ctrl.recordClick(
        { token: "tok-1", referrer: "https://linkedin.com" } as never,
        {
          ip: "203.0.113.5",
          socket: { remoteAddress: "10.0.0.1" },
          headers: { "user-agent": "Mozilla/5.0" },
        } as never,
      );
      expect(mockSourcingService.recordClick).toHaveBeenCalledWith(
        "tok-1",
        "https://linkedin.com",
        "203.0.113.5",
        "Mozilla/5.0",
      );
    });

    it("throws AppForbiddenException on all tenant endpoints when organizationId or userId is missing", async () => {
      const ctrl = new SourcingController(
        mockSourcingService as unknown as SourcingService,
      );
      const missingOrg = { user: { organizationId: null } };

      await expect(ctrl.getStats(missingOrg, {} as never)).rejects.toThrow(
        AppForbiddenException,
      );
      await expect(ctrl.getLinks(missingOrg, {} as never)).rejects.toThrow(
        AppForbiddenException,
      );
      await expect(ctrl.getLinkDetails(missingOrg, "lnk-1")).rejects.toThrow(
        AppForbiddenException,
      );
      await expect(
        ctrl.createLink(
          { user: { id: "u-1", organizationId: null } },
          {} as never,
        ),
      ).rejects.toThrow(AppForbiddenException);
      await expect(
        ctrl.updateLink(missingOrg, "lnk-1", {} as never),
      ).rejects.toThrow(AppForbiddenException);
      await expect(ctrl.deleteLink(missingOrg, "lnk-1")).rejects.toThrow(
        AppForbiddenException,
      );
      await expect(
        ctrl.getAttributionLog(missingOrg, {} as never),
      ).rejects.toThrow(AppForbiddenException);
    });
  });
});
