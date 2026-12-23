import {
  createMockTable,
  createMockPrismaService,
} from "../test/helpers/prisma-composer-mock";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { NotFoundException } from "@nestjs/common";
import {
  AppBadRequestException,
  AppForbiddenException,
} from "../common/app-exception";
import {
  APP_ERROR_CODES,
  AUDIT_ACTIONS,
  AUDIT_RESOURCES,
  updateInterviewSchema,
} from "@haihire/shared";
import { InterviewsService } from "./interviews.service";
import { formatInterviewRecord } from "./constants";

describe("InterviewsService", () => {
  let service: InterviewsService;
  let mockPrismaService: unknown;
  interface MockInterview {
    id: string;
    organizationId?: string;
    applicationId: string;
    scheduledAt: Date;
    type: string;
    format: string;
    linkOrLocation: string;
    interviewer: string;
    interviewerId?: string | null;
    round: number;
    scorecard: string | null;
    notes: string | null;
    deletedAt?: Date | null;
    deletedById?: string | null;
    createdAt: Date;
    updatedAt: Date;
    application?: unknown;
  }

  interface MockApp {
    id: string;
    organizationId?: string;
    candidateId: string;
    jobId: string;
    stage: string;
    matchScore: number;
    notes: string | null;
  }

  interface MockCandidate {
    id: string;
    organizationId: string;
    name: string;
    firstName: string;
    lastName: string;
    displayName?: string | null;
    email: string;
    phone: string;
  }

  interface MockJob {
    id: string;
    title: string;
    department: string;
    location?: string;
    organizationId: string;
  }

  interface MockOrg {
    id: string;
    name: string;
    defaultLanguage?: string;
    timezone?: string;
    dateFormat?: string;
    timeFormat?: string;
    nameDisplayOrder?: string;
  }

  let mockInterviews: MockInterview[];
  let mockApps: MockApp[];
  let mockCandidates: MockCandidate[];
  let mockJobs: MockJob[];
  let mockOrgs: MockOrg[];
  let mockEmailService: {
    getTemplateByType: ReturnType<typeof vi.fn>;
    sendEmail: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    mockInterviews = [
      {
        id: "intv-1",
        organizationId: "org-1",
        applicationId: "app-1",
        scheduledAt: new Date("2026-09-20T10:00:00Z"),
        type: "Technical",
        format: "MEET",
        linkOrLocation: "https://meet.google.com/test",
        interviewer: "Lead Engineer",
        round: 1,
        scorecard: null,
        notes: "Good candidate",
        createdAt: new Date(),
        updatedAt: new Date(),
        application: {
          id: "app-1",
          organizationId: "org-1",
          candidateId: "cand-1",
          jobId: "job-1",
          stage: "INTERVIEW",
          matchScore: 85,
          notes: null,
          candidate: {
            id: "cand-1",
            organizationId: "org-1",
            name: "Alice Johnson",
            firstName: "Alice",
            lastName: "Johnson",
            displayName: null,
            email: "alice@example.com",
            phone: "123456789",
          },
          job: {
            id: "job-1",
            title: "Frontend Developer",
            department: "Engineering",
            organizationId: "org-1",
          },
        },
      },
    ];

    mockApps = [
      {
        id: "app-1",
        organizationId: "org-1",
        candidateId: "cand-1",
        jobId: "job-1",
        stage: "INTERVIEW",
        matchScore: 85,
        notes: null,
      },
    ];

    mockCandidates = [
      {
        id: "cand-1",
        organizationId: "org-1",
        name: "Alice Johnson",
        firstName: "Alice",
        lastName: "Johnson",
        displayName: null,
        email: "alice@example.com",
        phone: "123456789",
      },
    ];

    mockJobs = [
      {
        id: "job-1",
        title: "Frontend Developer",
        department: "Engineering",
        organizationId: "org-1",
      },
    ];

    mockOrgs = [
      { id: "org-1", name: "Org 1" },
      { id: "org-2", name: "Org 2" },
    ];

    const interviewTable = createMockTable(mockInterviews);
    const appTable = createMockTable(mockApps);
    const candidateTable = createMockTable(mockCandidates);
    const jobTable = createMockTable(mockJobs);
    const orgTable = createMockTable(mockOrgs);

    mockPrismaService = createMockPrismaService({
      interview: interviewTable,
      application: appTable,
      candidate: candidateTable,
      job: jobTable,
      organization: orgTable,
      user: {
        findFirst: vi.fn(async ({ where }) => {
          expect(where.OR).toEqual([
            { memberships: { some: { organizationId: "org-1" } } },
            { ownedOrganizations: { some: { id: "org-1" } } },
          ]);
          return where.id === "user-1"
            ? {
                firstName: "Alice",
                lastName: "Nguyen",
                email: "alice@example.com",
              }
            : null;
        }),
      },
    });
    const mockActivitiesService = {
      createActivity: vi.fn().mockResolvedValue({}),
      findByCandidate: vi.fn().mockResolvedValue([]),
    };

    mockEmailService = {
      getTemplateByType: vi.fn().mockResolvedValue(null),
      sendEmail: vi.fn().mockResolvedValue({}),
    };

    service = new InterviewsService(
      mockPrismaService as never,
      mockActivitiesService as never,
      mockEmailService as never,
    );
  });

  it("should return all interviews enriched with application, candidate, and job info", async () => {
    const list = await service.listPaginated({ organizationId: "org-1" });
    expect(list.data).toHaveLength(1);
    expect(list.total).toBe(1);
    expect(list.data[0].id).toBe("intv-1");
    expect(list.data[0].candidateName).toBe("Johnson Alice");
    expect(list.data[0].jobTitle).toBe("Frontend Developer");
  });

  it("stores the selected interviewer ID and a server-resolved display name", async () => {
    const interview = await service.create(
      {
        applicationId: "app-1",
        scheduledAt: "2027-09-25T14:00:00.000Z",
        type: "TECHNICAL",
        interviewerId: "user-1",
      },
      "org-1",
    );

    expect(interview).toMatchObject({
      interviewerId: "user-1",
      interviewer: "Nguyen Alice",
    });
    const updated = await service.update(
      "intv-1",
      { interviewerId: "user-1" },
      "org-1",
    );
    expect(updated).toMatchObject({
      interviewerId: "user-1",
      interviewer: "Nguyen Alice",
    });
  });

  it("rejects an interviewer from another organization on create and update", async () => {
    await expect(
      service.create(
        {
          applicationId: "app-1",
          scheduledAt: "2027-09-25T14:00:00.000Z",
          type: "TECHNICAL",
          interviewerId: "user-2",
        },
        "org-1",
      ),
    ).rejects.toThrow(AppBadRequestException);
    await expect(
      service.update("intv-1", { interviewerId: "user-2" }, "org-1"),
    ).rejects.toThrow(AppBadRequestException);
  });

  it("should find an interview by id", async () => {
    const intv = await service.findOne("intv-1");
    expect(intv.id).toBe("intv-1");
    expect(intv.candidateName).toBe("Johnson Alice");
  });

  it("should throw NotFoundException when interview id does not exist", async () => {
    await expect(service.findOne("non-existent")).rejects.toThrow(
      NotFoundException,
    );
  });

  it("should create a new interview and advance application stage to INTERVIEW", async () => {
    mockApps[0].stage = "APPLIED";
    const created = await service.create({
      applicationId: "app-1",
      scheduledAt: "2027-09-25T14:00:00.000Z",
      type: "CULTURE_FIT",
      format: "ZOOM",
      linkOrLocation: "https://zoom.us/test",
      interviewer: "HR Manager",
      round: 2,
    });

    expect(created.type).toBe("CULTURE_FIT");
    expect(mockApps[0].stage).toBe("INTERVIEW");
  });

  it("blocks scheduling interviews for OFFER, HIRED, and REJECTED applications while allowing APPLIED, SCREENING, INTERVIEW, and custom stages", async () => {
    for (const blockedStage of ["OFFER", "HIRED", "REJECTED"]) {
      mockApps[0].stage = blockedStage;
      await expect(
        service.create({
          applicationId: "app-1",
          scheduledAt: "2027-09-25T14:00:00.000Z",
          type: "TECHNICAL",
          interviewer: "Lead Engineer",
        }),
      ).rejects.toThrow(AppBadRequestException);
    }

    mockApps[0].stage = "TECHNICAL_TEST";
    const createdCustom = await service.create({
      applicationId: "app-1",
      scheduledAt: "2027-09-26T14:00:00.000Z",
      type: "ASSESSMENT",
      interviewer: "Lead Engineer",
    });
    expect(createdCustom.type).toBe("ASSESSMENT");
  });

  it("rejects scheduling an interview in the past on create and changing scheduledAt into the past on update, while allowing note edits on past interviews", async () => {
    mockApps[0].stage = "APPLIED";
    await expect(
      service.create({
        applicationId: "app-1",
        scheduledAt: "2020-01-01T10:00:00.000Z",
        type: "TECHNICAL",
        interviewer: "Lead Engineer",
      }),
    ).rejects.toThrow(AppBadRequestException);

    // Keeping existing past scheduledAt unchanged while updating notes is allowed
    const noteUpdated = await service.update("intv-1", {
      scheduledAt: "2026-09-20T10:00:00.000Z",
      notes: "Internal review note added later",
    });
    expect(noteUpdated.notes).toBe("Internal review note added later");

    // Changing scheduledAt to another past timestamp is rejected
    await expect(
      service.update("intv-1", {
        scheduledAt: "2026-09-21T10:00:00.000Z",
      }),
    ).rejects.toThrow(AppBadRequestException);
  });

  it("should throw AppForbiddenException when scheduling interview across different organizations", async () => {
    mockApps[0].stage = "APPLIED";
    await expect(
      service.create(
        {
          applicationId: "app-1",
          scheduledAt: "2027-09-25T14:00:00.000Z",
          type: "TECHNICAL",
          interviewer: "Lead Engineer",
        },
        "different-org-id",
      ),
    ).rejects.toThrow(AppForbiddenException);
  });

  it("should throw AppForbiddenException when accessing an interview belonging to another organization", async () => {
    await expect(service.findOne("intv-1", "other-org")).rejects.toThrow(
      AppForbiddenException,
    );
  });

  it("should allow findOne when tenant organization matches", async () => {
    const res = await service.findOne("intv-1", "org-1");
    expect(res.id).toBe("intv-1");
  });

  it("should update an existing interview", async () => {
    const updated = await service.update("intv-1", {
      scheduledAt: "2027-09-20T11:30:00.000Z",
      notes: "Updated notes",
    });

    expect(updated.scheduledAt).toBe("2027-09-20T11:30:00.000Z");
    expect(updated.notes).toBe("Updated notes");
  });

  it("clears interview notes to null when update receives an empty or whitespace note", async () => {
    const cleared = await service.update("intv-1", {
      notes: "   ",
    });

    expect(cleared.notes).toBeNull();
  });

  it("should throw AppForbiddenException when updating an interview from another organization", async () => {
    await expect(
      service.update(
        "intv-1",
        {
          scheduledAt: "2027-09-20T11:30:00.000Z",
        },
        "other-org",
      ),
    ).rejects.toThrow(AppForbiddenException);
  });

  it("should throw AppForbiddenException when deleting an interview from another organization", async () => {
    await expect(service.remove("intv-1", "other-org")).rejects.toThrow(
      AppForbiddenException,
    );
  });

  it("should soft-delete an interview", async () => {
    const res = await service.remove("intv-1", "org-1", "actor-1");
    expect(res.success).toBe(true);
    expect(mockInterviews).toHaveLength(1);
    expect(mockInterviews[0].deletedAt).toBeDefined();
    expect(mockInterviews[0].deletedById).toBe("actor-1");
    await expect(service.findOne("intv-1", "org-1")).rejects.toThrow();
  });

  it("formats invitation email date/time in org timezone/format and candidate name using nameDisplayOrder", async () => {
    mockOrgs[0] = {
      id: "org-1",
      name: "HaiHire Corp",
      timezone: "Asia/Ho_Chi_Minh",
      dateFormat: "DD/MM/YYYY",
      timeFormat: "12H",
      nameDisplayOrder: "LAST_FIRST",
    };
    mockCandidates[0] = {
      ...mockCandidates[0],
      firstName: "An",
      lastName: "Nguyễn Văn",
      displayName: null,
      name: "An Nguyễn Văn",
    };
    mockEmailService.getTemplateByType.mockResolvedValueOnce({
      enabled: true,
      subject: "Mời phỏng vấn",
      body: "Body",
    });

    await service.create(
      {
        applicationId: "app-1",
        scheduledAt: "2027-10-20T18:30:00.000Z", // 2027-10-21 01:30 AM in Asia/Ho_Chi_Minh
        type: "TECHNICAL",
        format: "MEET",
        interviewer: "Lead Engineer",
        sendInvitationEmail: true,
      },
      "org-1",
    );

    expect(mockEmailService.sendEmail).toHaveBeenCalledTimes(1);
    const [emailPayload] = mockEmailService.sendEmail.mock.calls[0];
    expect(emailPayload.recipientName).toBe("Nguyễn Văn An");
    expect(emailPayload.variables).toMatchObject({
      candidate_name: "Nguyễn Văn An",
      interview_date: "21/10/2027",
      interview_time: "1:30 AM",
    });
  });

  it("uses resolved override templateId from INTERVIEW_SCHEDULED flow when creating an interview", async () => {
    const resolveFlowMock = vi.fn().mockResolvedValueOnce({
      id: "tpl-round-2",
      name: "Phỏng vấn Vòng 2",
      type: "INTERVIEW_INVITATION",
      enabled: true,
      subject: "Mời phỏng vấn vòng 2 {{job_title}}",
      body: "<p>Chào {{candidate_name}}</p>",
    });
    (
      mockEmailService as { resolveFlowTemplate?: typeof resolveFlowMock }
    ).resolveFlowTemplate = resolveFlowMock;

    try {
      await service.create(
        {
          applicationId: "app-1",
          scheduledAt: "2027-10-21T09:00:00.000Z",
          type: "TECHNICAL",
          format: "MEET",
          interviewer: "CTO",
          sendInvitationEmail: true,
          templateId: "tpl-round-2",
        },
        "org-1",
      );

      expect(resolveFlowMock).toHaveBeenCalledWith(
        "org-1",
        "INTERVIEW_SCHEDULED",
        "tpl-round-2",
      );
      expect(mockEmailService.sendEmail).toHaveBeenCalledWith(
        expect.objectContaining({
          templateId: "tpl-round-2",
          templateName: "Phỏng vấn Vòng 2",
          templateType: "INTERVIEW_INVITATION",
        }),
        "org-1",
        expect.objectContaining({ name: "CTO" }),
        undefined,
        expect.objectContaining({
          attachments: [
            expect.objectContaining({
              filename: "interview-invite.ics",
              method: "REQUEST",
            }),
          ],
        }),
      );
    } finally {
      delete (
        mockEmailService as { resolveFlowTemplate?: typeof resolveFlowMock }
      ).resolveFlowTemplate;
    }
  });

  it("BUG-18: uses human-readable format and job location without injecting Google Meet link for OFFICE interviews", async () => {
    mockJobs[0].location = "Ha Noi HQ";
    mockEmailService.getTemplateByType.mockResolvedValue({
      id: "tpl-office",
      name: "Office Invite",
      type: "INTERVIEW_INVITATION",
      enabled: true,
      subject: "Invite",
      body: "Location: {{interview_link}}",
    });

    await service.create(
      {
        applicationId: "app-1",
        scheduledAt: "2027-10-22T03:00:00.000Z",
        type: "CULTURE_FIT",
        format: "OFFICE",
        interviewer: "HR Lead",
        sendInvitationEmail: true,
      },
      "org-1",
    );

    const [withJobLoc] = mockEmailService.sendEmail.mock.calls[0];
    expect(withJobLoc.variables).toMatchObject({
      interview_format: "In-Person (At Office)",
      interview_link: "Ha Noi HQ",
    });

    delete mockJobs[0].location;
    mockEmailService.sendEmail.mockClear();

    await service.create(
      {
        applicationId: "app-1",
        scheduledAt: "2027-10-23T03:00:00.000Z",
        type: "CULTURE_FIT",
        format: "OFFICE",
        interviewer: "HR Lead",
        sendInvitationEmail: true,
      },
      "org-1",
    );

    const [withoutJobLoc] = mockEmailService.sendEmail.mock.calls[0];
    expect(withoutJobLoc.variables.interview_format).toBe(
      "In-Person (At Office)",
    );
    expect(withoutJobLoc.variables.interview_link).toBeUndefined();
  });

  describe("formatInterviewRecord", () => {
    it("should serialize scheduledAt to UTC ISO string and parse JSON scorecard", () => {
      const raw = {
        id: "intv-test",
        applicationId: "app-test",
        scheduledAt: new Date("2026-10-06T09:30:00.000Z"),
        type: "TECHNICAL",
        format: "MEET",
        linkOrLocation: "https://meet.google.com/test",
        interviewer: "Alice Recruiter",
        round: 1,
        scorecard: JSON.stringify({ overallRating: 4, recommendation: "YES" }),
        notes: "Good candidate",
      };

      const result = formatInterviewRecord(raw);
      expect(result.scheduledAt).toBe("2026-10-06T09:30:00.000Z");
      expect(result).not.toHaveProperty("date");
      expect(result).not.toHaveProperty("time");
      expect(result.scorecard).toEqual({
        overallRating: 4,
        recommendation: "YES",
      });
      expect(result.interviewer).toBe("Alice Recruiter");
    });

    it("should handle null scorecard cleanly", () => {
      const raw = {
        id: "intv-test-2",
        applicationId: "app-test",
        scheduledAt: new Date("2026-10-07T14:00:00.000Z"),
        type: "CULTURE_FIT",
        format: "OFFICE",
        linkOrLocation: "Room 101",
        interviewer: "Bob Manager",
        round: 2,
        scorecard: null,
        notes: null,
      };

      const result = formatInterviewRecord(raw);
      expect(result.scheduledAt).toBe("2026-10-07T14:00:00.000Z");
      expect(result).not.toHaveProperty("date");
      expect(result).not.toHaveProperty("time");
      expect(result.scorecard).toBeNull();
      expect(result.notes).toBeNull();
    });
  });

  describe("cross-tenant isolation on findAll filters", () => {
    it("should return empty results when filtering by another organization's applicationId", async () => {
      const list = await service.listPaginated({
        applicationId: "app-1",
        tenantOrgId: "org-2",
      });
      expect(list.data).toHaveLength(0);
      expect(list.total).toBe(0);
    });

    it("should return empty results when filtering by another organization's jobId", async () => {
      const list = await service.listPaginated({
        jobId: "job-1",
        tenantOrgId: "org-2",
      });
      expect(list.data).toHaveLength(0);
      expect(list.total).toBe(0);
    });

    it("increments application version on interview auto-advance and cancels via tenant-scoped updateMany (H-05)", async () => {
      const prismaAny = mockPrismaService as unknown as {
        application: {
          findFirst: ReturnType<typeof vi.fn>;
          updateMany: ReturnType<typeof vi.fn>;
        };
        pipelineStage: { findFirst: ReturnType<typeof vi.fn> };
        $transaction: (...args: unknown[]) => Promise<unknown>;
      };
      prismaAny.pipelineStage = {
        findFirst: vi
          .fn()
          .mockResolvedValue({ id: "stage-intv", category: "INTERVIEW" }),
      };
      const updateManySpy = vi.spyOn(prismaAny.application, "updateMany");

      mockApps[0].stage = "APPLIED";
      await service.create(
        {
          applicationId: "app-1",
          scheduledAt: "2027-10-01T10:00:00Z",
          type: "TECHNICAL",
          interviewer: "Lead",
        },
        "org-1",
      );

      expect(updateManySpy).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            id: "app-1",
            organizationId: "org-1",
            deletedAt: null,
            stage: "APPLIED",
          }),
          data: expect.objectContaining({
            stage: "INTERVIEW",
            stageId: "stage-intv",
            version: { increment: 1 },
          }),
        }),
      );

      // Re-verifies inside tx that concurrent REJECTED state blocks scheduling without writing interview
      mockApps[0].stage = "APPLIED";
      const origImpl =
        prismaAny.application.findFirst.getMockImplementation() as (
          args: unknown,
        ) => Promise<Record<string, unknown> | null>;
      let calls = 0;
      prismaAny.application.findFirst.mockImplementation(async (args) => {
        calls += 1;
        const res = await origImpl(args);
        if (calls === 2 && res) {
          return { ...res, stage: "REJECTED" };
        }
        return res;
      });
      await expect(
        service.create(
          {
            applicationId: "app-1",
            scheduledAt: "2027-10-01T10:00:00Z",
            type: "TECHNICAL",
            interviewer: "Lead",
          },
          "org-1",
        ),
      ).rejects.toMatchObject({ code: APP_ERROR_CODES.VALIDATION_ERROR });
      prismaAny.application.findFirst.mockImplementation(origImpl);
    });

    it("records event-envelope audit logs on interview schedule, update diff, and cancel", async () => {
      const mockAuditLog = { logOrg: vi.fn().mockResolvedValue({}) };
      const auditedService = new InterviewsService(
        mockPrismaService as never,
        { createActivity: vi.fn().mockResolvedValue({}) } as never,
        mockEmailService as never,
        undefined,
        undefined,
        undefined,
        mockAuditLog as never,
      );

      const created = await auditedService.create(
        {
          applicationId: "app-1",
          scheduledAt: "2027-10-05T09:00:00Z",
          type: "TECHNICAL",
          interviewer: "Staff Engineer",
        },
        "org-1",
        "user-1",
      );

      expect(mockAuditLog.logOrg).toHaveBeenCalledWith(
        "org-1",
        "user-1",
        AUDIT_ACTIONS.INTERVIEW_SCHEDULED,
        AUDIT_RESOURCES.INTERVIEW,
        expect.objectContaining({
          applicationId: "app-1",
          type: "TECHNICAL",
          interviewer: "Staff Engineer",
        }),
        undefined,
        expect.objectContaining({
          targetId: created.id,
          targetLabel: expect.stringContaining("Frontend Developer"),
        }),
      );

      mockAuditLog.logOrg.mockClear();
      await auditedService.update(
        created.id,
        { round: 2, notes: "Panel round" },
        "org-1",
        { id: "user-2", name: "HR Lead", role: "ADMIN" },
      );
      expect(mockAuditLog.logOrg).toHaveBeenCalledWith(
        "org-1",
        "user-2",
        AUDIT_ACTIONS.INTERVIEW_UPDATED,
        AUDIT_RESOURCES.INTERVIEW,
        expect.objectContaining({ applicationId: "app-1" }),
        undefined,
        expect.objectContaining({
          targetId: created.id,
          changes: expect.arrayContaining([
            { field: "round", before: 1, after: 2 },
            { field: "notes", before: null, after: "Panel round" },
          ]),
        }),
      );

      mockAuditLog.logOrg.mockClear();
      await auditedService.remove(created.id, "org-1", "user-2");
      expect(mockAuditLog.logOrg).toHaveBeenCalledWith(
        "org-1",
        "user-2",
        AUDIT_ACTIONS.INTERVIEW_CANCELED,
        AUDIT_RESOURCES.INTERVIEW,
        expect.objectContaining({ applicationId: "app-1" }),
        undefined,
        expect.objectContaining({
          targetId: created.id,
        }),
      );
    });

    it("locks INTERVIEW stage with FOR SHARE, clears stageId when missing, and aborts update when application lock is empty", async () => {
      const prismaAny = mockPrismaService as {
        application: {
          findFirst: (
            args: unknown,
          ) => Promise<{ stage: string; stageId?: string | null } | null>;
          update: (args: unknown) => Promise<unknown>;
        };
        outboxEvent?: { create: ReturnType<typeof vi.fn> };
        $queryRaw?: ReturnType<typeof vi.fn>;
      };
      await prismaAny.application.update({
        where: { id: "app-1" },
        data: { stage: "APPLIED", stageId: "old-applied-stage" },
      });
      const outboxCreate = vi.fn().mockResolvedValue({ id: "outbox-1" });
      prismaAny.outboxEvent = { create: outboxCreate };

      // Return locked candidate/app/job rows and empty INTERVIEW stage row
      prismaAny.$queryRaw = vi.fn(
        async (sqlObj: { strings?: readonly string[] }) => {
          const sql = sqlObj?.strings?.join(" ") ?? "";
          if (sql.includes('"pipeline_stage"')) {
            return [];
          }
          return [{ id: "row-locked" }];
        },
      );

      const scheduled = await service.create(
        {
          applicationId: "app-1",
          scheduledAt: "2027-10-10T09:00:00Z",
          type: "TECHNICAL",
          interviewer: "Lead Eng",
        },
        "org-1",
      );

      expect(prismaAny.$queryRaw).toHaveBeenCalledWith(
        expect.objectContaining({
          strings: expect.arrayContaining([
            expect.stringContaining("pipeline_stage"),
          ]),
        }),
      );
      const updatedApp = await prismaAny.application.findFirst({
        where: { id: "app-1" },
      });
      expect(updatedApp?.stage).toBe("INTERVIEW");
      expect(updatedApp?.stageId).toBeNull();
      expect(outboxCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            payload: expect.objectContaining({
              nextStage: "INTERVIEW",
              stageId: null,
            }),
          }),
        }),
      );

      // update() must throw INTERVIEW_NOT_FOUND without updating when application FOR SHARE lock returns []
      prismaAny.$queryRaw = vi.fn().mockResolvedValueOnce([]);
      await expect(
        service.update(scheduled.id, { notes: "Should abort" }, "org-1"),
      ).rejects.toMatchObject({ code: APP_ERROR_CODES.INTERVIEW_NOT_FOUND });

      delete prismaAny.$queryRaw;
    });

    it("persists optional OFFICE locationMapUrl, supports resending updated schedule email on update, and clears map URL when switching away from OFFICE", async () => {
      mockOrgs[0] = {
        id: "org-1",
        name: "HaiHire Corp",
        defaultLanguage: "vi",
        timezone: "Asia/Ho_Chi_Minh",
        dateFormat: "DD/MM/YYYY",
        timeFormat: "24H",
        nameDisplayOrder: "FIRST_LAST",
      };
      mockEmailService.getTemplateByType.mockResolvedValue({
        enabled: true,
        subject: "Interview Invitation - {{job_title}}",
        body: '<p><a href="{{interview_link_href}}">{{interview_link}}</a></p>',
      });

      const createdOffice = await service.create(
        {
          applicationId: "app-1",
          scheduledAt: "2027-10-25T09:00:00.000Z",
          type: "TECHNICAL",
          format: "OFFICE",
          linkOrLocation: "Tầng 5, Tòa nhà A",
          locationMapUrl: "https://maps.google.com/?q=Toa+nha+A",
          interviewer: "Tech Lead",
          sendInvitationEmail: true,
        },
        "org-1",
      );
      expect(createdOffice.locationMapUrl).toBe(
        "https://maps.google.com/?q=Toa+nha+A",
      );
      expect(mockEmailService.sendEmail).toHaveBeenCalledWith(
        expect.objectContaining({
          isAutomated: true,
          variables: expect.objectContaining({
            interview_format: "In-Person (At Office)",
            interview_link: "Tầng 5, Tòa nhà A",
            interview_link_href: "https://maps.google.com/?q=Toa+nha+A",
          }),
        }),
        "org-1",
        expect.objectContaining({ name: "Tech Lead" }),
        undefined,
        expect.objectContaining({
          attachments: [
            expect.objectContaining({
              filename: "interview-invite.ics",
              method: "REQUEST",
            }),
          ],
        }),
      );

      mockEmailService.sendEmail.mockClear();

      // Attach mock relation onto inserted interview row just like Prisma include returns
      const createdRow = mockInterviews.find((i) => i.id === createdOffice.id);
      if (createdRow) {
        createdRow.application = mockInterviews[0].application;
      }

      // Reschedule update with sendInvitationEmail: true resends email with [Rescheduled] + bypassDedup
      const updatedOffice = await service.update(
        createdOffice.id,
        {
          scheduledAt: "2027-10-26T10:30:00.000Z",
          linkOrLocation: "Tầng 8, Tòa nhà B",
          locationMapUrl: "",
          sendInvitationEmail: true,
        },
        "org-1",
      );
      expect(updatedOffice.locationMapUrl).toBeNull();
      expect(mockEmailService.sendEmail).toHaveBeenCalledWith(
        expect.objectContaining({
          subject: "[Rescheduled] Interview Invitation - {{job_title}}",
          bypassDedup: true,
          variables: expect.objectContaining({
            interview_link: "Tầng 8, Tòa nhà B",
            interview_link_href: "",
          }),
        }),
        "org-1",
        expect.objectContaining({ name: "Tech Lead" }),
        undefined,
        expect.objectContaining({
          attachments: [
            expect.objectContaining({
              filename: "interview-invite.ics",
              method: "REQUEST",
            }),
          ],
        }),
      );

      // Switching format away from OFFICE clears any previous locationMapUrl
      const switchedToZoom = await service.update(
        createdOffice.id,
        {
          format: "ZOOM",
          linkOrLocation: "https://zoom.us/j/123456",
          locationMapUrl: "https://maps.google.com/?q=should-clear",
        },
        "org-1",
      );
      expect(switchedToZoom.locationMapUrl).toBeNull();
    });

    it("validates updateInterviewSchema with nullable locationMapUrl and resend flags while rejecting non-http(s) URLs", () => {
      const basePayload = {
        scheduledAt: "2026-10-26T10:30:00.000Z",
        type: "TECHNICAL" as const,
        format: "MEET" as const,
        linkOrLocation: "https://meet.google.com/abc-defg-hij",
        interviewerId: "user-1",
        notes: "",
        sendInvitationEmail: true,
        templateId: "tpl-intv-1",
      };

      expect(
        updateInterviewSchema.safeParse({
          ...basePayload,
          locationMapUrl: null,
        }).success,
      ).toBe(true);
      expect(
        updateInterviewSchema.safeParse({
          ...basePayload,
          locationMapUrl: "",
        }).success,
      ).toBe(true);
      expect(
        updateInterviewSchema.safeParse({
          ...basePayload,
          format: "OFFICE",
          locationMapUrl: "https://maps.google.com/?q=HQ",
        }).success,
      ).toBe(true);

      const badUrlResult = updateInterviewSchema.safeParse({
        ...basePayload,
        format: "OFFICE",
        locationMapUrl: "ftp://bad.example.com",
      });
      expect(badUrlResult.success).toBe(false);
    });

    it("resendInvitation sends email with bypassDedup and without [Rescheduled] prefix, while rejecting past interviews or missing email", async () => {
      mockEmailService.getTemplateByType.mockResolvedValueOnce({
        id: "tpl-intv-default",
        name: "Default Interview Invitation",
        type: "INTERVIEW_INVITATION",
        enabled: true,
        subject: "Interview Invitation - {{job_title}}",
        body: "<p>See you on {{interview_date}}</p>",
      });
      const createdFuture = await service.create(
        {
          applicationId: "app-1",
          scheduledAt: "2027-11-10T09:00:00.000Z",
          type: "TECHNICAL",
          format: "MEET",
          linkOrLocation: "https://meet.google.com/abc-defg-hij",
          interviewer: "Lead Engineer",
          sendInvitationEmail: false,
        },
        "org-1",
      );
      const futureRow = mockInterviews.find((i) => i.id === createdFuture.id);
      if (futureRow) {
        futureRow.application = mockInterviews[0].application;
      }

      const resolveFlowMock = vi.fn().mockResolvedValue({
        id: "tpl-intv-custom",
        name: "Custom Invite",
        type: "INTERVIEW_INVITATION",
        enabled: true,
        subject: "Reminder: {{job_title}}",
        body: "<p>Hello {{candidate_name}}</p>",
      });
      (
        mockEmailService as { resolveFlowTemplate?: typeof resolveFlowMock }
      ).resolveFlowTemplate = resolveFlowMock;

      try {
        const resendRes = await service.resendInvitation(
          createdFuture.id,
          { templateId: "tpl-intv-custom" },
          "org-1",
          { id: "hr-1", name: "HR Lead", role: "RECRUITER" },
        );
        expect(resendRes).toEqual({
          success: true,
          interviewId: createdFuture.id,
          templateId: "tpl-intv-custom",
        });
        expect(mockEmailService.sendEmail).toHaveBeenCalledWith(
          expect.objectContaining({
            subject: "Reminder: {{job_title}}",
            bypassDedup: true,
            templateId: "tpl-intv-custom",
          }),
          "org-1",
          expect.objectContaining({
            id: "hr-1",
            name: "HR Lead",
            role: "RECRUITER",
          }),
          undefined,
          expect.objectContaining({
            attachments: [
              expect.objectContaining({
                filename: "interview-invite.ics",
                method: "REQUEST",
              }),
            ],
          }),
        );
      } finally {
        delete (
          mockEmailService as { resolveFlowTemplate?: typeof resolveFlowMock }
        ).resolveFlowTemplate;
      }

      // Past interview cannot be resent
      await expect(
        service.resendInvitation("intv-1", {}, "org-1"),
      ).rejects.toThrow(AppBadRequestException);

      // Missing candidate email cannot be resent
      mockCandidates[0].email = "";
      await expect(
        service.resendInvitation(createdFuture.id, {}, "org-1"),
      ).rejects.toThrow(AppBadRequestException);
    });
  });

  describe("scorecard ownership, terminal-stage lock, and editHistory", () => {
    it("allows the assigned interviewer to submit and edit a scorecard while recording editHistory", async () => {
      mockInterviews[0].interviewerId = "user-interviewer-1";
      mockInterviews[0].interviewer = "Assigned Engineer";

      const first = await service.update(
        "intv-1",
        {
          scorecard: {
            overallRating: 4,
            recommendation: "YES",
            technicalScore: 4,
            feedback: "Good fundamentals",
          },
        },
        "org-1",
        {
          id: "user-interviewer-1",
          name: "Assigned Engineer",
          role: "INTERVIEWER",
        },
      );

      expect(first.scorecard).toMatchObject({
        overallRating: 4,
        recommendation: "YES",
        technicalScore: 4,
        feedback: "Good fundamentals",
        submittedById: "user-interviewer-1",
        submittedByName: "Assigned Engineer",
        editHistory: [],
      });

      const second = await service.update(
        "intv-1",
        {
          scorecard: {
            overallRating: 5,
            recommendation: "STRONG_YES",
            technicalScore: 5,
            feedback: "Strong system design too",
          },
        },
        "org-1",
        {
          id: "user-interviewer-1",
          name: "Assigned Engineer",
          role: "INTERVIEWER",
        },
      );

      expect(second.scorecard).toMatchObject({
        overallRating: 5,
        recommendation: "STRONG_YES",
        feedback: "Strong system design too",
      });
      const history = (second.scorecard as { editHistory?: unknown[] })
        ?.editHistory;
      expect(history).toHaveLength(1);
      expect(history?.[0]).toMatchObject({
        editedById: "user-interviewer-1",
        overallRating: 4,
        recommendation: "YES",
        technicalScore: 4,
        feedback: "Good fundamentals",
      });
    });

    it.each(["ADMIN", "OWNER", "RECRUITER", "HIRING_MANAGER", "INTERVIEWER"])(
      "rejects non-assigned %s from submitting or editing another interviewer's scorecard",
      async (role) => {
        mockInterviews[0].interviewerId = "user-assigned";

        await expect(
          service.update(
            "intv-1",
            {
              scorecard: {
                overallRating: 3,
                recommendation: "NEUTRAL",
              },
            },
            "org-1",
            { id: "user-other", name: "Other User", role },
          ),
        ).rejects.toThrow(AppForbiddenException);
      },
    );

    it("rejects scorecard submission when interview has no assigned interviewerId (strict mode, no fallback)", async () => {
      mockInterviews[0].interviewerId = null;

      await expect(
        service.update(
          "intv-1",
          {
            scorecard: {
              overallRating: 4,
              recommendation: "YES",
            },
          },
          "org-1",
          { id: "user-admin", name: "Admin User", role: "ADMIN" },
        ),
      ).rejects.toThrow(AppForbiddenException);
    });

    it.each(["HIRED", "REJECTED"])(
      "rejects scorecard edits when parent application stage is %s",
      async (lockedStage) => {
        mockInterviews[0].interviewerId = "user-interviewer-1";
        (mockInterviews[0].application as { stage: string }).stage =
          lockedStage;

        await expect(
          service.update(
            "intv-1",
            {
              scorecard: {
                overallRating: 5,
                recommendation: "STRONG_YES",
              },
            },
            "org-1",
            {
              id: "user-interviewer-1",
              name: "Assigned Engineer",
              role: "INTERVIEWER",
            },
          ),
        ).rejects.toThrow(AppForbiddenException);
      },
    );

    it("locks schedule updates, deletion, and invitation resend once a scorecard exists while still allowing scorecard-only updates by assigned interviewer", async () => {
      mockInterviews[0].interviewerId = "user-interviewer-1";
      mockInterviews[0].scheduledAt = new Date("2027-11-15T10:00:00.000Z");
      mockInterviews[0].scorecard = JSON.stringify({
        overallRating: 4,
        recommendation: "YES",
        feedback: "Initial rating",
      });

      await expect(
        service.update(
          "intv-1",
          { interviewerId: "user-other", notes: "Tampering" },
          "org-1",
          { id: "user-admin", name: "Admin User", role: "ADMIN" },
        ),
      ).rejects.toThrow(AppForbiddenException);

      await expect(
        service.remove("intv-1", "org-1", "user-admin"),
      ).rejects.toThrow(AppForbiddenException);

      await expect(
        service.resendInvitation("intv-1", {}, "org-1", {
          id: "user-admin",
          name: "Admin User",
          role: "ADMIN",
        }),
      ).rejects.toThrow(AppForbiddenException);

      // Assigned interviewer can still edit the scorecard itself on non-terminal stage
      const scorecardUpdated = await service.update(
        "intv-1",
        {
          scorecard: {
            overallRating: 5,
            recommendation: "STRONG_YES",
            feedback: "Updated rating",
          },
        },
        "org-1",
        {
          id: "user-interviewer-1",
          name: "Assigned Engineer",
          role: "INTERVIEWER",
        },
      );
      expect(scorecardUpdated.scorecard).toMatchObject({
        overallRating: 5,
        recommendation: "STRONG_YES",
      });
    });

    it.each(["HIRED", "REJECTED"])(
      "locks schedule updates, deletion, and invitation resend when parent application stage is %s",
      async (lockedStage) => {
        mockInterviews[0].scheduledAt = new Date("2027-11-15T10:00:00.000Z");
        mockInterviews[0].scorecard = null;
        (mockInterviews[0].application as { stage: string }).stage =
          lockedStage;

        await expect(
          service.update(
            "intv-1",
            { notes: "Post-decision note edit" },
            "org-1",
            { id: "user-admin", name: "Admin User", role: "ADMIN" },
          ),
        ).rejects.toThrow(AppForbiddenException);

        await expect(
          service.remove("intv-1", "org-1", "user-admin"),
        ).rejects.toThrow(AppForbiddenException);

        await expect(
          service.resendInvitation("intv-1", {}, "org-1", {
            id: "user-admin",
            name: "Admin User",
            role: "ADMIN",
          }),
        ).rejects.toThrow(AppForbiddenException);
      },
    );
  });

  describe("RFC 5545 .ics calendar attachments", () => {
    it("attaches METHOD:REQUEST .ics on create without leaking internal notes", async () => {
      mockEmailService.getTemplateByType.mockResolvedValue({
        id: "tpl-ics-1",
        type: "INTERVIEW_INVITATION",
        name: "Interview Invite",
        subject: "Interview Invitation",
        body: "<p>Hello {{candidate.name}}</p>",
        enabled: true,
      });

      const created = await service.create(
        {
          applicationId: "app-1",
          scheduledAt: "2027-11-01T03:00:00.000Z",
          type: "TECHNICAL",
          format: "MEET",
          linkOrLocation: "https://meet.google.com/xyz-1234",
          interviewer: "Jane Recruiter",
          round: 2,
          notes: "CONFIDENTIAL INTERNAL SALARY NOTE",
          sendInvitationEmail: true,
        },
        "org-1",
        "actor-1",
      );

      expect(mockEmailService.sendEmail).toHaveBeenCalledTimes(1);
      const callArgs = mockEmailService.sendEmail.mock.calls[0];
      const internalOpts = callArgs[4] as {
        attachments?: Array<{
          filename: string;
          contentType: string;
          method: string;
          content: string;
        }>;
      };
      expect(internalOpts?.attachments).toHaveLength(1);
      const att = internalOpts.attachments![0];
      expect(att.filename).toBe("interview-invite.ics");
      expect(att.method).toBe("REQUEST");
      expect(att.content).toContain(`UID:interview-${created.id}@haihire`);
      expect(att.content).toContain("SEQUENCE:0");
      expect(att.content).toContain("STATUS:CONFIRMED");
      expect(att.content).not.toContain("CONFIDENTIAL INTERNAL SALARY NOTE");
    });

    it("increments SEQUENCE on reschedule email update", async () => {
      mockEmailService.getTemplateByType.mockResolvedValue({
        id: "tpl-ics-2",
        type: "INTERVIEW_INVITATION",
        name: "Interview Invite",
        subject: "Interview Invitation",
        body: "<p>Updated</p>",
        enabled: true,
      });

      mockInterviews[0].scheduledAt = new Date("2027-11-01T03:00:00.000Z");
      mockInterviews[0].notes = "SECRET NOTE";
      (mockInterviews[0] as { version?: number }).version = 1;

      await service.update(
        "intv-1",
        {
          scheduledAt: "2027-11-02T04:00:00.000Z",
          sendInvitationEmail: true,
        },
        "org-1",
        { id: "user-1", name: "HR Lead", role: "RECRUITER" },
      );

      const callArgs = mockEmailService.sendEmail.mock.calls[0];
      const att = (
        callArgs[4] as {
          attachments: Array<{ method: string; content: string }>;
        }
      ).attachments[0];
      expect(att.method).toBe("REQUEST");
      expect(att.content).toContain("SEQUENCE:1");
      expect(att.content).not.toContain("SECRET NOTE");
    });

    it("sends METHOD:CANCEL .ics when removing an upcoming interview with active flow, and skips when disabled or past", async () => {
      const resolveFlowMock = vi.fn().mockResolvedValue({
        id: "tpl-ics-cancel",
        type: "INTERVIEW_INVITATION",
        enabled: true,
      });
      (
        mockEmailService as { resolveFlowTemplate?: typeof resolveFlowMock }
      ).resolveFlowTemplate = resolveFlowMock;
      try {
        mockInterviews[0].scheduledAt = new Date("2027-12-01T03:00:00.000Z");
        mockInterviews[0].linkOrLocation =
          "https://meet.google.com/secret-room-xyz";
        (mockInterviews[0] as { locationMapUrl?: string }).locationMapUrl =
          "https://maps.example.com/private-office";
        mockInterviews[0].interviewer = "Secret Interviewer";
        (mockInterviews[0] as { version?: number }).version = 2;

        await service.remove("intv-1", "org-1", "actor-1");

        expect(mockEmailService.sendEmail).toHaveBeenCalledTimes(1);
        const callArgs = mockEmailService.sendEmail.mock.calls[0];
        const att = (
          callArgs[4] as {
            attachments: Array<{
              filename: string;
              method: string;
              content: string;
            }>;
          }
        ).attachments[0];
        const unfolded = att.content.replace(/\r\n /g, "");
        expect(att.filename).toBe("interview-cancel.ics");
        expect(att.method).toBe("CANCEL");
        expect(unfolded).toContain("STATUS:CANCELLED");
        expect(unfolded).toContain("SEQUENCE:2");
        expect(unfolded).toContain("ATTENDEE;");
        expect(unfolded).not.toContain("RSVP=TRUE");
        expect(unfolded).not.toContain("secret-room-xyz");
        expect(unfolded).not.toContain("private-office");
        expect(unfolded).not.toContain("Secret Interviewer");

        // Disabled flow does not send cancellation email
        mockEmailService.sendEmail.mockClear();
        resolveFlowMock.mockResolvedValueOnce(null);
        mockInterviews[0].deletedAt = null;
        await service.remove("intv-1", "org-1", "actor-1");
        expect(mockEmailService.sendEmail).not.toHaveBeenCalled();

        // Past interview does not send cancellation email
        mockEmailService.sendEmail.mockClear();
        resolveFlowMock.mockResolvedValueOnce({
          id: "tpl-ics-cancel",
          type: "INTERVIEW_INVITATION",
          enabled: true,
        });
        mockInterviews[0].deletedAt = null;
        mockInterviews[0].scheduledAt = new Date("2020-01-01T00:00:00.000Z");
        await service.remove("intv-1", "org-1", "actor-1");
        expect(mockEmailService.sendEmail).not.toHaveBeenCalled();
      } finally {
        delete (
          mockEmailService as { resolveFlowTemplate?: typeof resolveFlowMock }
        ).resolveFlowTemplate;
      }
    });

    it("uses the locked in-transaction snapshot for cancellation when a concurrent reschedule occurs", async () => {
      const resolveFlowMock = vi.fn().mockResolvedValue({
        id: "tpl-ics-cancel",
        type: "INTERVIEW_INVITATION",
        enabled: true,
      });
      (
        mockEmailService as { resolveFlowTemplate?: typeof resolveFlowMock }
      ).resolveFlowTemplate = resolveFlowMock;
      const prismaInterview = (
        mockPrismaService as {
          interview: { updateMany: ReturnType<typeof vi.fn> };
        }
      ).interview;
      const origUpdateMany =
        prismaInterview.updateMany.getMockImplementation() as
          ((args: unknown) => Promise<{ count: number }>) | undefined;
      try {
        mockInterviews[0].scheduledAt = new Date("2027-12-01T03:00:00.000Z");
        (mockInterviews[0] as { version?: number }).version = 1;

        prismaInterview.updateMany.mockImplementationOnce(async (args) => {
          // Simulate a reschedule committing right before the delete lock acquires the row
          mockInterviews[0].scheduledAt = new Date("2027-12-05T08:30:00.000Z");
          (mockInterviews[0] as { version?: number }).version = 2;
          return origUpdateMany ? origUpdateMany(args) : { count: 0 };
        });

        await service.remove("intv-1", "org-1", "actor-1");

        expect(mockEmailService.sendEmail).toHaveBeenCalledTimes(1);
        const att = (
          mockEmailService.sendEmail.mock.calls[0][4] as {
            attachments: Array<{ content: string }>;
          }
        ).attachments[0];
        const unfolded = att.content.replace(/\r\n /g, "");
        expect(unfolded).toContain("DTSTART:20271205T083000Z");
        expect(unfolded).toContain("SEQUENCE:2");
      } finally {
        if (origUpdateMany) {
          prismaInterview.updateMany.mockImplementation(origUpdateMany);
        }
        delete (
          mockEmailService as { resolveFlowTemplate?: typeof resolveFlowMock }
        ).resolveFlowTemplate;
      }
    });

    it("escapes HTML in candidateName and jobTitle in both VI and EN cancellation email bodies while preserving raw subject", async () => {
      const resolveFlowMock = vi.fn().mockResolvedValue({
        id: "tpl-ics-cancel",
        type: "INTERVIEW_INVITATION",
        enabled: true,
      });
      (
        mockEmailService as { resolveFlowTemplate?: typeof resolveFlowMock }
      ).resolveFlowTemplate = resolveFlowMock;
      try {
        mockInterviews[0].scheduledAt = new Date("2027-12-01T03:00:00.000Z");
        mockCandidates[0].displayName =
          '<a href="https://evil.example">Confirm</a>';
        mockJobs[0].title = '<img src=x onerror="alert(1)">';
        const nestedApp = mockInterviews[0].application as {
          candidate: MockCandidate;
          job: MockJob;
        };
        nestedApp.candidate.displayName = mockCandidates[0].displayName;
        nestedApp.job.title = mockJobs[0].title;

        // English branch
        mockOrgs[0].defaultLanguage = "en";
        await service.remove("intv-1", "org-1", "actor-1");

        const enDto = mockEmailService.sendEmail.mock.calls[0][0] as {
          subject: string;
          body: string;
        };
        expect(enDto.subject).toContain('<img src=x onerror="alert(1)">');
        expect(enDto.body).not.toContain('<a href="https://evil.example">');
        expect(enDto.body).not.toContain("<img src=x");
        expect(enDto.body).toContain(
          "&lt;a href=&quot;https://evil.example&quot;&gt;Confirm&lt;/a&gt;",
        );
        expect(enDto.body).toContain(
          "&lt;img src=x onerror=&quot;alert(1)&quot;&gt;",
        );

        // Vietnamese branch
        mockEmailService.sendEmail.mockClear();
        mockInterviews[0].deletedAt = null;
        mockOrgs[0].defaultLanguage = "vi";
        await service.remove("intv-1", "org-1", "actor-1");

        const viDto = mockEmailService.sendEmail.mock.calls[0][0] as {
          subject: string;
          body: string;
        };
        expect(viDto.subject).toContain('<img src=x onerror="alert(1)">');
        expect(viDto.body).not.toContain('<a href="https://evil.example">');
        expect(viDto.body).not.toContain("<img src=x");
        expect(viDto.body).toContain(
          "&lt;a href=&quot;https://evil.example&quot;&gt;Confirm&lt;/a&gt;",
        );
        expect(viDto.body).toContain(
          "&lt;img src=x onerror=&quot;alert(1)&quot;&gt;",
        );
      } finally {
        delete (
          mockEmailService as { resolveFlowTemplate?: typeof resolveFlowMock }
        ).resolveFlowTemplate;
      }
    });
  });
});
