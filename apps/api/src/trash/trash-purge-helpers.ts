import { Logger } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import type { Queue } from "bullmq";
import {
  AUDIT_ACTIONS,
  AUDIT_RESOURCES,
  type TrashEntityType,
} from "@haihire/shared";
import type { OrphanCleanupJobData } from "../applications/orphan-cleanup.processor";
import {
  extractNormalizedObjectKey,
  hasRemainingDocumentUrlReference,
} from "../common/document-ref";
import { extractScreeningFileReferences } from "../common/orphan-cleanup";
import type { MinioService } from "../minio/minio.service";
import type { PrismaService } from "../prisma/prisma.service";

export const DAY_MS = 24 * 60 * 60 * 1000;
export const REDACTED_VALUE = "[REDACTED]";
export const TRASH_PURGE_BATCH_SIZE = 200;
export const SCREENING_REF_SCAN_BATCH_SIZE = 1000;

export interface PermanentPurgeSweepResult {
  scannedOrgs: number;
  rejectedApplicationsPurged: number;
  orphanCandidatesPurged: number;
  expiredTrashItemsPurged: number;
  expiredOrganizationsPurged: number;
  s3ObjectsQueued: number;
}

export const TRASH_DELETE_AUDIT_ACTION: Record<TrashEntityType, string> = {
  job: AUDIT_ACTIONS.JOB_PERMANENTLY_DELETED,
  candidate: AUDIT_ACTIONS.CANDIDATE_PERMANENTLY_DELETED,
  application: AUDIT_ACTIONS.APPLICATION_PERMANENTLY_DELETED,
  interview: AUDIT_ACTIONS.INTERVIEW_PERMANENTLY_DELETED,
  tracking_link: AUDIT_ACTIONS.SOURCING_LINK_PERMANENTLY_DELETED,
};

export const TRASH_DELETE_AUDIT_RESOURCE: Record<TrashEntityType, string> = {
  job: AUDIT_RESOURCES.JOB,
  candidate: AUDIT_RESOURCES.CANDIDATE,
  application: AUDIT_RESOURCES.APPLICATION,
  interview: AUDIT_RESOURCES.INTERVIEW,
  tracking_link: AUDIT_RESOURCES.SOURCING_LINK,
};

export const TRASH_DELETE_EVENT_MAP: Record<
  TrashEntityType,
  | "JOBS_CHANGED"
  | "CANDIDATES_CHANGED"
  | "APPLICATIONS_CHANGED"
  | "INTERVIEWS_CHANGED"
  | "SOURCING_CHANGED"
> = {
  job: "JOBS_CHANGED",
  candidate: "CANDIDATES_CHANGED",
  application: "APPLICATIONS_CHANGED",
  interview: "INTERVIEWS_CHANGED",
  tracking_link: "SOURCING_CHANGED",
};

export function collectApplicationS3Urls(
  app: { resumeUrl?: string | null; screeningAnswers?: unknown },
  bucketName: string,
): string[] {
  const urls = new Set<string>();
  if (app.resumeUrl) {
    urls.add(app.resumeUrl);
  }
  if (app.screeningAnswers) {
    extractScreeningFileReferences(app.screeningAnswers, bucketName, urls);
  }
  return Array.from(urls);
}

export async function redactEmailLogsForScope(
  tx: PrismaService,
  organizationId: string,
  scopeWhere: { applicationId?: string; candidateId?: string },
  now: Date,
): Promise<void> {
  if (typeof tx.emailLog?.updateMany !== "function") return;
  await tx.emailLog.updateMany({
    where: { organizationId, ...scopeWhere },
    data: {
      recipientEmail: REDACTED_VALUE,
      recipientName: REDACTED_VALUE,
      subject: REDACTED_VALUE,
      body: REDACTED_VALUE,
      updatedAt: now,
    },
  });
}

