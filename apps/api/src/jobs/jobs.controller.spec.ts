import { describe, expect, it, vi } from "vitest";
import { Role } from "@haihire/shared";
import { AppForbiddenException } from "../common/app-exception";
import { JobsController } from "./jobs.controller";
import { JobsService } from "./jobs.service";
import type { PermissionResolverService } from "../auth/permission-resolver.service";
import type { PrismaService } from "../prisma/prisma.service";
import {
  createMockPrismaService,
  createMockTable,
} from "../test/helpers/prisma-composer-mock";

describe("JobsController public directory and detail privacy", () => {
  const makeService = () =>
    new JobsService(
      createMockPrismaService({
        job: createMockTable([
          {
            id: "job-a",
            organizationId: "org-a",
            title: "Public A",
            status: "PUBLISHED",
            deletedAt: null,
          },
          {
            id: "job-b",
            organizationId: "org-b",
            title: "Public B",
            status: "PUBLISHED",
            deletedAt: null,
          },
          {
            id: "draft-b",
            organizationId: "org-b",
            title: "Private",
            status: "DRAFT",
            deletedAt: null,
          },
        ]),
        organization: createMockTable([
          { id: "org-a", name: "A", slug: "a" },
          { id: "org-b", name: "B", slug: "b" },
        ]),
        application: createMockTable([
          {
            id: "app-1",
            organizationId: "org-a",
            jobId: "job-a",
            candidateId: "candidate-1",
            stage: "APPLIED",
            resumeUrl: "private-cv",
          },
        ]),
        candidate: createMockTable([
          {
            id: "candidate-1",
            organizationId: "org-a",
            firstName: "Alice",
            lastName: "",
            email: "alice@example.com",
            resumeUrl: "private-cv",
          },
        ]),
        interview: createMockTable([
          {
            id: "interview-1",
            applicationId: "app-1",
            scorecard: '{"rating":4}',
            notes: "Private feedback",
          },
        ]),
        trackingLink: createMockTable([
          {
            id: "link-1",
            organizationId: "org-a",
            jobId: "job-a",
            deletedAt: null,
          },
        ]),
      }) as unknown as PrismaService,
    );

  it("public directory lists published jobs across organizations", async () => {
    const result = await new JobsController(makeService()).findPublic({
      limit: 1000,
    });
    expect(result.data.map((job) => job.id).sort()).toEqual(["job-a", "job-b"]);
    expect(result.data.every((job) => job.applicationsCount === 0)).toBe(true);
  });

  it("MEMBER without application:view cannot see job applicants array", async () => {
    const result = await new JobsController(makeService()).findOne("job-a", {
      user: { organizationId: "org-a", role: Role.MEMBER },
    });
    expect(result.applications).toEqual([]);
  });

  it("caller with application:view but without candidate:view sees masked applicant PII", async () => {
    const resolvePermission = vi
      .fn()
      .mockImplementation(
        async (_orgId: string, _role: Role, perm: string) =>
          perm === "job:view" || perm === "application:view",
      );
    const resolver = {
      resolvePermission,
    } as unknown as PermissionResolverService;
    const result = await new JobsController(makeService(), resolver).findOne(
      "job-a",
      {
        user: { organizationId: "org-a", role: Role.MEMBER },
      },
    );
    expect(result.applications[0]).toMatchObject({
      candidateName: "[Masked]",
      stage: "APPLIED",
    });
    expect(JSON.stringify(result.applications)).not.toContain("Private");
    expect(JSON.stringify(result.applications)).not.toContain("private-cv");
    expect(JSON.stringify(result.applications)).not.toContain("rating");
  });

  it("RECRUITER with candidate:view sees unmasked applicant PII", async () => {
    const result = await new JobsController(makeService()).findOne("job-a", {
      user: { organizationId: "org-a", role: Role.RECRUITER },
    });
    expect(result.applications[0]).toMatchObject({
      candidateName: "Alice",
      stage: "APPLIED",
    });
  });

  it("honors tenant permission overrides when projecting details", async () => {
    const resolvePermission = vi
      .fn()
      .mockImplementation(
        async (_orgId: string, _role: Role, perm: string) =>
          perm !== "candidate:view",
      );
    const resolver = {
      resolvePermission,
    } as unknown as PermissionResolverService;
    const result = await new JobsController(makeService(), resolver).findOne(
      "job-a",
      {
        user: { organizationId: "org-a", role: Role.RECRUITER },
      },
    );
    expect(resolvePermission).toHaveBeenCalledWith(
      "org-a",
      Role.RECRUITER,
      "candidate:view",
    );
    expect(result.applications[0]).not.toHaveProperty("notes");
  });

  it("blocks workspace GET /jobs and GET /jobs/:id when job:view is revoked (H-02)", async () => {
    const resolvePermission = vi
      .fn()
      .mockImplementation(
        async (_orgId: string, _role: Role, perm: string) =>
          perm !== "job:view",
      );
    const resolver = {
      resolvePermission,
    } as unknown as PermissionResolverService;
    const controller = new JobsController(makeService(), resolver);
    const req = {
      user: {
        organizationId: "org-b",
        role: Role.RECRUITER,
        isOwner: false,
      },
    };

    await expect(
      controller.listPaginated(req, { status: "DRAFT" }),
    ).rejects.toBeInstanceOf(AppForbiddenException);
    await expect(controller.findOne("draft-b", req)).rejects.toBeInstanceOf(
      AppForbiddenException,
    );
    expect(resolvePermission).toHaveBeenCalledWith(
      "org-b",
      Role.RECRUITER,
      "job:view",
    );
  });

  it("hides applications and applicant counts on GET /jobs and GET /jobs/:id when application:view is revoked (H-02)", async () => {
    const resolvePermission = vi
      .fn()
      .mockImplementation(
        async (_orgId: string, _role: Role, perm: string) =>
          perm === "job:view",
      );
    const resolver = {
      resolvePermission,
    } as unknown as PermissionResolverService;
    const controller = new JobsController(makeService(), resolver);
    const req = {
      user: {
        organizationId: "org-a",
        role: Role.INTERVIEWER,
        isOwner: false,
      },
    };

    const listResult = await controller.listPaginated(req);
    expect(listResult.data).toHaveLength(1);
    expect(listResult.data[0].applicationsCount).toBe(0);
    expect(listResult.data[0].applicationsByStage).toEqual({});

    const detailResult = await controller.findOne("job-a", req);
    expect(detailResult.applications).toEqual([]);
    expect(detailResult.applicationsCount).toBe(0);
    expect(detailResult.trackingLinksCount).toBeUndefined();

    // Control: with application:view and sourcing:view granted, exposes counts
    const fullResolver = {
      resolvePermission: vi.fn().mockResolvedValue(true),
    } as unknown as PermissionResolverService;
    const fullController = new JobsController(makeService(), fullResolver);
    const allowedResult = await fullController.listPaginated(req);
    expect(allowedResult.data[0].applicationsCount).toBe(1);

    const allowedDetail = await fullController.findOne("job-a", req);
    expect(allowedDetail.applicationsCount).toBe(1);
    expect(allowedDetail.trackingLinksCount).toBe(1);
  });

  it("scopes GET /jobs stage counts and GET /jobs/:id applications to assigned interviews when caller only holds application:view_assigned", async () => {
    const scopedService = new JobsService(
      createMockPrismaService({
        job: createMockTable([
          {
            id: "job-a",
            organizationId: "org-a",
            title: "Solutions Architect",
            status: "PUBLISHED",
            deletedAt: null,
          },
        ]),
        organization: createMockTable([{ id: "org-a", name: "A", slug: "a" }]),
        application: createMockTable([
          {
            id: "app-assigned",
            organizationId: "org-a",
            jobId: "job-a",
            candidateId: "cand-1",
            stage: "INTERVIEW",
            deletedAt: null,
          },
          {
            id: "app-other-interviewer",
            organizationId: "org-a",
            jobId: "job-a",
            candidateId: "cand-2",
            stage: "INTERVIEW",
            deletedAt: null,
          },
          {
            id: "app-unassigned",
            organizationId: "org-a",
            jobId: "job-a",
            candidateId: "cand-3",
            stage: "APPLIED",
            deletedAt: null,
          },
        ]),
        candidate: createMockTable([
          {
            id: "cand-1",
            organizationId: "org-a",
            firstName: "Ha",
            lastName: "Nguyen",
            deletedAt: null,
          },
          {
            id: "cand-2",
            organizationId: "org-a",
            firstName: "Binh",
            lastName: "Tran",
            deletedAt: null,
          },
          {
            id: "cand-3",
            organizationId: "org-a",
            firstName: "Chi",
            lastName: "Le",
            deletedAt: null,
          },
        ]),
        interview: createMockTable([
          {
            id: "int-1",
            applicationId: "app-assigned",
            interviewerId: "user-member",
            deletedAt: null,
          },
          {
            id: "int-2",
            applicationId: "app-assigned",
            interviewerId: "user-other",
            deletedAt: null,
          },
          {
            id: "int-3",
            applicationId: "app-other-interviewer",
            interviewerId: "user-other",
            deletedAt: null,
          },
        ]),
      }) as unknown as PrismaService,
    );

    const resolvePermission = vi
      .fn()
      .mockImplementation(async (_orgId: string, _role: Role, perm: string) =>
        [
          "job:view",
          "application:view_assigned",
          "interview:view_own",
        ].includes(perm),
      );
    const controller = new JobsController(scopedService, {
      resolvePermission,
    } as unknown as PermissionResolverService);

    const req = {
      user: {
        id: "user-member",
        organizationId: "org-a",
        role: Role.MEMBER,
        isOwner: false,
      },
    };

    const listResult = await controller.listPaginated(req);
    expect(listResult.data).toHaveLength(1);
    expect(listResult.data[0].applicationsCount).toBe(1);
    expect(listResult.data[0].applicationsByStage).toEqual({ INTERVIEW: 1 });

    const detailResult = await controller.findOne("job-a", req);
    expect(detailResult.applicationsCount).toBe(1);
    expect(detailResult.applications).toHaveLength(1);
    expect(detailResult.applications[0]).toMatchObject({
      id: "app-assigned",
      stage: "INTERVIEW",
    });
    expect(detailResult.applications[0].interviews).toEqual([]);

    // With candidate:view also granted, assigned interviewer sees only their own interview record
    const withCandResolver = {
      resolvePermission: vi
        .fn()
        .mockImplementation(async (_orgId: string, _role: Role, perm: string) =>
          [
            "job:view",
            "candidate:view",
            "application:view_assigned",
            "interview:view_own",
          ].includes(perm),
        ),
    } as unknown as PermissionResolverService;
    const withCandController = new JobsController(
      scopedService,
      withCandResolver,
    );
    const fullDetailResult = await withCandController.findOne("job-a", req);
    expect(fullDetailResult.applications[0].interviews).toHaveLength(1);
    expect(fullDetailResult.applications[0].interviews[0].id).toBe("int-1");
  });
});
