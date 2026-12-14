import "reflect-metadata";
import { ROUTE_ARGS_METADATA } from "@nestjs/common/constants";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { CandidatesController } from "./candidates.controller";
import { CandidatesService } from "./candidates.service";
import type { AiGenerationService } from "../ai/ai-generation.service";
import { RolesGuard } from "../auth/roles.guard";
import { Reflector } from "@nestjs/core";
import { BadRequestException, type ExecutionContext } from "@nestjs/common";
import type { Response } from "express";
import {
  AppForbiddenException,
  AppUnauthorizedException,
} from "../common/app-exception";
import { Role } from "@haihire/shared";

describe("CandidatesController", () => {
  let controller: CandidatesController;
  let service: CandidatesService;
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
    findOne: vi.fn(),
    checkDuplicates: vi.fn(),
    previewImport: vi.fn(),
    commitImport: vi.fn(),
    uploadDocument: vi.fn(),
    prepareDocumentDownload: vi.fn(),
    deleteDocument: vi.fn(),
    findNotes: vi.fn(),
    createNote: vi.fn(),
    updateNote: vi.fn(),
    deleteNote: vi.fn(),
  };

  const recruiterReq = {
    user: {
      id: "recruiter-1",
      email: "recruiter@haihire.local",
      role: Role.RECRUITER,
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
    service = mockService as unknown as CandidatesService;
    controller = new CandidatesController(service);
    reflector = new Reflector();
    rolesGuard = new RolesGuard(reflector);
  });

  describe("GET /candidates (candidate:view permission)", () => {
    it("rejects Role.MEMBER with 403 AppForbiddenException", () => {
      const context = {
        getHandler: () => controller.listPaginated,
        getClass: () => CandidatesController,
        switchToHttp: () => ({ getRequest: () => memberReq }),
      } as unknown as ExecutionContext;
      expect(() => rolesGuard.canActivate(context)).toThrow(
        AppForbiddenException,
      );
    });

    it("allows Role.RECRUITER and delegates to service.listPaginated", async () => {
      const context = {
        getHandler: () => controller.listPaginated,
        getClass: () => CandidatesController,
        switchToHttp: () => ({ getRequest: () => recruiterReq }),
      } as unknown as ExecutionContext;
      expect(rolesGuard.canActivate(context)).toBe(true);

      const mockResult = {
        total: 1,
        page: 1,
        limit: 10,
        totalPages: 1,
        data: [
          {
            id: "candidate-1",
            name: "Alice",
            email: "alice@example.com",
            phone: "123",
            latestNote: {
              id: "note-1",
              content: "internal notes",
              authorName: "Recruiter",
              createdAt: new Date().toISOString(),
            },
            notesCount: 1,
            resumeUrl: "https://storage.haihire.local/resume.pdf",
            documents: [{ id: "doc-1" }],
            applications: [],
            applicationsCount: 0,
          },
        ],
      };
      mockService.listPaginated.mockResolvedValue(mockResult);

      const result = await controller.listPaginated(recruiterReq);
      expect(result).toEqual(mockResult);
      expect(mockService.listPaginated).toHaveBeenCalledWith(
        undefined,
        {
          page: undefined,
          limit: undefined,
          search: undefined,
          filter: undefined,
          jobId: undefined,
          sortBy: undefined,
          sortOrder: undefined,
        },
        "org-1",
        expect.objectContaining({
          canViewAllApplications: true,
          canViewApplications: true,
        }),
      );
    });
  });

  const createMockContext = (req: { user?: unknown }): ExecutionContext =>
    ({
      getHandler: () => controller.downloadDocument,
      getClass: () => CandidatesController,
      switchToHttp: () => ({
        getRequest: () => req,
        getResponse: () => mockRes,
      }),
    }) as unknown as ExecutionContext;

  describe("GET /candidates/:id/documents/download (F-001 RBAC guard)", () => {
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
        asciiFallback: "candidate-cv.pdf",
        encodedFileName: "candidate-cv.pdf",
        mimeType: "application/pdf",
        stream: mockStream,
      });

      // Act
      const canActivate = rolesGuard.canActivate(context);
      expect(canActivate).toBe(true);

      await controller.downloadDocument(
        "cand-1",
        "https://storage.haihire.local/candidate-cv.pdf",
        "candidate-cv.pdf",
        mockRes,
        recruiterReq,
      );

      // Assert
      expect(mockService.prepareDocumentDownload).toHaveBeenCalledWith(
        "cand-1",
        "https://storage.haihire.local/candidate-cv.pdf",
        "candidate-cv.pdf",
        "org-1",
        recruiterReq.user,
      );
      expect(mockRes.setHeader).toHaveBeenCalledWith(
        "Content-Disposition",
        "attachment; filename=\"candidate-cv.pdf\"; filename*=UTF-8''candidate-cv.pdf",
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
        asciiFallback: "owner-cand.pdf",
        encodedFileName: "owner-cand.pdf",
        mimeType: "application/pdf",
        stream: mockStream,
      });

      expect(rolesGuard.canActivate(context)).toBe(true);

      await controller.downloadDocument(
        "cand-1",
        "/haihire-resumes/tenants/org-1/resumes/owner-cand.pdf",
        "owner-cand.pdf",
        mockRes,
        ownerReq,
        "inline",
      );

      expect(mockRes.setHeader).toHaveBeenCalledWith(
        "Content-Disposition",
        "inline; filename=\"owner-cand.pdf\"; filename*=UTF-8''owner-cand.pdf",
      );
      expect(mockRes.setHeader).toHaveBeenCalledWith(
        "Content-Type",
        "application/pdf",
      );
      expect(mockStream.pipe).toHaveBeenCalledWith(mockRes);
    });

    it("Case 5: allows omitted url/name defaults on downloadDocument and rejects blank delete selectors", async () => {
      const downloadMeta = Reflect.getMetadata(
        ROUTE_ARGS_METADATA,
        CandidatesController,
        "downloadDocument",
      ) as Record<
        string,
        {
          data?: string;
          pipes?: Array<{ transform: (v: unknown, m: unknown) => unknown }>;
        }
      >;
      const dlUrlPipe = Object.values(downloadMeta).find(
        (m) => m.data === "url",
      )?.pipes?.[0];
      const dlNamePipe = Object.values(downloadMeta).find(
        (m) => m.data === "name",
      )?.pipes?.[0];
      expect(
        dlUrlPipe?.transform(undefined, { type: "query" }),
      ).toBeUndefined();
      expect(
        dlNamePipe?.transform(undefined, { type: "query" }),
      ).toBeUndefined();

      mockService.prepareDocumentDownload.mockResolvedValue({
        asciiFallback: "primary.pdf",
        encodedFileName: "primary.pdf",
        mimeType: "application/pdf",
        stream: mockStream,
      });
      await controller.downloadDocument(
        "cand-1",
        undefined,
        undefined,
        mockRes,
        recruiterReq,
      );
      expect(mockService.prepareDocumentDownload).toHaveBeenCalledWith(
        "cand-1",
        undefined,
        undefined,
        "org-1",
        recruiterReq.user,
      );

      const deleteMeta = Reflect.getMetadata(
        ROUTE_ARGS_METADATA,
        CandidatesController,
        "deleteDocument",
      ) as Record<
        string,
        {
          data?: string;
          pipes?: Array<{ transform: (v: unknown, m: unknown) => unknown }>;
        }
      >;
      const delDocIdPipe = Object.values(deleteMeta).find(
        (m) => m.data === "documentId",
      )?.pipes?.[0];
      const delUrlPipe = Object.values(deleteMeta).find((m) => m.data === "url")
        ?.pipes?.[0];

      expect(
        delDocIdPipe?.transform(undefined, { type: "query" }),
      ).toBeUndefined();
      expect(
        delUrlPipe?.transform(undefined, { type: "query" }),
      ).toBeUndefined();
      expect(() => delDocIdPipe?.transform("   ", { type: "query" })).toThrow(
        BadRequestException,
      );
      expect(() => delUrlPipe?.transform(" ", { type: "query" })).toThrow(
        BadRequestException,
      );
    });
  });

  describe("GET /candidates/:id (candidate:view permission)", () => {
    const createFindOneContext = (req: { user?: unknown }): ExecutionContext =>
      ({
        getHandler: () => controller.findOne,
        getClass: () => CandidatesController,
        switchToHttp: () => ({
          getRequest: () => req,
          getResponse: () => mockRes,
        }),
      }) as unknown as ExecutionContext;

    it("Case 1: rejects Role.MEMBER with 403 AppForbiddenException", () => {
      // Arrange
      const context = createFindOneContext(memberReq);

      // Act & Assert
      expect(() => rolesGuard.canActivate(context)).toThrow(
        AppForbiddenException,
      );
    });

    it("Case 2: allows Role.RECRUITER and delegates to service.findOne", async () => {
      // Arrange
      const context = createFindOneContext(recruiterReq);
      mockService.findOne.mockResolvedValue({
        id: "cand-1",
        name: "Test Candidate",
      });

      // Act
      const canActivate = rolesGuard.canActivate(context);
      expect(canActivate).toBe(true);

      const result = await controller.findOne("cand-1", recruiterReq);

      // Assert
      expect(mockService.findOne).toHaveBeenCalledWith(
        "cand-1",
        "org-1",
        recruiterReq.user,
        expect.objectContaining({
          canViewAllApplications: true,
          canViewApplications: true,
        }),
      );
      expect(result).toEqual({ id: "cand-1", name: "Test Candidate" });
    });
  });

  describe("Candidate Notes Endpoints", () => {
    it("delegates findNotes to candidatesService.findNotes", async () => {
      mockService.findNotes.mockResolvedValue([{ id: "n-1", content: "test" }]);
      const res = await controller.findNotes("cand-1", recruiterReq);
      expect(mockService.findNotes).toHaveBeenCalledWith("cand-1", "org-1");
      expect(res).toEqual([{ id: "n-1", content: "test" }]);
    });

    it("delegates createNote to candidatesService.createNote", async () => {
      mockService.createNote.mockResolvedValue({
        id: "n-2",
        content: "new note",
      });
      const res = await controller.createNote(
        "cand-1",
        { content: "new note" },
        recruiterReq as never,
      );
      expect(mockService.createNote).toHaveBeenCalledWith(
        "cand-1",
        { content: "new note" },
        recruiterReq.user,
      );
      expect(res).toEqual({ id: "n-2", content: "new note" });
    });

    it("delegates updateNote to candidatesService.updateNote", async () => {
      mockService.updateNote.mockResolvedValue({
        id: "n-2",
        content: "updated",
      });
      const res = await controller.updateNote(
        "cand-1",
        "n-2",
        { content: "updated" },
        recruiterReq as never,
      );
      expect(mockService.updateNote).toHaveBeenCalledWith(
        "cand-1",
        "n-2",
        { content: "updated" },
        recruiterReq.user,
      );
      expect(res).toEqual({ id: "n-2", content: "updated" });
    });

    it("delegates deleteNote to candidatesService.deleteNote", async () => {
      mockService.deleteNote.mockResolvedValue({ success: true });
      const res = await controller.deleteNote(
        "cand-1",
        "n-2",
        recruiterReq as never,
      );
      expect(mockService.deleteNote).toHaveBeenCalledWith(
        "cand-1",
        "n-2",
        recruiterReq.user,
      );
      expect(res).toEqual({ success: true });
    });
  });

  describe("GET /candidates/check-duplicate", () => {
    it("rejects Role.MEMBER with 403 AppForbiddenException", () => {
      const context = {
        getHandler: () => controller.checkDuplicates,
        getClass: () => CandidatesController,
        switchToHttp: () => ({ getRequest: () => memberReq }),
      } as unknown as ExecutionContext;
      expect(() => rolesGuard.canActivate(context)).toThrow(
        AppForbiddenException,
      );
    });

    it("allows Role.RECRUITER and delegates query + organizationId to service.checkDuplicates", async () => {
      const context = {
        getHandler: () => controller.checkDuplicates,
        getClass: () => CandidatesController,
        switchToHttp: () => ({ getRequest: () => recruiterReq }),
      } as unknown as ExecutionContext;
      expect(rolesGuard.canActivate(context)).toBe(true);

      const expected = {
        hasBlockingDuplicate: false,
        hasWarningDuplicate: true,
        matches: [
          {
            id: "cand-1",
            name: "Alice",
            email: "alice@example.com",
            phone: "0901234567",
            dateOfBirth: null,
            matchReasons: ["PHONE"],
            severity: "WARNING",
          },
        ],
      };
      mockService.checkDuplicates.mockResolvedValue(expected);

      const query = { phone: "+84 901 234 567" };
      const res = await controller.checkDuplicates(query, recruiterReq);
      expect(mockService.checkDuplicates).toHaveBeenCalledWith(query, "org-1");
      expect(res).toEqual(expected);
    });
  });

  describe("POST /candidates/parse-cv (candidate:create permission)", () => {
    it("rejects Role.MEMBER with 403 AppForbiddenException", () => {
      const context = {
        getHandler: () => controller.parseCv,
        getClass: () => CandidatesController,
        switchToHttp: () => ({ getRequest: () => memberReq }),
      } as unknown as ExecutionContext;
      expect(() => rolesGuard.canActivate(context)).toThrow(
        AppForbiddenException,
      );
    });

    it("allows Role.RECRUITER and delegates file + orgId to AiGenerationService.parseCandidateCv", async () => {
      const mockAiGenerationService = {
        parseCandidateCv: vi.fn().mockResolvedValue({
          fields: {
            firstName: "An",
            lastName: "Nguyen",
            displayName: null,
            email: "an@example.com",
            phone: "0901234567",
            gender: "MALE",
            dateOfBirth: "1997-01-15",
          },
          extractedFieldCount: 6,
          provider: "GEMINI",
          modelId: "gemini-4-hydrogen",
          usedPdfAttachment: true,
        }),
      };
      const controllerWithAi = new CandidatesController(
        service,
        mockAiGenerationService as unknown as AiGenerationService,
      );

      const context = {
        getHandler: () => controllerWithAi.parseCv,
        getClass: () => CandidatesController,
        switchToHttp: () => ({ getRequest: () => recruiterReq }),
      } as unknown as ExecutionContext;
      expect(rolesGuard.canActivate(context)).toBe(true);

      const file = {
        originalname: "cv.pdf",
        mimetype: "application/pdf",
        buffer: Buffer.from("%PDF-1.4\n%%EOF"),
        size: 15,
      } as Express.Multer.File;

      const res = await controllerWithAi.parseCv(file, recruiterReq);
      expect(mockAiGenerationService.parseCandidateCv).toHaveBeenCalledWith(
        "org-1",
        file,
      );
      expect(res.extractedFieldCount).toBe(6);
    });

    it("throws AppForbiddenException when organization context or AI service is absent", () => {
      const file = { originalname: "cv.pdf" } as Express.Multer.File;
      expect(() => controller.parseCv(file, { user: {} })).toThrow(
        AppForbiddenException,
      );
      expect(() => controller.parseCv(file, recruiterReq)).toThrow(
        AppForbiddenException,
      );
    });
  });

  describe("POST /candidates/import/preview & POST /candidates/import/commit", () => {
    it("rejects Role.MEMBER on import endpoints with AppForbiddenException", () => {
      for (const handler of [
        controller.previewImport,
        controller.commitImport,
      ]) {
        const context = {
          getHandler: () => handler,
          getClass: () => CandidatesController,
          switchToHttp: () => ({ getRequest: () => memberReq }),
        } as unknown as ExecutionContext;
        expect(() => rolesGuard.canActivate(context)).toThrow(
          AppForbiddenException,
        );
      }
    });

    it("allows Role.RECRUITER and delegates previewImport and commitImport with orgId", async () => {
      mockService.previewImport.mockResolvedValue({
        summary: {
          total: 1,
          ready: 1,
          duplicateExisting: 0,
          duplicateInFile: 0,
          errors: 0,
          phoneWarnings: 0,
        },
        rows: [],
      });
      mockService.commitImport.mockResolvedValue({
        summary: {
          total: 1,
          created: 1,
          updated: 0,
          skipped: 0,
          failed: 0,
          applicationsCreated: 0,
        },
        rows: [],
      });

      const previewBody = {
        rows: [
          {
            rowNumber: 2,
            firstName: "Minh",
            lastName: "Tran",
            email: "minh@example.com",
          },
        ],
      };
      await controller.previewImport(previewBody, recruiterReq);
      expect(mockService.previewImport).toHaveBeenCalledWith(
        "org-1",
        previewBody,
        recruiterReq.user,
      );

      const commitBody = {
        duplicateStrategy: "SKIP" as const,
        attachExistingToJob: true,
        isFinalBatch: true,
        rows: previewBody.rows,
      };
      await controller.commitImport(commitBody, recruiterReq);
      expect(mockService.commitImport).toHaveBeenCalledWith(
        "org-1",
        commitBody,
        recruiterReq.user,
      );
    });
  });

  describe("Workspace readScope forwarding for assigned-only / no-app roles", () => {
    it("passes assignedInterviewerId for user with application:view_assigned without application:view", async () => {
      const resolver = {
        resolvePermission: vi
          .fn()
          .mockImplementation(
            async (_orgId: string, _role: Role, perm: string) =>
              perm === "candidate:view" ||
              perm === "application:view_assigned" ||
              perm === "interview:view_own",
          ),
      };
      const scopedController = new CandidatesController(
        mockService as unknown as CandidatesService,
        undefined,
        resolver as unknown as never,
      );
      mockService.listPaginated.mockResolvedValueOnce({
        data: [],
        total: 0,
        page: 1,
        limit: 20,
        totalPages: 1,
      });
      mockService.findOne.mockResolvedValueOnce({
        id: "cand-1",
        applications: [],
        applicationsCount: 0,
      });

      const userReq = {
        user: {
          id: "user-member-1",
          role: Role.MEMBER,
          organizationId: "org-1",
        },
      };

      await scopedController.listPaginated(userReq);
      expect(mockService.listPaginated).toHaveBeenCalledWith(
        undefined,
        expect.any(Object),
        "org-1",
        expect.objectContaining({
          canViewAllApplications: false,
          canViewAssignedApplications: true,
          canViewApplications: true,
          assignedInterviewerId: "user-member-1",
          canViewAllInterviews: false,
          canViewInterviews: true,
          interviewerFilterId: "user-member-1",
        }),
      );

      await scopedController.findOne("cand-1", userReq);
      expect(mockService.findOne).toHaveBeenCalledWith(
        "cand-1",
        "org-1",
        userReq.user,
        expect.objectContaining({
          canViewAllApplications: false,
          assignedInterviewerId: "user-member-1",
          interviewerFilterId: "user-member-1",
        }),
      );
    });
  });
});