export async function purgeApplicationUnit(
  tx: PrismaService,
  organizationId: string,
  applicationId: string,
  now: Date,
  bucketName: string,
  opts: {
    pruneOrphanCandidate: boolean;
    eligibilityWhere?: Prisma.ApplicationWhereInput;
  },
): Promise<{ purged: boolean; candidatePurged: boolean; s3Urls: string[] }> {
  if (typeof (tx as { $queryRaw?: unknown }).$queryRaw === "function") {
    await tx.$queryRaw`SELECT "id" FROM "application" WHERE "id" = ${applicationId} AND "organizationId" = ${organizationId} FOR UPDATE`;
  }

  const app = await tx.application.findFirst({
    where: {
      ...(opts.eligibilityWhere ?? {}),
      id: applicationId,
      organizationId,
    },
    select: {
      id: true,
      candidateId: true,
      resumeUrl: true,
      screeningAnswers: true,
    },
  });
  if (!app) {
    return { purged: false, candidatePurged: false, s3Urls: [] };
  }

  const s3Urls = collectApplicationS3Urls(app, bucketName);

  if (typeof tx.interview?.deleteMany === "function") {
    await tx.interview.deleteMany({
      where: { organizationId, applicationId },
    });
  }
  if (typeof tx.activityLog?.deleteMany === "function") {
    await tx.activityLog.deleteMany({
      where: { organizationId, applicationId },
    });
  }
  await redactEmailLogsForScope(tx, organizationId, { applicationId }, now);

  await tx.application.deleteMany({
    where: { id: applicationId, organizationId },
  });

  let candidatePurged = false;
  if (opts.pruneOrphanCandidate && app.candidateId) {
    if (typeof (tx as { $queryRaw?: unknown }).$queryRaw === "function") {
      await tx.$queryRaw`SELECT "id" FROM "candidate" WHERE "id" = ${app.candidateId} AND "organizationId" = ${organizationId} FOR UPDATE`;
    }
    const remainingApps = await tx.application.count({
      where: { organizationId, candidateId: app.candidateId },
    });
    if (remainingApps === 0) {
      const candUrls = await purgeCandidateRecords(
        tx,
        organizationId,
        app.candidateId,
        now,
        bucketName,
      );
      s3Urls.push(...candUrls);
      candidatePurged = true;
    }
  }

  return { purged: true, candidatePurged, s3Urls };
}

export async function purgeCandidateRecords(
  tx: PrismaService,
  organizationId: string,
  candidateId: string,
  now: Date,
  bucketName: string,
): Promise<string[]> {
  const candidate = await tx.candidate.findFirst({
    where: { id: candidateId, organizationId },
    select: { id: true, resumeUrl: true },
  });
  if (!candidate) return [];

  const s3Urls: string[] = [];
  if (candidate.resumeUrl) s3Urls.push(candidate.resumeUrl);

  if (typeof tx.candidateDocument?.findMany === "function") {
    const docs = await tx.candidateDocument.findMany({
      where: { organizationId, candidateId },
      select: { url: true },
    });
    for (const doc of docs) {
      if (doc.url) s3Urls.push(doc.url);
    }
    if (typeof tx.candidateDocument?.deleteMany === "function") {
      await tx.candidateDocument.deleteMany({
        where: { organizationId, candidateId },
      });
    }
  }

  if (typeof tx.application?.findMany === "function") {
    const apps = await tx.application.findMany({
      where: { organizationId, candidateId },
      select: { id: true, resumeUrl: true, screeningAnswers: true },
    });
    for (const app of apps) {
      s3Urls.push(...collectApplicationS3Urls(app, bucketName));
      if (typeof tx.interview?.deleteMany === "function") {
        await tx.interview.deleteMany({
          where: { organizationId, applicationId: app.id },
        });
      }
      if (typeof tx.activityLog?.deleteMany === "function") {
        await tx.activityLog.deleteMany({
          where: { organizationId, applicationId: app.id },
        });
      }
      await redactEmailLogsForScope(
        tx,
        organizationId,
        { applicationId: app.id },
        now,
      );
    }
  }

  if (typeof tx.activityLog?.deleteMany === "function") {
    await tx.activityLog.deleteMany({
      where: { organizationId, candidateId },
    });
  }
  await redactEmailLogsForScope(tx, organizationId, { candidateId }, now);

  await tx.candidate.deleteMany({
    where: { id: candidateId, organizationId },
  });

  return s3Urls;
}

