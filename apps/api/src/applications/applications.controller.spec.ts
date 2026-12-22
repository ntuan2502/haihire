import { EventEmitter } from "node:events";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { ApplicationsController } from "./applications.controller";
import { ApplicationsService } from "./applications.service";
import { RolesGuard } from "../auth/roles.guard";
import { Reflector } from "@nestjs/core";
import {
  AppForbiddenException,
  AppUnauthorizedException,
} from "../common/app-exception";
import { publicApplySchema, Role } from "@haihire/shared";
import type { ExecutionContext } from "@nestjs/common";
import type { Response } from "express";
import { DtoPipe } from "../common/dto-validation.pipe";
import type { PermissionResolverService } from "../auth/permission-resolver.service";

describe("ApplicationsController", () => {
  let controller: ApplicationsController;
  let service: ApplicationsService;
  let rolesGuard: RolesGuard;
  let reflector: Reflector;

  const mockStream = {
    pipe: vi.fn(),
  };

  const mockRes = {
    setHeader: vi.fn(),
  } as unknown as Response;

  const mockService = {
    listPaginated: vi.fn(),
    getStats: vi.fn(),
    findByJob: vi.fn(),
    findOne: vi.fn(),
    uploadDocument: vi.fn(),
    prepareDocumentDownload: vi.fn(),
  };

  const recruiterReq = {
    user: {
      id: "recruiter-1",
      email: "recruiter@haihire.local",
      role: Role.RECRUITER,
      organizationId: "org-1",
    },
  };

  const interviewerReq = {
    user: {
      id: "intv-1",
      email: "interviewer@haihire.local",
      role: Role.INTERVIEWER,
      organizationId: "org-1",
    },
  };

  const memberReq = {
    user: {
      id: "member-1",
      email: "member@haihire.local",
      role: Role.MEMBER,
      organizationId: "org-1",
    },
  };

  const unauthenticatedReq = {
    user: undefined,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    service = mockService as unknown as ApplicationsService;
    controller = new ApplicationsController(service);
    reflector = new Reflector();
    rolesGuard = new RolesGuard(reflector);
  });

  type RouteHandler = (...args: never[]) => unknown;

  const createMockContext = (
    req: { user?: unknown },
    handler: RouteHandler = controller.downloadDocument as RouteHandler,
  ): ExecutionContext =>
    ({
      getHandler: () => handler,
      getClass: () => ApplicationsController,
      switchToHttp: () => ({
        getRequest: () => req,
        getResponse: () => mockRes,
      }),
    }) as unknown as ExecutionContext;

  describe("GET /applications/:id/documents/download (F-001 RBAC guard)", () => {
    it("Case 1: rejects Role.MEMBER with 403 AppForbiddenException", () => {
      // Arrange
      const context = createMockContext(memberReq);

      // Act & Assert
      expect(() => rolesGuard.canActivate(context)).toThrow(
        AppForbiddenException,
      );
    });

    it("Case 2: allows Role.RECRUITER and streams the document successfully (200 OK)", async () => {
      // Arrange
      const context = createMockContext(recruiterReq);
      mockService.prepareDocumentDownload.mockResolvedValue({
        asciiFallback: "cv-candidate.pdf",
        encodedFileName: "cv-candidate.pdf",
        mimeType: "application/pdf",
        stream: mockStream,
      });

      // Act
      const canActivate = rolesGuard.canActivate(context);
      expect(canActivate).toBe(true);

      await controller.downloadDocument(
        "app-1",
        "https://storage.haihire.local/cv.pdf",
        "cv-candidate.pdf",
        mockRes,
        recruiterReq,
      );

      // Assert
      expect(mockService.prepareDocumentDownload).toHaveBeenCalledWith(
        "app-1",
        "https://storage.haihire.local/cv.pdf",
        "cv-candidate.pdf",
        "org-1",
        recruiterReq.user,
      );
      expect(mockRes.setHeader).toHaveBeenCalledWith(
        "Content-Disposition",
        "attachment; filename=\"cv-candidate.pdf\"; filename*=UTF-8''cv-candidate.pdf",
      );
      expect(mockRes.setHeader).toHaveBeenCalledWith(
        "Content-Type",
        "application/pdf",
      );
      expect(mockStream.pipe).toHaveBeenCalledWith(mockRes);
    });

    it("Case 3: rejects unauthenticated requests with 401 AppUnauthorizedException when no user in context", () => {
      // Arrange
      const context = createMockContext(unauthenticatedReq);

      // Act & Assert
      expect(() => rolesGuard.canActivate(context)).toThrow(
        AppUnauthorizedException,
      );
    });

    it("Case 4: allows dynamic organization owner (isOwner: true) to preview inline documents", async () => {
      const ownerReq = {
        user: {
          id: "owner-1",
          email: "owner@haihire.local",
          role: Role.MEMBER,
          isOwner: true,
          organizationId: "org-1",
        },
      };
      const context = createMockContext(ownerReq);
      mockService.prepareDocumentDownload.mockResolvedValue({
        asciiFallback: "owner-preview.pdf",
        encodedFileName: "owner-preview.pdf",
        mimeType: "application/pdf",
        stream: mockStream,
      });

      expect(rolesGuard.canActivate(context)).toBe(true);

      await controller.downloadDocument(
        "app-1",
        "/haihire-resumes/tenants/org-1/resumes/owner-preview.pdf",
        "owner-preview.pdf",
        mockRes,
        ownerReq,
        "inline",
      );

      expect(mockRes.setHeader).toHaveBeenCalledWith(
        "Content-Disposition",
        "inline; filename=\"owner-preview.pdf\"; filename*=UTF-8''owner-preview.pdf",
      );
      expect(mockRes.setHeader).toHaveBeenCalledWith(
        "Content-Type",
        "application/pdf",
      );
      expect(mockStream.pipe).toHaveBeenCalledWith(mockRes);
    });
  });

  describe("Application Read Endpoints RBAC Guards (F02)", () => {
    const invalidRoleReq = {
      user: {
        id: "guest-1",
        email: "guest@haihire.local",
        role: "INVALID_ROLE",
        organizationId: "org-1",
      },
    };

    it("listPaginated: allows authenticated user with application:view and rejects unauthenticated/unauthorized", () => {
      const allowedContext = createMockContext(
        recruiterReq,
        controller.listPaginated,
      );
      expect(rolesGuard.canActivate(allowedContext)).toBe(true);

      const unauthContext = createMockContext(
        unauthenticatedReq,
        controller.listPaginated,
      );
      expect(() => rolesGuard.canActivate(unauthContext)).toThrow(
        AppUnauthorizedException,
      );

      const forbiddenContext = createMockContext(
        invalidRoleReq,
        controller.listPaginated,
      );
      expect(() => rolesGuard.canActivate(forbiddenContext)).toThrow(
        AppForbiddenException,
      );
    });

    it("findByJob: allows authenticated user with application:view and rejects unauthenticated/unauthorized", () => {
      const allowedContext = createMockContext(
        recruiterReq,
        controller.findByJob,
      );
      expect(rolesGuard.canActivate(allowedContext)).toBe(true);

      const unauthContext = createMockContext(
        unauthenticatedReq,
        controller.findByJob,
      );
      expect(() => rolesGuard.canActivate(unauthContext)).toThrow(
        AppUnauthorizedException,
      );

      const forbiddenContext = createMockContext(
        invalidRoleReq,
        controller.findByJob,
      );
      expect(() => rolesGuard.canActivate(forbiddenContext)).toThrow(
        AppForbiddenException,
      );
    });

    it("findOne: allows authenticated user with application:view and rejects unauthenticated/unauthorized", () => {
      const allowedContext = createMockContext(
        recruiterReq,
        controller.findOne,
      );
      expect(rolesGuard.canActivate(allowedContext)).toBe(true);

      const unauthContext = createMockContext(
        unauthenticatedReq,
        controller.findOne,
      );
      expect(() => rolesGuard.canActivate(unauthContext)).toThrow(
        AppUnauthorizedException,
      );

      const forbiddenContext = createMockContext(
        invalidRoleReq,
        controller.findOne,
      );
      expect(() => rolesGuard.canActivate(forbiddenContext)).toThrow(
        AppForbiddenException,
      );
    });

    it("getStats: delegates tenant stats lookup and requires application:view permission", async () => {
      const allowedContext = createMockContext(
        recruiterReq,
        controller.getStats,
      );
      expect(rolesGuard.canActivate(allowedContext)).toBe(true);

      const unauthContext = createMockContext(
        unauthenticatedReq,
        controller.getStats,
      );
      expect(() => rolesGuard.canActivate(unauthContext)).toThrow(
        AppUnauthorizedException,
      );

      mockService.getStats.mockResolvedValueOnce({
        totalApplications: 150,
        byStage: {
          APPLIED: 50,
          SCREENING: 40,
          INTERVIEW: 30,
          OFFER: 20,
          HIRED: 5,
          REJECTED: 5,
        },
        byJob: {},
      });

      const stats = await controller.getStats(recruiterReq as never, "org-1");
      expect(mockService.getStats).toHaveBeenCalledWith("org-1", "org-1");
      expect(stats.totalApplications).toBe(150);

      mockService.getStats.mockResolvedValueOnce({
        totalApplications: 12,
        byStage: {
          APPLIED: 5,
          SCREENING: 4,
          INTERVIEW: 2,
          OFFER: 0,
          HIRED: 1,
          REJECTED: 0,
        },
        byJob: {},
        timeRange: "30d",
      });

      const periodStats = await controller.getStats(
        recruiterReq as never,
        "org-1",
        "30d",
      );
      expect(mockService.getStats).toHaveBeenLastCalledWith(
        "org-1",
        "org-1",
        null,
        "30d",
      );
      expect(periodStats.timeRange).toBe("30d");
    });
  });

  describe("Application Read Endpoints Candidate PII Masking & Scoped Access", () => {
    it("rejects Role.MEMBER without application:view or application:view_assigned on read routes", () => {
      for (const handler of [
        controller.listPaginated,
        controller.getStats,
        controller.findByJob,
        controller.findOne,
        controller.findNotes,
      ]) {
        const ctx = createMockContext(memberReq, handler as RouteHandler);
        expect(() => rolesGuard.canActivate(ctx)).toThrow(
          AppForbiddenException,
        );
      }
    });

    it("passes fullCandidateAccess = false when PermissionResolver grants application:view without candidate:view, and true for RECRUITER", async () => {
      mockService.listPaginated.mockResolvedValue({ data: [], total: 0 });
      mockService.findByJob.mockResolvedValue([]);
      mockService.findOne.mockResolvedValue({ id: "app-1" });

      const maskedResolver = {
        resolvePermission: vi
          .fn()
          .mockImplementation(
            async (_orgId: string, _role: Role, perm: string) =>
              perm === "application:view" || perm === "interview:view",
          ),
      } as unknown as PermissionResolverService;
      const maskedController = new ApplicationsController(
        service,
        maskedResolver,
      );

      await maskedController.listPaginated(memberReq as never, {
        organizationId: "org-1",
        page: 1,
        limit: 20,
      });
      expect(mockService.listPaginated).toHaveBeenCalledWith(
        "org-1",
        {
          page: 1,
          limit: 20,
          search: undefined,
          jobId: undefined,
          stage: undefined,
          score: undefined,
          sortBy: undefined,
          sortOrder: undefined,
        },
        "org-1",
        false,
      );

      await maskedController.findByJob("job-1", 50, 0, memberReq as never);
      expect(mockService.findByJob).toHaveBeenCalledWith(
        "job-1",
        "org-1",
        { limit: 50, offset: 0 },
        false,
      );

      await maskedController.findOne("app-1", memberReq as never);
      expect(mockService.findOne).toHaveBeenCalledWith("app-1", "org-1", false);

      await controller.listPaginated(recruiterReq as never, {
        organizationId: "org-1",
        score: "80",
        sortBy: "score",
        sortOrder: "desc",
      });
      expect(mockService.listPaginated).toHaveBeenLastCalledWith(
        "org-1",
        expect.objectContaining({
          score: "80",
          sortBy: "score",
          sortOrder: "desc",
        }),
        "org-1",
        true,
      );

      await controller.findByJob(
        "job-1",
        undefined,
        undefined,
        recruiterReq as never,
      );
      expect(mockService.findByJob).toHaveBeenLastCalledWith(
        "job-1",
        "org-1",
        { limit: undefined, offset: undefined },
        true,
      );

      await controller.findOne("app-1", recruiterReq as never);
      expect(mockService.findOne).toHaveBeenLastCalledWith(
        "app-1",
        "org-1",
        true,
      );
    });

    it("allows Role.INTERVIEWER via application:view_assigned with unmasked candidate PII and interviewer scoping", async () => {
      for (const handler of [
        controller.listPaginated,
        controller.getStats,
        controller.findByJob,
        controller.findOne,
        controller.findNotes,
      ]) {
        const ctx = createMockContext(interviewerReq, handler as RouteHandler);
        expect(rolesGuard.canActivate(ctx)).toBe(true);
      }

      mockService.listPaginated.mockResolvedValue({ data: [], total: 0 });
      mockService.findOne.mockResolvedValue({ id: "app-1" });
      mockService.getStats.mockResolvedValue({
        totalApplications: 1,
        byStage: {},
        byJob: {},
      });

      await controller.listPaginated(interviewerReq as never, {
        organizationId: "org-1",
      });
      expect(mockService.listPaginated).toHaveBeenLastCalledWith(
        "org-1",
        expect.any(Object),
        "org-1",
        true,
        { assignedInterviewerId: "intv-1", interviewerFilterId: "intv-1" },
      );

      await controller.findOne("app-1", interviewerReq as never);
      expect(mockService.findOne).toHaveBeenLastCalledWith(
        "app-1",
        "org-1",
        true,
        { assignedInterviewerId: "intv-1", interviewerFilterId: "intv-1" },
      );

      await controller.getStats(interviewerReq as never, "org-1");
      expect(mockService.getStats).toHaveBeenLastCalledWith(
        "org-1",
        "org-1",
        "intv-1",
      );

      mockService.prepareDocumentDownload.mockResolvedValue({
        asciiFallback: "cv.pdf",
        encodedFileName: "cv.pdf",
        mimeType: "application/pdf",
        stream: mockStream,
      });
      await controller.downloadDocument(
        "app-1",
        "tenants/org-1/cv.pdf",
        "cv.pdf",
        mockRes,
        interviewerReq,
      );
      expect(mockService.prepareDocumentDownload).toHaveBeenLastCalledWith(
        "app-1",
        "tenants/org-1/cv.pdf",
        "cv.pdf",
        "org-1",
        interviewerReq.user,
        "intv-1",
      );
    });

    it("passes fullCandidateAccess = true when PermissionResolverService grants candidate:view override for MEMBER or user isOwner", async () => {
      const resolvePermission = vi.fn().mockResolvedValue(true);
      const customController = new ApplicationsController(service, {
        resolvePermission,
      } as unknown as PermissionResolverService);

      mockService.findByJob.mockResolvedValue([]);
      await customController.findByJob(
        "job-1",
        undefined,
        undefined,
        memberReq as never,
      );

      expect(resolvePermission).toHaveBeenCalledWith(
        "org-1",
        Role.MEMBER,
        "candidate:view",
      );
      expect(mockService.findByJob).toHaveBeenCalledWith(
        "job-1",
        "org-1",
        { limit: undefined, offset: undefined },
        true,
      );

      const ownerReq = {
        user: {
          id: "owner-1",
          role: Role.MEMBER,
          isOwner: true,
          organizationId: "org-1",
        },
      };
      await customController.findOne("app-1", ownerReq as never);
      expect(mockService.findOne).toHaveBeenLastCalledWith(
        "app-1",
        "org-1",
        true,
      );
    });
  });

  describe("POST /applications/apply DtoPipe(publicApplySchema)", () => {
    it("accepts public apply payloads containing document.referrer and authenticated apply-to-job payloads using candidateId", async () => {
      const pipe = DtoPipe(publicApplySchema);
      const argMeta = { type: "body" as const };

      const publicResult = (await pipe.transform(
        {
          jobId: "00000000-0000-4000-8000-000000000001",
          firstName: "Public",
          lastName: "Applicant",
          candidateEmail: "public@example.com",
          referrer: "https://www.linkedin.com/jobs/view/123",
          privacyConsent: "true",
          talentPoolConsent: "false",
        },
        argMeta,
      )) as {
        referrer?: string;
        privacyConsent?: boolean;
        talentPoolConsent?: boolean;
      };
      expect(publicResult.referrer).toBe(
        "https://www.linkedin.com/jobs/view/123",
      );
      expect(publicResult.privacyConsent).toBe(true);
      expect(publicResult.talentPoolConsent).toBe(false);

      const internalResult = (await pipe.transform(
        {
          jobId: "00000000-0000-4000-8000-000000000001",
          candidateId: "00000000-0000-4000-8000-000000000002",
          candidateEmail: "cand@example.com",
          resumeUrl: "/haihire-resumes/tenants/org-1/resumes/cv.pdf",
          resumeFileName: "cv.pdf",
        },
        argMeta,
      )) as { candidateId?: string };
      expect(internalResult.candidateId).toBe(
        "00000000-0000-4000-8000-000000000002",
      );
    });

    it("rejects administrative fields when caller is unattached (organizationId: null) or unauthenticated (H-01)", async () => {
      const dto = {
        jobId: "00000000-0000-4000-8000-000000000001",
        candidateId: "00000000-0000-4000-8000-000000000002",
      };

      await expect(
        controller.create(dto, [], {
          user: { id: "usr-unattached", role: "ADMIN", organizationId: null },
        }),
      ).rejects.toThrow("Administrative fields");

      await expect(controller.create(dto, [], {})).rejects.toThrow(
        "Administrative fields",
      );
    });

    it("verifies Turnstile captcha only for public/unattached callers and skips for logged-in org members", async () => {
      const mockCaptcha = { verify: vi.fn().mockResolvedValue(undefined) };
      const mockAppSvc = {
        create: vi.fn().mockResolvedValue({ id: "app-1" }),
      } as unknown as ApplicationsService;
      const guardedController = new ApplicationsController(
        mockAppSvc,
        undefined,
        undefined,
        mockCaptcha as never,
      );
      const baseDto = {
        jobId: "00000000-0000-4000-8000-000000000001",
        candidateEmail: "applicant@example.com",
        captchaToken: "cf-tok-123",
      };

      await guardedController.create(baseDto, [], {
        headers: { "x-forwarded-for": "203.0.113.10, 10.0.0.1" },
      });
      expect(mockCaptcha.verify).toHaveBeenCalledTimes(1);
      expect(mockCaptcha.verify).toHaveBeenCalledWith(
        "cf-tok-123",
        "203.0.113.10",
      );

      mockCaptcha.verify.mockClear();
      await guardedController.create(baseDto, [], {
        user: {
          id: "recruiter-1",
          role: Role.RECRUITER,
          organizationId: "org-1",
        },
      });
      expect(mockCaptcha.verify).not.toHaveBeenCalled();
    });
  });

  describe("GET /applications/:id/documents/download stream safety & Content-Disposition sanitization", () => {
    it("handles stream errors safely without crashing the process and strips quotes/semicolons from filename", async () => {
      const realStream = new EventEmitter() as EventEmitter & {
        pipe: ReturnType<typeof vi.fn>;
        destroy: ReturnType<typeof vi.fn>;
      };
      realStream.pipe = vi.fn();
      realStream.destroy = vi.fn();

      const resEmitter = new EventEmitter() as EventEmitter & {
        setHeader: ReturnType<typeof vi.fn>;
        status: ReturnType<typeof vi.fn>;
        end: ReturnType<typeof vi.fn>;
        destroy: ReturnType<typeof vi.fn>;
        headersSent: boolean;
        writableEnded: boolean;
      };
      resEmitter.setHeader = vi.fn();
      resEmitter.end = vi.fn();
      resEmitter.status = vi.fn().mockReturnValue(resEmitter);
      resEmitter.destroy = vi.fn();
      resEmitter.headersSent = false;
      resEmitter.writableEnded = false;

      mockService.prepareDocumentDownload.mockResolvedValue({
        asciiFallback: 'evil"; filename="hack.exe',
        encodedFileName: "evil.pdf",
        mimeType: "application/pdf",
        stream: realStream,
      });

      await controller.downloadDocument(
        "app-1",
        "tenants/org-1/cv.pdf",
        'evil"; filename="hack.exe',
        resEmitter as unknown as Response,
        recruiterReq,
      );

      expect(resEmitter.setHeader).toHaveBeenCalledWith(
        "Content-Disposition",
        expect.not.stringContaining('filename="hack.exe'),
      );
      expect(() =>
        realStream.emit("error", new Error("MinIO reset")),
      ).not.toThrow();
      expect(resEmitter.status).toHaveBeenCalledWith(502);
    });
  });
});
