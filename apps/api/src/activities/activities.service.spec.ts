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
      type: "STAGE_CHANGED",
      title: "Stage changed",
      description: "Moved to interview",
      actorName: "John",
      metadata: { fromStage: "APPLIED", toStage: "INTERVIEW" },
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
      fromStage: "APPLIED",
      toStage: "INTERVIEW",
    });
  });

  it("filters out legacy noisy NOTE_ADDED logs (PII_READ, DOCUMENT_DOWNLOADED, plain notes) while keeping APPLICATION_DELETED", async () => {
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

    const candidateResult = await service.findByCandidate(
      "cand-1",
      "org-1",
      {},
      "org-1",
    );
    expect(candidateResult.total).toBe(2);
    expect(candidateResult.data.map((item) => item.title)).toEqual([
      "Stage Changed",
      "Application Removed: Frontend Engineer",
    ]);

    const appResult = await service.findByApplication(
      "app-1",
      "org-1",
      {},
      "org-1",
    );
    expect(appResult.total).toBe(1);
    expect(appResult.data[0].title).toBe("Stage Changed");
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
});