export async function dereferenceS3ObjectsSafely(params: {
  runWithDb: <T>(fn: (db: PrismaService) => Promise<T>) => Promise<T>;
  organizationId: string;
  rawUrls: string[];
  bucketName: string;
  reason: string;
  logger: Logger;
  orphanCleanupQueue?: Queue<OrphanCleanupJobData>;
  minioService?: MinioService;
}): Promise<number> {
  const {
    runWithDb,
    organizationId,
    rawUrls,
    bucketName,
    reason,
    logger,
    orphanCleanupQueue,
    minioService,
  } = params;

  const uniqueUrls = Array.from(
    new Set(
      rawUrls.map((u) => u?.trim()).filter((u): u is string => Boolean(u)),
    ),
  );
  if (uniqueUrls.length === 0) return 0;

  let objectsToDelete: string[] = [];
  try {
    objectsToDelete = await runWithDb(async (db) => {
      const activeScreeningKeys = new Set<string>();
      if (typeof db.application?.findMany === "function") {
        let lastId: string | undefined;
        while (true) {
          const appsWithAnswers = await db.application.findMany({
            where: {
              organizationId,
              screeningAnswers: { not: Prisma.DbNull },
              ...(lastId ? { id: { gt: lastId } } : {}),
            },
            select: { id: true, screeningAnswers: true },
            orderBy: { id: "asc" },
            take: SCREENING_REF_SCAN_BATCH_SIZE,
          });
          for (const row of appsWithAnswers) {
            extractScreeningFileReferences(
              row.screeningAnswers,
              bucketName,
              activeScreeningKeys,
            );
          }
          if (appsWithAnswers.length < SCREENING_REF_SCAN_BATCH_SIZE) break;
          const nextLastId = appsWithAnswers[appsWithAnswers.length - 1]?.id;
          if (!nextLastId || nextLastId === lastId) break;
          lastId = nextLastId;
        }
      }

      const safeTenant = organizationId.trim().replace(/[^a-zA-Z0-9_-]/g, "");
      const tenantPrefix = `tenants/${safeTenant}/`;
      const candidatesToDelete: string[] = [];
      for (const url of uniqueUrls) {
        let objectName = "";
        try {
          objectName = extractNormalizedObjectKey(url, bucketName);
        } catch {
          continue;
        }
        if (
          !safeTenant ||
          !objectName ||
          !objectName.startsWith(tenantPrefix) ||
          objectName.startsWith(`${tenantPrefix}logos/`)
        ) {
          continue;
        }

        const stillReferenced =
          activeScreeningKeys.has(objectName) ||
          (await hasRemainingDocumentUrlReference(db, organizationId, url, {
            includeSoftDeletedCandidates: true,
          })) ||
          (objectName !== url &&
            (await hasRemainingDocumentUrlReference(
              db,
              organizationId,
              objectName,
              { includeSoftDeletedCandidates: true },
            )));
        if (!stillReferenced) {
          candidatesToDelete.push(objectName);
        }
      }
      return candidatesToDelete;
    });
  } catch (err) {
    // Fail-closed: if we cannot verify remaining references, leave objects for the daily orphan sweep
    logger.warn(
      `Skipping S3 dereference for org '${organizationId}' because reference check failed: ${err instanceof Error ? err.message : String(err)}`,
    );
    return 0;
  }

  let queued = 0;
  for (const objectName of objectsToDelete) {
    try {
      if (orphanCleanupQueue && typeof orphanCleanupQueue.add === "function") {
        await orphanCleanupQueue.add(
          "cleanup",
          {
            objectName,
            organizationId,
            reason,
            enqueuedAt: new Date().toISOString(),
          },
          {
            attempts: 5,
            backoff: { type: "exponential", delay: 3000 },
            removeOnComplete: true,
          },
        );
        queued += 1;
      } else if (
        minioService &&
        typeof minioService.deleteFile === "function"
      ) {
        await minioService.deleteFile(objectName);
        queued += 1;
      }
    } catch (err) {
      logger.warn(
        `Failed to dereference S3 object '${objectName}' for org '${organizationId}': ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  return queued;
}
