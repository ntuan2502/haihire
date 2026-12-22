import { Inject, Injectable, Logger, Optional } from "@nestjs/common";
import { InjectQueue } from "@nestjs/bullmq";
import type { Queue } from "bullmq";
import crypto from "node:crypto";
import {
  APP_ERROR_CODES,
  AUDIT_ACTIONS,
  AUDIT_RESOURCES,
  getSoftDeleteRecoveryCutoff,
  REJECTED_APPLICATION_RETENTION_DEFAULT_DAYS,
  REJECTED_APPLICATION_RETENTION_MIN_DAYS,
  Role,
  TRASH_ENTITY_TYPES,
  type PermanentDeleteTrashResult,
  type TrashEntityType,
} from "@haihire/shared";
import {
  ORPHAN_CLEANUP_QUEUE,
  type OrphanCleanupJobData,
} from "../applications/orphan-cleanup.processor";
import {
  AppBadRequestException,
  AppForbiddenException,
  AppNotFoundException,
} from "../common/app-exception";
import { toInstant } from "../common/date.util";
import { EventsService } from "../events/events.service";
import { MinioService } from "../minio/minio.service";
import { OrganizationsAuditLogService } from "../organizations/services/organizations-audit-log.service";
import {
  PrismaService,
  runInTransaction,
  runWithSystemRlsBypass,
  runWithTenantRls,
} from "../prisma/prisma.service";
import {
  DAY_MS,
  dereferenceS3ObjectsSafely,
  purgeApplicationUnit,
  purgeCandidateRecords,
  TRASH_DELETE_AUDIT_ACTION,
  TRASH_DELETE_AUDIT_RESOURCE,
  TRASH_DELETE_EVENT_MAP,
  TRASH_PURGE_BATCH_SIZE,
  type PermanentPurgeSweepResult,
} from "./trash-purge-helpers";

export type { PermanentPurgeSweepResult };

@Injectable()
export class TrashPurgeService {
  private readonly logger = new Logger(TrashPurgeService.name);

  constructor(
    @Inject(PrismaService)
    private readonly prisma: PrismaService,
    @Optional()
    @Inject(OrganizationsAuditLogService)
    private readonly auditLog?: OrganizationsAuditLogService,
    @Optional()
    @Inject(EventsService)
    private readonly eventsService?: EventsService,
    @Optional()
    @Inject(MinioService)
    private readonly minioService?: MinioService,
    @Optional()
    @InjectQueue(ORPHAN_CLEANUP_QUEUE)
    private readonly orphanCleanupQueue?: Queue<OrphanCleanupJobData>,
  ) {}

  private getBucketName(): string {
    return typeof this.minioService?.getBucketName === "function"
      ? this.minioService.getBucketName()
      : process.env.MINIO_BUCKET_NAME?.trim() || "haihire-resumes";
  }

  private getSystemBypassRunner() {
    return typeof this.prisma.withSystemRlsBypass === "function"
      ? <T>(fn: (db: PrismaService) => Promise<T>) =>
          runWithSystemRlsBypass(this.prisma, fn)
      : <T>(fn: (db: PrismaService) => Promise<T>) => fn(this.prisma);
  }

  private async drainIdBatches(
    fetchBatch: (lastId?: string) => Promise<Array<{ id: string }>>,
    onBatch: (batch: Array<{ id: string }>) => Promise<void>,
  ): Promise<void> {
    let lastId: string | undefined;
    while (true) {
      const batch = await fetchBatch(lastId);
      if (batch.length === 0) break;
      await onBatch(batch);
      if (batch.length < TRASH_PURGE_BATCH_SIZE) break;
      const nextLastId = batch[batch.length - 1]?.id;
      if (!nextLastId || nextLastId === lastId) break;
      lastId = nextLastId;
    }
  }

