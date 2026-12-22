import { describe, expect, it, beforeEach, vi } from "vitest";
import type { Queue } from "bullmq";
import {
  APP_ERROR_CODES,
  AUDIT_ACTIONS,
  AUDIT_RESOURCES,
  SOFT_DELETE_RECOVERY_DAYS,
} from "@haihire/shared";
import { TrashPurgeService } from "./trash-purge.service";
import {
  createMockTable,
  createMockPrismaService,
  type MockTable,
} from "../test/helpers/prisma-composer-mock";
import type { PrismaService } from "../prisma/prisma.service";
import type { OrganizationsAuditLogService } from "../organizations/services/organizations-audit-log.service";
import type { EventsService } from "../events/events.service";
import type { MinioService } from "../minio/minio.service";
import type { OrphanCleanupJobData } from "../applications/orphan-cleanup.processor";

describe("TrashPurgeService", () => {
  const daysAgo = (days: number) =>
    new Date(Date.now() - days * 24 * 60 * 60 * 1000);

  let orgTable: MockTable<Record<string, unknown>>;
  let jobTable: MockTable<Record<string, unknown>>;
  let candidateTable: MockTable<Record<string, unknown>>;
  let candidateDocumentTable: MockTable<Record<string, unknown>>;
  let applicationTable: MockTable<Record<string, unknown>>;
  let interviewTable: MockTable<Record<string, unknown>>;
  let trackingLinkTable: MockTable<Record<string, unknown>>;
  let emailLogTable: MockTable<Record<string, unknown>>;
  let activityLogTable: MockTable<Record<string, unknown>>;
  let orgAuditLogTable: MockTable<Record<string, unknown>>;
  let platformAuditLogTable: MockTable<Record<string, unknown>>;

  let mockPrisma: PrismaService;
  let logOrg: ReturnType<typeof vi.fn>;
  let emit: ReturnType<typeof vi.fn>;
  let deleteTenantPrefix: ReturnType<typeof vi.fn>;
  let deleteFile: ReturnType<typeof vi.fn>;
  let queueAdd: ReturnType<typeof vi.fn>;
  let service: TrashPurgeService;

  beforeEach(() => {
    orgTable = createMockTable([
      {
        id: "org-1",
        name: "Acme Corp",
        slug: "acme",
        ownerId: "user-owner",
        rejectedApplicationRetentionDays: 30,
        deletedAt: null,
      },
      {
        id: "org-expired",
        name: "Old Org",
        slug: "old-org",
        ownerId: "user-owner",
        rejectedApplicationRetentionDays: 30,
        deletedAt: daysAgo(SOFT_DELETE_RECOVERY_DAYS + 2),
      },
    ]);
    jobTable = createMockTable([
      {
        id: "job-active",
        organizationId: "org-1",
        title: "Senior Engineer",
        deletedAt: null,
      },
      {
        id: "job-trashed",
        organizationId: "org-1",
        title: "Recent Trash Job",
        deletedAt: daysAgo(2),
      },
      {
        id: "job-expired",
        organizationId: "org-1",
        title: "Expired Trash Job",
        deletedAt: daysAgo(SOFT_DELETE_RECOVERY_DAYS + 3),
      },
    ]);
    candidateTable = createMockTable([
      {
        id: "cand-orphan",
        organizationId: "org-1",
        firstName: "Linh",
        lastName: "Tran",
        email: "linh@example.com",
        resumeUrl: "tenants/org-1/resumes/linh-only.pdf",
        deletedAt: null,
      },
      {
        id: "cand-multi-app",
        organizationId: "org-1",
        firstName: "Minh",
        lastName: "Le",
        email: "minh@example.com",
        resumeUrl: "tenants/org-1/resumes/shared.pdf",
        deletedAt: null,
      },
      {
        id: "cand-expired",
        organizationId: "org-1",
        firstName: "Old",
        lastName: "Candidate",
        email: "old@example.com",
        resumeUrl: "tenants/org-1/resumes/old-cand.pdf",
        deletedAt: daysAgo(SOFT_DELETE_RECOVERY_DAYS + 5),
      },
    ]);
    candidateDocumentTable = createMockTable([
      {
        id: "doc-old",
        organizationId: "org-1",
        candidateId: "cand-expired",
        url: "tenants/org-1/docs/old-doc.pdf",
      },
    ]);
    applicationTable = createMockTable([
      {
        id: "app-rejected-expired",
        organizationId: "org-1",
        jobId: "job-active",
        candidateId: "cand-orphan",
        stage: "REJECTED",
        talentPoolConsent: false,
        rejectedAt: daysAgo(45),
        updatedAt: daysAgo(45),
        resumeUrl: "tenants/org-1/resumes/linh-only.pdf",
        screeningAnswers: null,
        deletedAt: null,
      },
      {
        id: "app-rejected-null-date",
        organizationId: "org-1",
        jobId: "job-active",
        candidateId: "cand-multi-app",
        stage: "REJECTED",
        talentPoolConsent: false,
        rejectedAt: null,
        updatedAt: daysAgo(40),
        resumeUrl: "tenants/org-1/resumes/shared.pdf",
        screeningAnswers: null,
        deletedAt: null,
      },
      {
        id: "app-active-shared",
        organizationId: "org-1",
        jobId: "job-active",
        candidateId: "cand-multi-app",
        stage: "INTERVIEW",
        talentPoolConsent: false,
        rejectedAt: null,
        updatedAt: daysAgo(5),
        resumeUrl: "tenants/org-1/resumes/shared.pdf",
        screeningAnswers: null,
        deletedAt: null,
      },
      {
        id: "app-rejected-consented",
        organizationId: "org-1",
        jobId: "job-active",
        candidateId: "cand-multi-app",
        stage: "REJECTED",
        talentPoolConsent: true,
        rejectedAt: daysAgo(90),
        updatedAt: daysAgo(90),
        resumeUrl: null,
        screeningAnswers: null,
        deletedAt: null,
      },
      {
        id: "app-trashed-recent",
        organizationId: "org-1",
        jobId: "job-active",
        candidateId: "cand-multi-app",
        stage: "APPLIED",
        talentPoolConsent: false,
        rejectedAt: null,
        updatedAt: daysAgo(1),
        resumeUrl: "tenants/org-1/resumes/recent-trash.pdf",
        screeningAnswers: null,
        deletedAt: daysAgo(1),
      },
      {
        id: "app-expired-job-child",
        organizationId: "org-1",
        jobId: "job-expired",
        candidateId: "cand-multi-app",
        stage: "SCREENING",
        talentPoolConsent: false,
        rejectedAt: null,
        updatedAt: daysAgo(35),
        resumeUrl: "tenants/org-1/resumes/expired-job-child.pdf",
        screeningAnswers: null,
        deletedAt: daysAgo(35),
      },
    ]);
    interviewTable = createMockTable([
      {
        id: "intv-for-rejected",
        organizationId: "org-1",
        applicationId: "app-rejected-expired",
        interviewer: "Alice",
        round: 1,
        deletedAt: null,
      },
      {
        id: "intv-expired",
        organizationId: "org-1",
        applicationId: "app-active-shared",
        interviewer: "Bob",
        round: 2,
        deletedAt: daysAgo(SOFT_DELETE_RECOVERY_DAYS + 1),
      },
    ]);
    trackingLinkTable = createMockTable([
      {
        id: "link-active",
        organizationId: "org-1",
        name: "LinkedIn Active",
        deletedAt: null,
      },
      {
        id: "link-expired",
        organizationId: "org-1",
        name: "Expired Link",
        deletedAt: daysAgo(SOFT_DELETE_RECOVERY_DAYS + 4),
      },
    ]);
    emailLogTable = createMockTable([
      {
        id: "email-rejected",
        organizationId: "org-1",
        applicationId: "app-rejected-expired",
        candidateId: "cand-orphan",
        recipientEmail: "linh@example.com",
        recipientName: "Linh Tran",
        body: "We regret to inform you...",
      },
      {
        id: "email-trashed-recent",
        organizationId: "org-1",
        applicationId: "app-trashed-recent",
        candidateId: "cand-multi-app",
        recipientEmail: "minh@example.com",
        recipientName: "Minh Le",
        body: "Application received",
      },
      {
        id: "email-expired-org",
        organizationId: "org-expired",
        applicationId: null,
        candidateId: null,
        recipientEmail: "x@old.com",
        recipientName: "Old User",
        body: "Old email",
      },
    ]);
    activityLogTable = createMockTable([
      {
        id: "act-rejected",
        organizationId: "org-1",
        applicationId: "app-rejected-expired",
        candidateId: "cand-orphan",
      },
      {
        id: "act-trashed-recent",
        organizationId: "org-1",
        applicationId: "app-trashed-recent",
        candidateId: "cand-multi-app",
      },
      {
        id: "act-expired-org",
        organizationId: "org-expired",
        applicationId: null,
        candidateId: null,
      },
    ]);
    orgAuditLogTable = createMockTable([
      {
        id: "audit-expired-org",
        organizationId: "org-expired",
        action: "ORG_CREATED",
      },
    ]);
    platformAuditLogTable = createMockTable([]);

    mockPrisma = createMockPrismaService({
      organization: orgTable,
      job: jobTable,
      candidate: candidateTable,
      candidateDocument: candidateDocumentTable,
      application: applicationTable,
      interview: interviewTable,
      trackingLink: trackingLinkTable,
      emailLog: emailLogTable,
      activityLog: activityLogTable,
      organizationAuditLog: orgAuditLogTable,
      platformAuditLog: platformAuditLogTable,
    }) as unknown as PrismaService;

    logOrg = vi.fn().mockResolvedValue({});
    emit = vi.fn();
    deleteTenantPrefix = vi.fn().mockResolvedValue(undefined);
    deleteFile = vi.fn().mockResolvedValue(undefined);
    queueAdd = vi.fn().mockResolvedValue({ id: "job-q-1" });

    service = new TrashPurgeService(
      mockPrisma,
      { logOrg } as unknown as OrganizationsAuditLogService,
      { emit } as unknown as EventsService,
      {
        getBucketName: () => "haihire-resumes",
        deleteTenantPrefix,
        deleteFile,
      } as unknown as MinioService,
      { add: queueAdd } as unknown as Queue<OrphanCleanupJobData>,
    );
  });

  it("runScheduledPermanentPurgeSweep purges expired rejected apps (with rejectedAt null fallback), prunes orphan candidates only, and keeps jobs/links/consented apps intact", async () => {
    const result = await service.runScheduledPermanentPurgeSweep();

    expect(result.scannedOrgs).toBe(1);
    expect(result.rejectedApplicationsPurged).toBe(2);
    expect(result.orphanCandidatesPurged).toBe(1);
    expect(result.expiredOrganizationsPurged).toBe(1);

    // Rejected non-consenting apps gone (including rejectedAt: null fallback via updatedAt)
    expect(
      applicationTable.store.find((a) => a.id === "app-rejected-expired"),
    ).toBeUndefined();
    expect(
      applicationTable.store.find((a) => a.id === "app-rejected-null-date"),
    ).toBeUndefined();

    // Consented rejected app and active app preserved
    expect(
      applicationTable.store.find((a) => a.id === "app-rejected-consented"),
    ).toBeDefined();
    expect(
      applicationTable.store.find((a) => a.id === "app-active-shared"),
    ).toBeDefined();

    // Orphan candidate pruned; candidate with remaining apps kept
    expect(
      candidateTable.store.find((c) => c.id === "cand-orphan"),
    ).toBeUndefined();
    expect(
      candidateTable.store.find((c) => c.id === "cand-multi-app"),
    ).toBeDefined();

    // Active Job and TrackingLink are never purged by Scope A
    expect(jobTable.store.find((j) => j.id === "job-active")).toBeDefined();
    expect(
      trackingLinkTable.store.find((l) => l.id === "link-active"),
    ).toBeDefined();

    // Expired 30d trash records purged
    expect(
      interviewTable.store.find((i) => i.id === "intv-expired"),
    ).toBeUndefined();
    expect(
      trackingLinkTable.store.find((l) => l.id === "link-expired"),
    ).toBeUndefined();
    expect(
      candidateTable.store.find((c) => c.id === "cand-expired"),
    ).toBeUndefined();
    expect(jobTable.store.find((j) => j.id === "job-expired")).toBeUndefined();
    expect(
      applicationTable.store.find((a) => a.id === "app-expired-job-child"),
    ).toBeUndefined();

    // Recent trash kept
    expect(jobTable.store.find((j) => j.id === "job-trashed")).toBeDefined();

    // EmailLog PII redacted & ActivityLog deleted for purged rejected app
    const redactedEmail = emailLogTable.store.find(
      (e) => e.id === "email-rejected",
    );
    expect(redactedEmail?.recipientEmail).toBe("[REDACTED]");
    expect(redactedEmail?.recipientName).toBe("[REDACTED]");
    expect(redactedEmail?.body).toBe("[REDACTED]");
    expect(
      activityLogTable.store.find((a) => a.id === "act-rejected"),
    ).toBeUndefined();

    // Expired org: Restrict tables removed, zero-PII PlatformAuditLog written, S3 prefix deleted
    expect(orgTable.store.find((o) => o.id === "org-expired")).toBeUndefined();
    expect(
      emailLogTable.store.find((e) => e.id === "email-expired-org"),
    ).toBeUndefined();
    expect(
      activityLogTable.store.find((a) => a.id === "act-expired-org"),
    ).toBeUndefined();
    expect(
      orgAuditLogTable.store.find((a) => a.id === "audit-expired-org"),
    ).toBeUndefined();
    expect(platformAuditLogTable.store).toHaveLength(1);
    expect(platformAuditLogTable.store[0]).toMatchObject({
      organizationId: "org-expired",
      actorId: "SYSTEM",
      action: AUDIT_ACTIONS.ORG_PERMANENTLY_DELETED,
      resource: AUDIT_RESOURCES.ORGANIZATION,
    });
    expect(deleteTenantPrefix).toHaveBeenCalledWith("org-expired");

    // Shared CV is NOT queued for deletion while app-active-shared still references it
    const queuedKeys = queueAdd.mock.calls.map(
      (call) => (call[1] as OrphanCleanupJobData).objectName,
    );
    expect(queuedKeys).toContain("tenants/org-1/resumes/linh-only.pdf");
    expect(queuedKeys).toContain("tenants/org-1/resumes/old-cand.pdf");
    expect(queuedKeys).toContain("tenants/org-1/docs/old-doc.pdf");
    expect(queuedKeys).toContain("tenants/org-1/resumes/expired-job-child.pdf");
    expect(queuedKeys).not.toContain("tenants/org-1/resumes/shared.pdf");
  });

  it("enforces OWNER/ADMIN RBAC and rejects invalid entity types on permanentlyDeleteTrashItem", async () => {
    await expect(
      service.permanentlyDeleteTrashItem(
        "org-1",
        "user-recruiter",
        "RECRUITER",
        false,
        "application",
        "app-trashed-recent",
      ),
    ).rejects.toMatchObject({ code: APP_ERROR_CODES.ORG_FORBIDDEN_ACTION });

    await expect(
      service.permanentlyDeleteTrashItem(
        "org-1",
        "user-owner",
        "ADMIN",
        true,
        "organization",
        "org-expired",
      ),
    ).rejects.toMatchObject({ code: APP_ERROR_CODES.VALIDATION_ERROR });
  });

  it("allows immediate manual permanent delete within 30 days, redacts EmailLog, deletes ActivityLog, queues S3, and logs audit", async () => {
    const res = await service.permanentlyDeleteTrashItem(
      "org-1",
      "user-admin",
      "ADMIN",
      false,
      "application",
      "app-trashed-recent",
    );

    expect(res).toEqual({
      success: true,
      entityType: "application",
      id: "app-trashed-recent",
    });
    expect(
      applicationTable.store.find((a) => a.id === "app-trashed-recent"),
    ).toBeUndefined();

    const email = emailLogTable.store.find(
      (e) => e.id === "email-trashed-recent",
    );
    expect(email?.recipientEmail).toBe("[REDACTED]");
    expect(email?.body).toBe("[REDACTED]");
    expect(
      activityLogTable.store.find((a) => a.id === "act-trashed-recent"),
    ).toBeUndefined();

    expect(queueAdd).toHaveBeenCalledWith(
      "cleanup",
      expect.objectContaining({
        objectName: "tenants/org-1/resumes/recent-trash.pdf",
        organizationId: "org-1",
        reason: "manual-trash-permanent-delete:application",
      }),
      expect.any(Object),
    );
    expect(logOrg).toHaveBeenCalledWith(
      "org-1",
      "user-admin",
      AUDIT_ACTIONS.APPLICATION_PERMANENTLY_DELETED,
      AUDIT_RESOURCES.APPLICATION,
      { entityType: "application", permanentlyDeleted: true },
      undefined,
      expect.objectContaining({ targetId: "app-trashed-recent" }),
    );
    expect(emit).toHaveBeenCalledWith({
      type: "APPLICATIONS_CHANGED",
      organizationId: "org-1",
    });
  });

  it("fails closed and skips S3 deletion when screeningAnswers reference scan errors", async () => {
    vi.spyOn(mockPrisma.application, "findMany").mockImplementation((async (
      args: { where?: { screeningAnswers?: unknown } } | undefined,
    ) => {
      if (args?.where?.screeningAnswers) {
        throw new Error("DB timeout");
      }
      return applicationTable.store;
    }) as never);

    await service.permanentlyDeleteTrashItem(
      "org-1",
      "user-owner",
      "ADMIN",
      true,
      "application",
      "app-trashed-recent",
    );

    expect(queueAdd).not.toHaveBeenCalled();
    expect(deleteFile).not.toHaveBeenCalled();
  });
});
