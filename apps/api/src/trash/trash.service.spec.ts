import { describe, expect, it, beforeEach, vi } from "vitest";
import {
  APP_ERROR_CODES,
  AUDIT_ACTIONS,
  AUDIT_RESOURCES,
  SOFT_DELETE_RECOVERY_DAYS,
  TRASH_ENTITY_TYPES,
} from "@haihire/shared";
import { TrashService } from "./trash.service";
import {
  createMockTable,
  createMockPrismaService,
  type MockTable,
} from "../test/helpers/prisma-composer-mock";
import type { PrismaService } from "../prisma/prisma.service";
import type { PermissionResolverService } from "../auth/permission-resolver.service";
import type { EventsService } from "../events/events.service";
import type { OrganizationsAuditLogService } from "../organizations/services/organizations-audit-log.service";
import type { ActivitiesService } from "../activities/activities.service";

describe("TrashService", () => {
  const daysAgo = (days: number) =>
    new Date(Date.now() - days * 24 * 60 * 60 * 1000);

  let service: TrashService;
  let orgTable: MockTable<Record<string, unknown>>;
  let userTable: MockTable<Record<string, unknown>>;
  let jobTable: MockTable<Record<string, unknown>>;
  let candidateTable: MockTable<Record<string, unknown>>;
  let applicationTable: MockTable<Record<string, unknown>>;
  let interviewTable: MockTable<Record<string, unknown>>;
  let trackingLinkTable: MockTable<Record<string, unknown>>;
  let pipelineStageTable: MockTable<Record<string, unknown>>;
  let mockPrisma: PrismaService;
  let resolvePermission: ReturnType<typeof vi.fn>;
  let emit: ReturnType<typeof vi.fn>;
  let logOrg: ReturnType<typeof vi.fn>;
  let createActivity: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    orgTable = createMockTable([
      {
        id: "org-1",
        name: "Acme Corp",
        slug: "acme",
        nameDisplayOrder: "FIRST_LAST",
      },
    ]);
    userTable = createMockTable([
      {
        id: "user-admin",
        firstName: "Alice",
        lastName: "Nguyen",
        email: "alice@acme.io",
      },
      {
        id: "user-recruiter",
        firstName: "Bob",
        lastName: "Tran",
        email: "bob@acme.io",
      },
    ]);
    jobTable = createMockTable([
      {
        id: "job-active",
        organizationId: "org-1",
        title: "Backend Engineer",
        department: "Engineering",
        status: "PUBLISHED",
        deletedAt: null,
        deletedById: null,
      },
      {
        id: "job-deleted-5d",
        organizationId: "org-1",
        title: "Frontend Engineer",
        department: "Product",
        status: "PUBLISHED",
        deletedAt: daysAgo(5),
        deletedById: "user-admin",
      },
      {
        id: "job-expired-31d",
        organizationId: "org-1",
        title: "Expired Role",
        department: "Ops",
        status: "CLOSED",
        deletedAt: daysAgo(SOFT_DELETE_RECOVERY_DAYS + 1),
        deletedById: "user-admin",
      },
      {
        id: "job-other-org",
        organizationId: "org-other",
        title: "Other Org Job",
        department: "Sales",
        status: "PUBLISHED",
        deletedAt: daysAgo(2),
        deletedById: "user-admin",
      },
    ]);
    candidateTable = createMockTable([
      {
        id: "cand-active",
        organizationId: "org-1",
        firstName: "Minh",
        lastName: "Le",
        displayName: null,
        email: "minh@example.com",
        deletedAt: null,
        deletedById: null,
      },
      {
        id: "cand-deleted-2d",
        organizationId: "org-1",
        firstName: "Hoa",
        lastName: "Pham",
        displayName: null,
        email: "hoa@example.com",
        deletedAt: daysAgo(2),
        deletedById: "user-recruiter",
      },
      {
        id: "cand-dup-email",
        organizationId: "org-1",
        firstName: "Minh",
        lastName: "Clone",
        displayName: null,
        email: "minh@example.com",
        deletedAt: daysAgo(3),
        deletedById: "user-admin",
      },
    ]);
    applicationTable = createMockTable([
      {
        id: "app-active",
        organizationId: "org-1",
        jobId: "job-active",
        candidateId: "cand-active",
        stage: "SCREENING",
        deletedAt: null,
        deletedById: null,
      },
      {
        id: "app-parent-deleted",
        organizationId: "org-1",
        jobId: "job-deleted-5d",
        candidateId: "cand-active",
        stage: "APPLIED",
        deletedAt: daysAgo(4),
        deletedById: "user-admin",
      },
      {
        id: "app-orphan-ok",
        organizationId: "org-1",
        jobId: "job-active",
        candidateId: "cand-deleted-2d",
        stage: "OFFER",
        deletedAt: daysAgo(1),
        deletedById: "user-recruiter",
      },
      {
        id: "app-dup",
        organizationId: "org-1",
        jobId: "job-active",
        candidateId: "cand-active",
        stage: "REJECTED",
        deletedAt: daysAgo(2),
        deletedById: "user-admin",
      },
    ]);
    interviewTable = createMockTable([
      {
        id: "intv-parent-deleted",
        organizationId: "org-1",
        applicationId: "app-parent-deleted",
        type: "TECHNICAL",
        round: 2,
        format: "MEET",
        interviewer: "Tech Lead",
        scheduledAt: new Date(),
        deletedAt: daysAgo(3),
        deletedById: "user-admin",
      },
      {
        id: "intv-restorable",
        organizationId: "org-1",
        applicationId: "app-active",
        type: "HR_SCREENING",
        round: 1,
        scheduledAt: new Date(),
        deletedAt: daysAgo(29),
        deletedById: "user-recruiter",
      },
    ]);
    trackingLinkTable = createMockTable([
      {
        id: "link-deleted",
        organizationId: "org-1",
        name: "LinkedIn Q4",
        source: "LINKEDIN",
        token: "lnk-q4",
        jobId: "job-active",
        isActive: false,
        deletedAt: daysAgo(6),
        deletedById: "user-admin",
      },
      {
        id: "link-blocked-job",
        organizationId: "org-1",
        name: "Blocked Link",
        source: "INDEED",
        token: "lnk-ind",
        jobId: "job-deleted-5d",
        isActive: false,
        deletedAt: daysAgo(4),
        deletedById: "user-admin",
      },
    ]);

    pipelineStageTable = createMockTable([
      {
        id: "stage-1",
        organizationId: "org-1",
        jobId: "job-active",
        name: "Technical",
        category: "INTERVIEW",
        orderIndex: 2,
      },
    ]);

    mockPrisma = createMockPrismaService({
      organization: orgTable,
      user: userTable,
      job: jobTable,
      candidate: candidateTable,
      application: applicationTable,
      interview: interviewTable,
      trackingLink: trackingLinkTable,
      pipelineStage: pipelineStageTable,
    });
    resolvePermission = vi.fn().mockResolvedValue(true);
    emit = vi.fn();
    logOrg = vi.fn().mockResolvedValue({});
    createActivity = vi.fn().mockResolvedValue({ id: "act-restore-1" });

    service = new TrashService(
      mockPrisma,
      { resolvePermission } as unknown as PermissionResolverService,
      { emit } as unknown as EventsService,
      { logOrg } as unknown as OrganizationsAuditLogService,
      { createActivity } as unknown as ActivitiesService,
    );
  });

  it("filters visible trash items by 30-day window, tenant, and deletedByName", async () => {
    const res = await service.listTrash("org-1", "ADMIN", true);

    expect(res.allowedTypes).toEqual([...TRASH_ENTITY_TYPES]);
    expect(res.items.some((i) => i.id === "job-expired-31d")).toBe(false);
    expect(res.items.some((i) => i.id === "job-other-org")).toBe(false);

    const jobItem = res.items.find((i) => i.id === "job-deleted-5d");
    expect(jobItem).toBeDefined();
    expect(jobItem?.deletedByName).toBe("Alice Nguyen");
    expect(jobItem?.daysRemaining).toBe(25);

    const blockedApp = res.items.find((i) => i.id === "app-parent-deleted");
    expect(blockedApp?.blockedByParent).toEqual({
      type: "job",
      id: "job-deleted-5d",
      label: "Frontend Engineer",
    });

    const blockedIntv = res.items.find((i) => i.id === "intv-parent-deleted");
    expect(blockedIntv?.blockedByParent?.type).toBe("application");
    expect(blockedIntv?.interviewMeta).toEqual({
      type: "TECHNICAL",
      round: 2,
      format: "MEET",
      interviewer: "Tech Lead",
      scheduledAt: expect.any(String),
    });

    expect(res.counts.job).toBe(1);
    expect(res.counts.candidate).toBe(2);
    expect(res.counts.application).toBe(3);
    expect(res.counts.interview).toBe(2);
    expect(res.counts.tracking_link).toBe(2);
  });

  it("restricts trash types by RBAC *:delete permissions", async () => {
    resolvePermission.mockImplementation(
      async (_orgId: string, _role: string, perm: string) =>
        perm === "job:delete" || perm === "candidate:delete",
    );

    const res = await service.listTrash("org-1", "RECRUITER", false);
    expect(res.allowedTypes).toEqual(["job", "candidate"]);
    expect(
      res.items.every(
        (i) => i.entityType === "job" || i.entityType === "candidate",
      ),
    ).toBe(true);

    await expect(
      service.restoreItem(
        "org-1",
        "user-recruiter",
        "RECRUITER",
        false,
        "interview",
        "intv-restorable",
      ),
    ).rejects.toMatchObject({ code: APP_ERROR_CODES.FORBIDDEN });
  });

  it("enforces 30-day recovery deadline on restoreItem", async () => {
    await expect(
      service.restoreItem(
        "org-1",
        "user-admin",
        "ADMIN",
        true,
        "job",
        "job-expired-31d",
      ),
    ).rejects.toMatchObject({ code: APP_ERROR_CODES.RECOVERY_WINDOW_EXPIRED });

    // Day 29 item succeeds
    const res = await service.restoreItem(
      "org-1",
      "user-admin",
      "ADMIN",
      true,
      "interview",
      "intv-restorable",
    );
    expect(res).toEqual({
      success: true,
      entityType: "interview",
      id: "intv-restorable",
    });
    expect(logOrg).toHaveBeenCalledWith(
      "org-1",
      "user-admin",
      AUDIT_ACTIONS.INTERVIEW_RESTORED,
      AUDIT_RESOURCES.INTERVIEW,
      expect.any(Object),
      expect.anything(),
      expect.any(Object),
    );
  });

  it("rejects child restore when parent entity is still soft-deleted", async () => {
    await expect(
      service.restoreItem(
        "org-1",
        "user-admin",
        "ADMIN",
        true,
        "application",
        "app-parent-deleted",
      ),
    ).rejects.toMatchObject({ code: APP_ERROR_CODES.RESTORE_PARENT_DELETED });

    await expect(
      service.restoreItem(
        "org-1",
        "user-admin",
        "ADMIN",
        true,
        "interview",
        "intv-parent-deleted",
      ),
    ).rejects.toMatchObject({ code: APP_ERROR_CODES.RESTORE_PARENT_DELETED });

    await expect(
      service.restoreItem(
        "org-1",
        "user-admin",
        "ADMIN",
        true,
        "tracking_link",
        "link-blocked-job",
      ),
    ).rejects.toMatchObject({ code: APP_ERROR_CODES.RESTORE_PARENT_DELETED });
  });

  it("keeps previously-deleted child apps untouched when parent job is restored", async () => {
    // Also add an active application attached to job-deleted-5d (never soft-deleted itself)
    await applicationTable.create({
      id: "app-child-active",
      organizationId: "org-1",
      jobId: "job-deleted-5d",
      candidateId: "cand-active",
      stage: "APPLIED",
      deletedAt: null,
    });

    const prevChildBefore = applicationTable.store.find(
      (a) => a.id === "app-parent-deleted",
    );
    const prevDeletedAt = prevChildBefore?.deletedAt;
    const prevDeletedById = prevChildBefore?.deletedById;

    await service.restoreItem(
      "org-1",
      "user-admin",
      "ADMIN",
      true,
      "job",
      "job-deleted-5d",
    );

    const restoredJob = jobTable.store.find((j) => j.id === "job-deleted-5d");
    const activeChild = applicationTable.store.find(
      (a) => a.id === "app-child-active",
    );
    const prevDeletedChild = applicationTable.store.find(
      (a) => a.id === "app-parent-deleted",
    );

    expect(restoredJob?.deletedAt).toBeNull();
    expect(activeChild?.deletedAt).toBeNull();
    expect(prevDeletedChild?.deletedAt).toBe(prevDeletedAt);
    expect(prevDeletedChild?.deletedById).toBe(prevDeletedById);
  });

  it("throws 409 conflicts on duplicate active email or application pair on restore", async () => {
    await expect(
      service.restoreItem(
        "org-1",
        "user-admin",
        "ADMIN",
        true,
        "candidate",
        "cand-dup-email",
      ),
    ).rejects.toMatchObject({ code: APP_ERROR_CODES.RESTORE_CONFLICT_EMAIL });

    await expect(
      service.restoreItem(
        "org-1",
        "user-admin",
        "ADMIN",
        true,
        "application",
        "app-dup",
      ),
    ).rejects.toMatchObject({
      code: APP_ERROR_CODES.RESTORE_CONFLICT_APPLICATION,
    });
  });

  it("preserves prior tracking link isActive flag on restore and logs audit action", async () => {
    const res = await service.restoreItem(
      "org-1",
      "user-admin",
      "ADMIN",
      true,
      "tracking_link",
      "link-deleted",
    );
    expect(res.success).toBe(true);
    const link = trackingLinkTable.store.find((l) => l.id === "link-deleted");
    expect(link?.deletedAt).toBeNull();
    expect(link?.deletedById).toBeNull();
    // link-deleted was created with isActive: false -> must remain false on restore
    expect(link?.isActive).toBe(false);
    expect(logOrg).toHaveBeenCalledWith(
      "org-1",
      "user-admin",
      AUDIT_ACTIONS.SOURCING_LINK_RESTORED,
      AUDIT_RESOURCES.SOURCING_LINK,
      expect.any(Object),
      expect.anything(),
      expect.objectContaining({ targetId: "link-deleted" }),
    );
  });

  it("resyncs Application.stage from current pipelineStage.category when restoring a trashed application", async () => {
    await applicationTable.create({
      id: "app-stale-stage",
      organizationId: "org-1",
      jobId: "job-active",
      candidateId: "cand-deleted-2d",
      stage: "SCREENING",
      stageId: "stage-1",
      deletedAt: daysAgo(2),
      deletedById: "user-admin",
    });
    // Ensure candidate parent is active
    const cand = candidateTable.store.find((c) => c.id === "cand-deleted-2d");
    if (cand) cand.deletedAt = null;

    await service.restoreItem(
      "org-1",
      "user-admin",
      "ADMIN",
      true,
      "application",
      "app-stale-stage",
    );

    const restored = applicationTable.store.find(
      (a) => a.id === "app-stale-stage",
    );
    expect(restored?.deletedAt).toBeNull();
    expect(restored?.stage).toBe("INTERVIEW");
  });

  it("locks pipeline stage with FOR SHARE via $queryRaw when available during application restore", async () => {
    await applicationTable.create({
      id: "app-locked-stage",
      organizationId: "org-1",
      jobId: "job-active",
      candidateId: "cand-deleted-2d",
      stage: "SCREENING",
      stageId: "stage-1",
      deletedAt: daysAgo(2),
      deletedById: "user-admin",
    });
    const cand = candidateTable.store.find((c) => c.id === "cand-deleted-2d");
    if (cand) cand.deletedAt = null;

    const queryRawMock = vi.fn().mockResolvedValue([{ category: "OFFER" }]);
    (mockPrisma as unknown as { $queryRaw?: unknown }).$queryRaw = queryRawMock;

    await service.restoreItem(
      "org-1",
      "user-admin",
      "ADMIN",
      true,
      "application",
      "app-locked-stage",
    );

    expect(queryRawMock).toHaveBeenCalledTimes(3);
    const stageCall = queryRawMock.mock.calls.find((call) => {
      const sqlArg = call[0] as { strings?: readonly string[] } | undefined;
      return (sqlArg?.strings?.join(" ") ?? "").includes('"pipeline_stage"');
    });
    expect(stageCall).toBeDefined();
    const sqlArg = stageCall?.[0] as {
      strings?: readonly string[];
      values?: unknown[];
    };
    const sqlText = sqlArg?.strings?.join(" ") ?? "";
    expect(sqlText).toContain("FOR SHARE");
    expect(sqlArg?.values).toContain("stage-1");
    expect(sqlArg?.values).toContain("org-1");

    const restored = applicationTable.store.find(
      (a) => a.id === "app-locked-stage",
    );
    expect(restored?.deletedAt).toBeNull();
    expect(restored?.stage).toBe("OFFER");
  });

  it("rejects stale restore snapshot without emitting events or audit logs", async () => {
    const origFindFirst = jobTable.findFirst;
    const newerDeletedAt = new Date();
    jobTable.findFirst = vi.fn().mockImplementationOnce(async (args) => {
      const snapshot = await origFindFirst(args);
      // Concurrent commit advances deletedAt before restore transaction runs
      const row = jobTable.store.find((j) => j.id === "job-deleted-5d");
      if (row) {
        row.deletedAt = newerDeletedAt;
      }
      return snapshot;
    });
    emit.mockClear();
    logOrg.mockClear();

    await expect(
      service.restoreItem(
        "org-1",
        "user-admin",
        "ADMIN",
        true,
        "job",
        "job-deleted-5d",
      ),
    ).rejects.toMatchObject({ code: APP_ERROR_CODES.JOB_NOT_FOUND });

    const jobAfter = jobTable.store.find((j) => j.id === "job-deleted-5d");
    expect((jobAfter?.deletedAt as Date | undefined)?.getTime()).toBe(
      newerDeletedAt.getTime(),
    );
    expect(emit).not.toHaveBeenCalled();
    expect(logOrg).not.toHaveBeenCalled();
    jobTable.findFirst = origFindFirst;
  });

  it("re-verifies parent active state inside tx on restoreItem and maps tracking_link conflicts / P2002 to 409 (H-05 / H-06)", async () => {
    // 1. Simulate parent job getting deleted after pre-check but before tx body runs during tracking_link restore
    const origJobFindFirst = jobTable.findFirst;
    let jobCalls = 0;
    jobTable.findFirst = vi.fn().mockImplementation(async (args) => {
      jobCalls += 1;
      const res = await origJobFindFirst(args);
      if (jobCalls === 2) {
        return null; // Deleted concurrently before tx locked it
      }
      return res;
    });
    await trackingLinkTable.create({
      id: "link-toctou",
      organizationId: "org-1",
      jobId: "job-active",
      name: "LinkedIn",
      source: "LINKEDIN",
      token: "tok-toctou",
      deletedAt: daysAgo(1),
      deletedById: "user-admin",
    });

    await expect(
      service.restoreItem(
        "org-1",
        "user-admin",
        "ADMIN",
        true,
        "tracking_link",
        "link-toctou",
      ),
    ).rejects.toMatchObject({ code: APP_ERROR_CODES.RESTORE_PARENT_DELETED });
    jobTable.findFirst = origJobFindFirst;

    // 2. Active tracking link with duplicate token rejects pre-update with 409
    await trackingLinkTable.create({
      id: "link-active-dup",
      organizationId: "org-1",
      jobId: "job-active",
      name: "Active Link",
      source: "LINKEDIN",
      token: "shared-tok",
      deletedAt: null,
    });
    await trackingLinkTable.create({
      id: "link-deleted-dup",
      organizationId: "org-1",
      jobId: "job-active",
      name: "Deleted Link",
      source: "LINKEDIN",
      token: "shared-tok",
      deletedAt: daysAgo(1),
      deletedById: "user-admin",
    });
    await expect(
      service.restoreItem(
        "org-1",
        "user-admin",
        "ADMIN",
        true,
        "tracking_link",
        "link-deleted-dup",
      ),
    ).rejects.toMatchObject({ code: APP_ERROR_CODES.VALIDATION_ERROR });

    // 3. Concurrent P2002 on global uq_tracking_link_token_active maps to 409 conflict
    await trackingLinkTable.create({
      id: "link-deleted-p2002",
      organizationId: "org-1",
      jobId: "job-active",
      name: "Deleted Cross-Org Link",
      source: "LINKEDIN",
      token: "cross-org-tok",
      deletedAt: daysAgo(1),
      deletedById: "user-admin",
    });
    vi.spyOn(trackingLinkTable, "updateMany").mockRejectedValueOnce(
      Object.assign(
        new Error("Unique violation on uq_tracking_link_token_active"),
        {
          code: "P2002",
        },
      ),
    );
    await expect(
      service.restoreItem(
        "org-1",
        "user-admin",
        "ADMIN",
        true,
        "tracking_link",
        "link-deleted-p2002",
      ),
    ).rejects.toMatchObject({ code: APP_ERROR_CODES.VALIDATION_ERROR });
  });

  it("paginates listTrash with limit capped at 100 while preserving full entity counts (M-06)", async () => {
    const page1 = await service.listTrash(
      "org-1",
      "ADMIN",
      true,
      "all",
      1,
      500,
    );
    expect(page1.limit).toBe(100);
    expect(page1.page).toBe(1);
    expect(page1.total).toBe(10);

    const sliced = await service.listTrash("org-1", "ADMIN", true, "all", 2, 3);
    expect(sliced.items).toHaveLength(3);
    expect(sliced.limit).toBe(3);
    expect(sliced.page).toBe(2);
    expect(sliced.totalPages).toBe(4);
    expect(sliced.counts.job).toBe(1);
    expect(sliced.counts.application).toBe(3);
  });

  it("grants all trash types when isOwner=true even if resolvePermission returns false (L-05)", async () => {
    resolvePermission.mockResolvedValue(false);
    const res = await service.listTrash("org-1", "MEMBER", true);
    expect(res.allowedTypes).toEqual([...TRASH_ENTITY_TYPES]);

    const spy = vi.spyOn(
      service as unknown as {
        checkPermission: (
          orgId: string,
          role: string,
          isOwner: boolean,
          perm: string,
        ) => Promise<boolean>;
      },
      "checkPermission",
    );
    await (
      service as unknown as {
        checkPermission: (
          orgId: string,
          role: string,
          isOwner: boolean,
          perm: string,
        ) => Promise<boolean>;
      }
    ).checkPermission("org-1", "MEMBER", true, "job:delete");
    expect(spy).toHaveBeenCalledWith("org-1", "MEMBER", true, "job:delete");
  });

  it("supports deterministic timestamp tie-breaking, pages past 1,000 items, and rejects empty FOR SHARE parent locks", async () => {
    // 1. Tie-break stability across identical deletedAt timestamps
    const tiedDate = daysAgo(1);
    await candidateTable.create({
      id: "cand-tie-a",
      organizationId: "org-1",
      firstName: "Tie",
      lastName: "A",
      email: "tie-a@example.com",
      deletedAt: tiedDate,
      deletedById: "user-admin",
    });
    await candidateTable.create({
      id: "cand-tie-b",
      organizationId: "org-1",
      firstName: "Tie",
      lastName: "B",
      email: "tie-b@example.com",
      deletedAt: tiedDate,
      deletedById: "user-admin",
    });
    const pageA = await service.listTrash(
      "org-1",
      "ADMIN",
      true,
      "candidate",
      1,
      1,
    );
    const pageB = await service.listTrash(
      "org-1",
      "ADMIN",
      true,
      "candidate",
      2,
      1,
    );
    expect(pageA.items).toHaveLength(1);
    expect(pageB.items).toHaveLength(1);
    expect(pageA.items[0]?.id).not.toBe(pageB.items[0]?.id);

    // 2. UNION ALL SQL path returns items for page 11 (> 1,000 rows) when $queryRaw is present
    const queryRawMock = vi
      .fn()
      .mockResolvedValueOnce([{ entityType: "candidate", id: "cand-tie-b" }]);
    (mockPrisma as unknown as { $queryRaw?: unknown }).$queryRaw = queryRawMock;
    const sqlPaged = await service.listTrash(
      "org-1",
      "ADMIN",
      true,
      "all",
      11,
      100,
    );
    expect(sqlPaged.items.some((item) => item.id === "cand-tie-b")).toBe(true);
    const unionSql = (
      queryRawMock.mock.calls[0]?.[0] as { strings?: readonly string[] }
    )?.strings?.join(" ");
    expect(unionSql).toContain("UNION ALL");
    expect(unionSql).toContain("LIMIT");
    expect(unionSql).toContain("OFFSET");

    // 3. Empty FOR SHARE lock on restore throws RESTORE_PARENT_DELETED immediately
    await applicationTable.create({
      id: "app-parent-lock-empty",
      organizationId: "org-1",
      jobId: "job-active",
      candidateId: "cand-tie-a",
      stage: "APPLIED",
      deletedAt: daysAgo(1),
      deletedById: "user-admin",
    });
    const activeCand = candidateTable.store.find((c) => c.id === "cand-tie-a");
    if (activeCand) activeCand.deletedAt = null;
    queryRawMock.mockResolvedValueOnce([]);
    await expect(
      service.restoreItem(
        "org-1",
        "user-admin",
        "ADMIN",
        true,
        "application",
        "app-parent-lock-empty",
      ),
    ).rejects.toMatchObject({ code: APP_ERROR_CODES.RESTORE_PARENT_DELETED });
    delete (mockPrisma as unknown as { $queryRaw?: unknown }).$queryRaw;
  });

  it("propagates organization nameDisplayOrder lookup failures during restore instead of persisting a fallback", async () => {
    const orgFindFirstSpy = vi
      .spyOn(mockPrisma.organization, "findFirst")
      .mockRejectedValueOnce(new Error("organization lookup failed"));

    await expect(
      service.restoreItem(
        "org-1",
        "user-admin",
        "ADMIN",
        true,
        "candidate",
        "cand-deleted",
      ),
    ).rejects.toThrow("organization lookup failed");
    orgFindFirstSpy.mockRestore();
  });

  it("records CANDIDATE_RESTORED and APPLICATION_RESTORED activities with actual actor details on restoreItem", async () => {
    await service.restoreItem(
      "org-1",
      "user-recruiter",
      "RECRUITER",
      false,
      "candidate",
      "cand-deleted-2d",
      "Bob Tran",
    );

    expect(createActivity).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: "org-1",
        candidateId: "cand-deleted-2d",
        applicationId: null,
        actorId: "user-recruiter",
        actorName: "Bob Tran",
        actorRole: "RECRUITER",
        metadata: expect.objectContaining({
          action: "CANDIDATE_RESTORED",
          subType: "CANDIDATE_RESTORED",
          candidateName: "Hoa Pham",
        }),
      }),
    );

    createActivity.mockClear();
    await service.restoreItem(
      "org-1",
      "user-admin",
      "ADMIN",
      true,
      "application",
      "app-orphan-ok",
      "Alice Nguyen",
    );

    expect(createActivity).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: "org-1",
        candidateId: "cand-deleted-2d",
        applicationId: "app-orphan-ok",
        actorId: "user-admin",
        actorName: "Alice Nguyen",
        actorRole: "ADMIN",
        metadata: expect.objectContaining({
          action: "APPLICATION_RESTORED",
          subType: "APPLICATION_RESTORED",
          applicationId: "app-orphan-ok",
          jobTitle: "Backend Engineer",
        }),
      }),
    );
  });
});