  async purgeOrganizationPermanently(
    orgId: string,
    actorId: string,
    reason: string,
    txOverride?: PrismaService,
    expectedDeletedBefore?: Date,
  ): Promise<boolean> {
    const executeDelete = async (tx: PrismaService): Promise<boolean> => {
      if (typeof (tx as { $queryRaw?: unknown }).$queryRaw === "function") {
        await tx.$queryRaw`SELECT "id" FROM "organization" WHERE "id" = ${orgId} FOR UPDATE`;
      }
      if (expectedDeletedBefore) {
        const stillExpired = await tx.organization.findFirst({
          where: {
            id: orgId,
            deletedAt: { lt: expectedDeletedBefore },
          },
          select: { id: true },
        });
        if (!stillExpired) {
          return false;
        }
      }
      if (typeof tx.emailLog?.deleteMany === "function") {
        await tx.emailLog.deleteMany({ where: { organizationId: orgId } });
      }
      if (typeof tx.activityLog?.deleteMany === "function") {
        await tx.activityLog.deleteMany({ where: { organizationId: orgId } });
      }
      if (typeof tx.organizationAuditLog?.deleteMany === "function") {
        await tx.organizationAuditLog.deleteMany({
          where: { organizationId: orgId },
        });
      }
      if (typeof tx.platformAuditLog?.create === "function") {
        await tx.platformAuditLog.create({
          data: {
            id: crypto.randomUUID(),
            organizationId: orgId,
            actorId,
            action: AUDIT_ACTIONS.ORG_PERMANENTLY_DELETED,
            resource: AUDIT_RESOURCES.ORGANIZATION,
            metadata: { reason },
          },
        });
      }
      await tx.organization.delete({ where: { id: orgId } });
      return true;
    };

    if (txOverride) {
      return executeDelete(txOverride);
    }

    const runWithBypass =
      typeof this.prisma.withSystemRlsBypass === "function"
        ? <T>(fn: (db: PrismaService) => Promise<T>) =>
            runWithSystemRlsBypass(this.prisma, fn)
        : <T>(fn: (db: PrismaService) => Promise<T>) =>
            runInTransaction(this.prisma, fn);

    const purged = await runWithBypass(async (tx) => executeDelete(tx));
    if (!purged) {
      return false;
    }

    if (typeof this.minioService?.deleteTenantPrefix === "function") {
      try {
        await this.minioService.deleteTenantPrefix(orgId);
      } catch (err) {
        this.logger.warn(
          `Failed to delete tenant S3 prefix for purged org '${orgId}': ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }
    return true;
  }

  async permanentlyDeleteTrashItem(
    organizationId: string,
    actorId: string,
    role: string,
    isOwner: boolean,
    entityTypeRaw: string,
    id: string,
  ): Promise<PermanentDeleteTrashResult> {
    if (!isOwner && role !== Role.ADMIN) {
      throw new AppForbiddenException(
        APP_ERROR_CODES.ORG_FORBIDDEN_ACTION,
        "Only organization owners and administrators can permanently delete items from Trash.",
      );
    }

    if (!TRASH_ENTITY_TYPES.includes(entityTypeRaw as TrashEntityType)) {
      throw new AppBadRequestException(
        APP_ERROR_CODES.VALIDATION_ERROR,
        `Unsupported trash entity type: ${entityTypeRaw}`,
      );
    }
    const entityType = entityTypeRaw as TrashEntityType;
    const now = toInstant();
    const bucketName = this.getBucketName();

    const { s3Urls } = await runInTransaction(this.prisma, async (tx) => {
      const hasRaw =
        typeof (tx as { $queryRaw?: unknown }).$queryRaw === "function";
      let collectedS3Urls: string[] = [];
      let targetLabel = id;

      if (entityType === "interview") {
        if (hasRaw) {
          await tx.$queryRaw`SELECT "id" FROM "interview" WHERE "id" = ${id} AND "organizationId" = ${organizationId} FOR UPDATE`;
        }
        const item = await tx.interview.findFirst({
          where: { id, organizationId, deletedAt: { not: null } },
          select: { id: true, interviewer: true, round: true },
        });
        if (!item) {
          throw new AppNotFoundException(
            APP_ERROR_CODES.INTERVIEW_NOT_FOUND,
            "Trashed interview not found.",
          );
        }
        await tx.interview.deleteMany({ where: { id, organizationId } });
        targetLabel = `Round ${item.round ?? 1} — ${item.interviewer || item.id}`;
      } else if (entityType === "tracking_link") {
        if (hasRaw) {
          await tx.$queryRaw`SELECT "id" FROM "tracking_link" WHERE "id" = ${id} AND "organizationId" = ${organizationId} FOR UPDATE`;
        }
        const item = await tx.trackingLink.findFirst({
          where: { id, organizationId, deletedAt: { not: null } },
          select: { id: true, name: true },
        });
        if (!item) {
          throw new AppNotFoundException(
            APP_ERROR_CODES.TRACKING_LINK_NOT_FOUND,
            "Trashed tracking link not found.",
          );
        }
        await tx.trackingLink.deleteMany({ where: { id, organizationId } });
        targetLabel = item.name || item.id;
      } else if (entityType === "application") {
        const purged = await purgeApplicationUnit(
          tx,
          organizationId,
          id,
          now,
          bucketName,
          {
            pruneOrphanCandidate: false,
            eligibilityWhere: { deletedAt: { not: null } },
          },
        );
        if (!purged.purged) {
          throw new AppNotFoundException(
            APP_ERROR_CODES.APPLICATION_NOT_FOUND,
            "Trashed application not found.",
          );
        }
        collectedS3Urls = purged.s3Urls;
      } else if (entityType === "candidate") {
        if (hasRaw) {
          await tx.$queryRaw`SELECT "id" FROM "candidate" WHERE "id" = ${id} AND "organizationId" = ${organizationId} FOR UPDATE`;
        }
        const existing = await tx.candidate.findFirst({
          where: { id, organizationId, deletedAt: { not: null } },
          select: { id: true, firstName: true, lastName: true, email: true },
        });
        if (!existing) {
          throw new AppNotFoundException(
            APP_ERROR_CODES.CANDIDATE_NOT_FOUND,
            "Trashed candidate not found.",
          );
        }
        collectedS3Urls = await purgeCandidateRecords(
          tx,
          organizationId,
          id,
          now,
          bucketName,
        );
        targetLabel =
          [existing.firstName, existing.lastName].filter(Boolean).join(" ") ||
          existing.id;
      } else {
        if (hasRaw) {
          await tx.$queryRaw`SELECT "id" FROM "job" WHERE "id" = ${id} AND "organizationId" = ${organizationId} FOR UPDATE`;
        }
        const job = await tx.job.findFirst({
          where: { id, organizationId, deletedAt: { not: null } },
          select: { id: true, title: true },
        });
        if (!job) {
          throw new AppNotFoundException(
            APP_ERROR_CODES.JOB_NOT_FOUND,
            "Trashed job not found.",
          );
        }
        const jobApps =
          typeof tx.application?.findMany === "function"
            ? await tx.application.findMany({
                where: { organizationId, jobId: id },
                select: { id: true },
              })
            : [];
        for (const app of jobApps) {
          const purged = await purgeApplicationUnit(
            tx,
            organizationId,
            app.id,
            now,
            bucketName,
            { pruneOrphanCandidate: false },
          );
          collectedS3Urls.push(...purged.s3Urls);
        }
        await tx.job.deleteMany({ where: { id, organizationId } });
        targetLabel = job.title || job.id;
      }

      await this.auditLog?.logOrg(
        organizationId,
        actorId,
        TRASH_DELETE_AUDIT_ACTION[entityType],
        TRASH_DELETE_AUDIT_RESOURCE[entityType],
        { entityType, permanentlyDeleted: true },
        tx,
        { targetId: id, targetLabel, skipSse: true },
      );

      return { s3Urls: collectedS3Urls };
    });

    const runWithTenant =
      typeof this.prisma.withTenantRls === "function"
        ? <T>(fn: (db: PrismaService) => Promise<T>) =>
            runWithTenantRls(this.prisma, organizationId, fn)
        : <T>(fn: (db: PrismaService) => Promise<T>) => fn(this.prisma);

    await dereferenceS3ObjectsSafely({
      runWithDb: runWithTenant,
      organizationId,
      rawUrls: s3Urls,
      bucketName,
      reason: `manual-trash-permanent-delete:${entityType}`,
      logger: this.logger,
      orphanCleanupQueue: this.orphanCleanupQueue,
      minioService: this.minioService,
    });

    this.eventsService?.emit({ type: "AUDIT_LOGS_CHANGED", organizationId });
    this.eventsService?.emit({
      type: TRASH_DELETE_EVENT_MAP[entityType],
      organizationId,
    });

    return { success: true, entityType, id };
  }

  async runScheduledPermanentPurgeSweep(): Promise<PermanentPurgeSweepResult> {
    const now = toInstant();
    const trashCutoff = getSoftDeleteRecoveryCutoff(now);
    const bucketName = this.getBucketName();
    const runWithBypass = this.getSystemBypassRunner();

    const result: PermanentPurgeSweepResult = {
      scannedOrgs: 0,
      rejectedApplicationsPurged: 0,
      orphanCandidatesPurged: 0,
      expiredTrashItemsPurged: 0,
      expiredOrganizationsPurged: 0,
      s3ObjectsQueued: 0,
    };

    const activeOrgs = await runWithBypass((db) =>
      db.organization.findMany({
        where: { deletedAt: null },
        select: { id: true, rejectedApplicationRetentionDays: true },
      }),
    );

    for (const org of activeOrgs) {
      result.scannedOrgs += 1;
      const retentionDays =
        typeof org.rejectedApplicationRetentionDays === "number" &&
        org.rejectedApplicationRetentionDays >=
          REJECTED_APPLICATION_RETENTION_MIN_DAYS
          ? org.rejectedApplicationRetentionDays
          : REJECTED_APPLICATION_RETENTION_DEFAULT_DAYS;
      const rejectedCutoff = new Date(now.getTime() - retentionDays * DAY_MS);
      const s3Urls: string[] = [];

      const rejectedEligibilityWhere = {
        stage: "REJECTED" as const,
        talentPoolConsent: false,
        deletedAt: null,
        OR: [
          { rejectedAt: { lt: rejectedCutoff } },
          { rejectedAt: null, updatedAt: { lt: rejectedCutoff } },
        ],
      };

      // Scope A: Rejected non-consenting applications past retention window (Law 91/2025/QH15 Art. 25(1))
      await this.drainIdBatches(
        (lastId) =>
          runWithBypass((db) =>
            db.application.findMany({
              where: {
                organizationId: org.id,
                ...rejectedEligibilityWhere,
                ...(lastId ? { id: { gt: lastId } } : {}),
              },
              select: { id: true },
              orderBy: { id: "asc" },
              take: TRASH_PURGE_BATCH_SIZE,
            }),
          ),
        async (batch) => {
          for (const app of batch) {
            const purged = await runWithBypass(async (db) => {
              if (
                typeof (db as { $queryRaw?: unknown }).$queryRaw === "function"
              ) {
                await db.$queryRaw`SELECT "id" FROM "organization" WHERE "id" = ${org.id} FOR SHARE`;
              }
              const liveOrg = await db.organization.findFirst({
                where: { id: org.id, deletedAt: null },
                select: { rejectedApplicationRetentionDays: true },
              });
              if (!liveOrg) {
                return {
                  purged: false,
                  candidatePurged: false,
                  s3Urls: [] as string[],
                };
              }
              const liveRetentionDays =
                typeof liveOrg.rejectedApplicationRetentionDays === "number" &&
                liveOrg.rejectedApplicationRetentionDays >=
                  REJECTED_APPLICATION_RETENTION_MIN_DAYS
                  ? liveOrg.rejectedApplicationRetentionDays
                  : REJECTED_APPLICATION_RETENTION_DEFAULT_DAYS;
              const liveCutoff = new Date(
                now.getTime() - liveRetentionDays * DAY_MS,
              );
              const liveEligibilityWhere = {
                stage: "REJECTED" as const,
                talentPoolConsent: false,
                deletedAt: null,
                OR: [
                  { rejectedAt: { lt: liveCutoff } },
                  { rejectedAt: null, updatedAt: { lt: liveCutoff } },
                ],
              };
              return purgeApplicationUnit(db, org.id, app.id, now, bucketName, {
                pruneOrphanCandidate: true,
                eligibilityWhere: liveEligibilityWhere,
              });
            });
            if (!purged.purged) continue;
            result.rejectedApplicationsPurged += 1;
            if (purged.candidatePurged) result.orphanCandidatesPurged += 1;
            s3Urls.push(...purged.s3Urls);
          }
        },
      );

      // Scope B: Expired 30-day soft-deleted records in safe child-to-parent order
      const expiredInterviews = await runWithBypass((db) =>
        db.interview.deleteMany({
          where: { organizationId: org.id, deletedAt: { lt: trashCutoff } },
        }),
      );
      result.expiredTrashItemsPurged += expiredInterviews.count ?? 0;

      await this.drainIdBatches(
        (lastId) =>
          runWithBypass((db) =>
            db.application.findMany({
              where: {
                organizationId: org.id,
                deletedAt: { lt: trashCutoff },
                ...(lastId ? { id: { gt: lastId } } : {}),
              },
              select: { id: true },
              orderBy: { id: "asc" },
              take: TRASH_PURGE_BATCH_SIZE,
            }),
          ),
        async (batch) => {
          for (const app of batch) {
            const purged = await runWithBypass((db) =>
              purgeApplicationUnit(db, org.id, app.id, now, bucketName, {
                pruneOrphanCandidate: false,
                eligibilityWhere: { deletedAt: { lt: trashCutoff } },
              }),
            );
            if (!purged.purged) continue;
            result.expiredTrashItemsPurged += 1;
            s3Urls.push(...purged.s3Urls);
          }
        },
      );

      const expiredLinks = await runWithBypass((db) =>
        db.trackingLink.deleteMany({
          where: { organizationId: org.id, deletedAt: { lt: trashCutoff } },
        }),
      );
      result.expiredTrashItemsPurged += expiredLinks.count ?? 0;

      await this.drainIdBatches(
        (lastId) =>
          runWithBypass((db) =>
            db.candidate.findMany({
              where: {
                organizationId: org.id,
                deletedAt: { lt: trashCutoff },
                ...(lastId ? { id: { gt: lastId } } : {}),
              },
              select: { id: true },
              orderBy: { id: "asc" },
              take: TRASH_PURGE_BATCH_SIZE,
            }),
          ),
        async (batch) => {
          for (const cand of batch) {
            const purged = await runWithBypass(async (db) => {
              if (
                typeof (db as { $queryRaw?: unknown }).$queryRaw === "function"
              ) {
                await db.$queryRaw`SELECT "id" FROM "candidate" WHERE "id" = ${cand.id} AND "organizationId" = ${org.id} FOR UPDATE`;
              }
              const stillExpired = await db.candidate.findFirst({
                where: {
                  id: cand.id,
                  organizationId: org.id,
                  deletedAt: { lt: trashCutoff },
                },
                select: { id: true },
              });
              if (!stillExpired) return { purged: false, urls: [] as string[] };
              const urls = await purgeCandidateRecords(
                db,
                org.id,
                cand.id,
                now,
                bucketName,
              );
              return { purged: true, urls };
            });
            if (!purged.purged) continue;
            result.expiredTrashItemsPurged += 1;
            s3Urls.push(...purged.urls);
          }
        },
      );

      await this.drainIdBatches(
        (lastId) =>
          runWithBypass((db) =>
            db.job.findMany({
              where: {
                organizationId: org.id,
                deletedAt: { lt: trashCutoff },
                ...(lastId ? { id: { gt: lastId } } : {}),
              },
              select: { id: true },
              orderBy: { id: "asc" },
              take: TRASH_PURGE_BATCH_SIZE,
            }),
          ),
        async (batch) => {
          for (const job of batch) {
            const purged = await runWithBypass(async (db) => {
              if (
                typeof (db as { $queryRaw?: unknown }).$queryRaw === "function"
              ) {
                await db.$queryRaw`SELECT "id" FROM "job" WHERE "id" = ${job.id} AND "organizationId" = ${org.id} FOR UPDATE`;
              }
              const stillExpired = await db.job.findFirst({
                where: {
                  id: job.id,
                  organizationId: org.id,
                  deletedAt: { lt: trashCutoff },
                },
                select: { id: true },
              });
              if (!stillExpired) return { purged: false, urls: [] as string[] };
              const jobApps = await db.application.findMany({
                where: { organizationId: org.id, jobId: job.id },
                select: { id: true },
              });
              const urls: string[] = [];
              for (const app of jobApps) {
                const appPurge = await purgeApplicationUnit(
                  db,
                  org.id,
                  app.id,
                  now,
                  bucketName,
                  { pruneOrphanCandidate: false },
                );
                urls.push(...appPurge.s3Urls);
              }
              await db.job.deleteMany({
                where: { id: job.id, organizationId: org.id },
              });
              return { purged: true, urls };
            });
            if (!purged.purged) continue;
            result.expiredTrashItemsPurged += 1;
            s3Urls.push(...purged.urls);
          }
        },
      );

      result.s3ObjectsQueued += await dereferenceS3ObjectsSafely({
        runWithDb: runWithBypass,
        organizationId: org.id,
        rawUrls: s3Urls,
        bucketName,
        reason: "scheduled-permanent-purge",
        logger: this.logger,
        orphanCleanupQueue: this.orphanCleanupQueue,
        minioService: this.minioService,
      });
    }

    // Scope B (final step): expired soft-deleted organizations (>30 days)
    await this.drainIdBatches(
      (lastId) =>
        runWithBypass((db) =>
          db.organization.findMany({
            where: {
              deletedAt: { lt: trashCutoff },
              ...(lastId ? { id: { gt: lastId } } : {}),
            },
            select: { id: true },
            orderBy: { id: "asc" },
            take: TRASH_PURGE_BATCH_SIZE,
          }),
        ),
      async (batch) => {
        for (const org of batch) {
          const purged = await this.purgeOrganizationPermanently(
            org.id,
            "SYSTEM",
            "expired-30d-trash",
            undefined,
            trashCutoff,
          );
          if (purged) {
            result.expiredOrganizationsPurged += 1;
          }
        }
      },
    );

    return result;
  }
}
