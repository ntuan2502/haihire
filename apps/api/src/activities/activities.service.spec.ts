import { describe, expect, it, vi, beforeEach } from "vitest";
import { ActivitiesService } from "./activities.service";

describe("ActivitiesService", () => {
  let service: ActivitiesService;
  let mockPrismaService: unknown;
  const inMemoryActivities: Array<Record<string, unknown>> = [];

  function matchesWhere(
    activity: Record<string, unknown>,
    where: Record<string, unknown>,
  ): boolean {
    if (where.candidateId && activity.candidateId !== where.candidateId) {
      return false;
    }
    if (where.applicationId && activity.applicationId !== where.applicationId) {
      return false;
    }
    if (
      where.organizationId &&
      activity.organizationId !== where.organizationId
    ) {
      return false;
    }
    if (Array.isArray(where.OR)) {
      return where.OR.some((clause) => {
        const rule = clause as Record<string, unknown>;
        const typeRule = rule.type as string | { not?: string } | undefined;
        if (
          typeRule &&
          typeof typeRule === "object" &&
          typeRule.not !== undefined &&
          activity.type === typeRule.not
        ) {
          return false;
        }
        if (typeof typeRule === "string" && activity.type !== typeRule) {
          return false;
        }
        if (
          Object.prototype.hasOwnProperty.call(rule, "applicationId") &&
          rule.applicationId === null &&
          activity.applicationId !== null &&
          activity.applicationId !== undefined
        ) {
          return false;
        }
        const metaRule = rule.metadata as
          { path?: string[]; equals?: unknown } | undefined;
        if (metaRule?.path?.[0] === "action") {
          const metaObj =
            activity.metadata && typeof activity.metadata === "object"
              ? (activity.metadata as Record<string, unknown>)
              : null;
          if (!metaObj || metaObj.action !== metaRule.equals) {
            return false;
          }
        }
        return true;
      });
    }
    return true;
  }

  beforeEach(() => {
    inMemoryActivities.length = 0;

    mockPrismaService = {
      activityLog: {
        create: vi
          .fn()
          .mockImplementation(
            async ({ data }: { data: Record<string, unknown> }) => {
              inMemoryActivities.push(data);
              return data;
            },
          ),
        count: vi
          .fn()
          .mockImplementation(
            async ({ where }: { where: Record<string, unknown> }) => {
              return inMemoryActivities.filter((a) => matchesWhere(a, where))
                .length;
            },
          ),
        findMany: vi
          .fn()
          .mockImplementation(
            async ({
              where,
              skip = 0,
              take = 20,
            }: {
              where: Record<string, unknown>;
              skip?: number;
              take?: number;
            }) => {
              return inMemoryActivities
                .filter((a) => matchesWhere(a, where))
                .slice(skip, skip + take);
            },
          ),
      },
    };

    service = new ActivitiesService(mockPrismaService as never);
  });

  it("should create activity log and store JSON metadata", async () => {
    const activity = await service.createActivity({
      organizationId: "org-1",
      candidateId: "cand-1",
      type: "STAGE_CHANGED",
      title: "Stage changed",
      description: "Candidate moved to Interview stage",
      actorName: "John Recruiter",
      metadata: { fromStage: "APPLIED", toStage: "INTERVIEW" },
    });

    expect(activity).toBeDefined();
    expect(activity.organizationId).toBe("org-1");
    expect(activity.metadata).toEqual({
      fromStage: "APPLIED",
      toStage: "INTERVIEW",
    });
  });

  it("should paginate milestone activities and parse JSON metadata safely", async () => {
    await service.createActivity({
      organizationId: "org-1",
      candidateId: "cand-1",
      type: "NOTE_ADDED",
      title: "Candidate Profile Updated",
      description: "Updated fields: phone",
      actorName: "John",
      metadata: {
        action: "CANDIDATE_UPDATED",
        subType: "CANDIDATE_UPDATED",
        changedFields: ["phone"],
      },
    });

    const result = await service.findByCandidate(
      "cand-1",
      "org-1",
      { page: 1, limit: 10 },
      "org-1",
    );

    expect(result.data).toHaveLength(1);
    expect(result.total).toBe(1);
    expect(result.data[0].metadata).toEqual({
      action: "CANDIDATE_UPDATED",
      subType: "CANDIDATE_UPDATED",
      changedFields: ["phone"],
    });
  });

  it("scopes findByCandidate to candidate lifecycle & application boundary events while findByApplication keeps application workflow events", async () => {
    await service.createActivity({
      organizationId: "org-1",
      candidateId: "cand-1",
      applicationId: null,
      type: "NOTE_ADDED",
      title: "Candidate Profile Created",
      description: "Profile created",
      actorName: "John",
      metadata: { action: "CANDIDATE_CREATED", subType: "CANDIDATE_CREATED" },
    });
    await service.createActivity({
      organizationId: "org-1",
      candidateId: "cand-1",
      applicationId: null,
      type: "NOTE_ADDED",
      title: "Candidate Profile Updated",
      description: "Updated fields: phone",
      actorName: "John",
      metadata: {
        action: "CANDIDATE_UPDATED",
        subType: "CANDIDATE_UPDATED",
        changedFields: ["phone"],
      },
    });
    await service.createActivity({
      organizationId: "org-1",
      candidateId: "cand-1",
      applicationId: null,
      type: "NOTE_ADDED",
      title: "Document Uploaded",
      description: "Uploaded CV",
      actorName: "John",
      metadata: {
        action: "CANDIDATE_DOCUMENT_UPLOADED",
        subType: "CANDIDATE_DOCUMENT_UPLOADED",
      },
    });
    await service.createActivity({
      organizationId: "org-1",
      candidateId: "cand-1",
      applicationId: "app-1",
      type: "APPLIED",
      title: "Application Submitted",
      description: "Applied for Frontend Engineer",
      actorName: "John",
    });
    await service.createActivity({
      organizationId: "org-1",
      candidateId: "cand-1",
      applicationId: "app-1",
      type: "NOTE_ADDED",
      title: "Candidate Profile Accessed",
      description: "Profile viewed",
      actorName: "John",
      metadata: { action: "VIEW_PROFILE", accessType: "PII_READ" },
    });
    await service.createActivity({
      organizationId: "org-1",
      candidateId: "cand-1",
      applicationId: "app-1",
      type: "NOTE_ADDED",
      title: "Document Downloaded",
      description: "Resume downloaded",
      actorName: "John",
      metadata: { action: "DOWNLOAD_DOCUMENT", subType: "DOCUMENT_DOWNLOADED" },
    });
    await service.createActivity({
      organizationId: "org-1",
      candidateId: "cand-1",
      applicationId: "app-1",
      type: "NOTE_ADDED",
      title: "Candidate Note Added",
      description: "Duplicated note",
      actorName: "John",
    });
    await service.createActivity({
      organizationId: "org-1",
      candidateId: "cand-1",
      applicationId: "app-1",
      type: "STAGE_CHANGED",
      title: "Stage Changed",
      description: "Moved stage",
      actorName: "John",
    });
    await service.createActivity({
      organizationId: "org-1",
      candidateId: "cand-1",
      type: "NOTE_ADDED",
      title: "Application Removed: Frontend Engineer",
      description: "Removed app",
      actorName: "Admin",
      metadata: {
        action: "APPLICATION_DELETED",
        jobTitle: "Frontend Engineer",
      },
    });
    await service.createActivity({
      organizationId: "org-1",
      candidateId: "cand-1",
      applicationId: "app-1",
      type: "NOTE_ADDED",
      title: "Application Restored: Frontend Engineer",
      description: "Restored app",
      actorName: "Admin",
      metadata: {
        action: "APPLICATION_RESTORED",
        jobTitle: "Frontend Engineer",
      },
    });
    await service.createActivity({
      organizationId: "org-1",
      candidateId: "cand-1",
      applicationId: null,
      type: "NOTE_ADDED",
      title: "Candidate Profile Restored",
      description: "Restored candidate",
      actorName: "Admin",
      metadata: {
        action: "CANDIDATE_RESTORED",
        candidateName: "Nguyen Van A",
      },
    });

    const candidateResult = await service.findByCandidate(
      "cand-1",
      "org-1",
      {},
      "org-1",
    );
    expect(candidateResult.total).toBe(7);
    expect(candidateResult.data.map((item) => item.title)).toEqual([
      "Candidate Profile Created",
      "Candidate Profile Updated",
      "Document Uploaded",
      "Application Submitted",
      "Application Removed: Frontend Engineer",
      "Application Restored: Frontend Engineer",
      "Candidate Profile Restored",
    ]);

    const appResult = await service.findByApplication(
      "app-1",
      "org-1",
      {},
      "org-1",
    );
    expect(appResult.total).toBe(3);
    expect(appResult.data.map((item) => item.title)).toEqual([
      "Application Submitted",
      "Stage Changed",
      "Application Restored: Frontend Engineer",
    ]);
  });

  it("caps pagination limit at 100 and rejects soft-deleted candidate or application targets (M-06 / M-09)", async () => {
    const capped = await service.findByCandidate(
      "cand-1",
      "org-1",
      { page: 1, limit: 500 },
      "org-1",
    );
    expect(capped.limit).toBe(100);

    const appCapped = await service.findByApplication(
      "app-1",
      "org-1",
      { page: 1, limit: 999 },
      "org-1",
    );
    expect(appCapped.limit).toBe(100);

    const scopedPrisma = {
      ...(mockPrismaService as Record<string, unknown>),
      candidate: { findFirst: vi.fn().mockResolvedValue(null) },
      application: { findFirst: vi.fn().mockResolvedValue(null) },
    };
    const strictService = new ActivitiesService(scopedPrisma as never);

    await expect(
      strictService.findByCandidate("cand-deleted", "org-1", {}, "org-1"),
    ).rejects.toThrow("Candidate with ID cand-deleted not found");
    await expect(
      strictService.findByApplication("app-deleted", "org-1", {}, "org-1"),
    ).rejects.toThrow("Application with ID app-deleted not found");
  });

  it("includes direct candidate EMAIL_SENT (applicationId: null) and excludes application-scoped emails in candidate timeline", async () => {
    await service.createActivity({
      organizationId: "org-1",
      candidateId: "cand-1",
      applicationId: null,
      type: "EMAIL_SENT",
      title: "Direct Email",
      description: "Sent directly to candidate",
      actorName: "Recruiter",
    });
    await service.createActivity({
      organizationId: "org-1",
      candidateId: "cand-1",
      applicationId: "app-1",
      type: "EMAIL_SENT",
      title: "Application Email",
      description: "Sent for application",
      actorName: "Recruiter",
    });

    const result = await service.findByCandidate(
      "cand-1",
      "org-1",
      { page: 1, limit: 20 },
      "org-1",
    );
    expect(result.data.map((item) => item.title)).toEqual(["Direct Email"]);
  });
});
