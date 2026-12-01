import { Logger } from "@nestjs/common";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { resolveDatabaseUrlFromEnv } from "../config/database-url";
import {
  DeleteObjectCommand,
  ListObjectsV2Command,
  createS3Client,
  type S3Client,
} from "./s3-client";

const logger = new Logger("OrphanCleanup");

export interface CleanupOptions {
  dryRun?: boolean;
  thresholdDays?: number;
  bucketName?: string;
  minioClient?: S3Client;
  dbClient?: unknown;
}

export interface FailedDeletion {
  file: string;
  reason: string;
}

export interface CleanupReport {
  scannedCount: number;
  dbRefCount: number;
  orphanCount: number;
  preservedGraceCount: number;
  deletedCount: number;
  bytesFreed: number;
  deletedFiles: string[];
  preservedFiles: string[];
  failedDeletions?: FailedDeletion[];
}

export function extractObjectNameFromUrl(
  urlOrPath: string,
  bucket = "haihire-resumes",
): string {
  if (!urlOrPath) return "";
  let clean = urlOrPath.trim();
  try {
    if (clean.startsWith("http://") || clean.startsWith("https://")) {
      const parsed = new URL(clean);
      clean = parsed.pathname;
    }
  } catch {
    // not a URL
  }
  clean = clean.replace(/\\/g, "/");
  clean = clean.replace(/^\/+/, "");
  if (clean.startsWith(`${bucket}/`)) {
    clean = clean.slice(bucket.length + 1);
  }
  return clean;
}

/**
 * Recursively collects MinIO object keys referenced inside `Application.screeningAnswers`
 * JSON payloads so uploaded screening PDFs are never treated as orphans.
 */
export function extractScreeningFileReferences(
  value: unknown,
  bucketName: string,
  out: Set<string>,
): void {
  if (!value) return;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (
      trimmed.startsWith("tenants/") ||
      trimmed.startsWith("/tenants/") ||
      trimmed.includes(`/${bucketName}/tenants/`) ||
      trimmed.includes("/screening-files/")
    ) {
      const objName = extractObjectNameFromUrl(trimmed, bucketName);
      if (objName.startsWith("tenants/") || objName.startsWith("users/")) {
        out.add(objName);
      }
    }
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      extractScreeningFileReferences(item, bucketName, out);
    }
    return;
  }
  if (typeof value === "object") {
    for (const entry of Object.values(value as Record<string, unknown>)) {
      extractScreeningFileReferences(entry, bucketName, out);
    }
  }
}

export async function cleanupOrphans(
  options: CleanupOptions = {},
): Promise<CleanupReport> {
  const dryRun = options.dryRun ?? false;
  const thresholdDays = options.thresholdDays ?? 30;
  if (
    typeof thresholdDays !== "number" ||
    !Number.isInteger(thresholdDays) ||
    thresholdDays < 0
  ) {
    throw new Error(
      `MinIO Orphan Cleanup aborted: thresholdDays must be a non-negative integer (received ${String(thresholdDays)}).`,
    );
  }
  const bucketName =
    options.bucketName || process.env.MINIO_BUCKET_NAME || "haihire-resumes";

  let minioClient = options.minioClient;
  if (!minioClient) {
    const accessKey = process.env.MINIO_ACCESS_KEY?.trim();
    const secretKey = process.env.MINIO_SECRET_KEY?.trim();
    if (!accessKey || !secretKey) {
      throw new Error(
        "MinIO Orphan Cleanup aborted: MINIO_ACCESS_KEY and MINIO_SECRET_KEY are required when minioClient is omitted.",
      );
    }
    minioClient = createS3Client({
      endPoint: process.env.MINIO_ENDPOINT || "localhost",
      port: Number(process.env.MINIO_PORT || "9000"),
      useSSL: process.env.MINIO_USE_SSL === "true",
      accessKey,
      secretKey,
    });
  }

  interface DbQueryable {
    candidateDocument?: {
      findMany(args?: unknown): Promise<Array<{ url?: string | null }>>;
    };
    application?: {
      findMany(
        args?: unknown,
      ): Promise<
        Array<{ resumeUrl?: string | null; screeningAnswers?: unknown }>
      >;
    };
    candidate?: {
      findMany(args?: unknown): Promise<Array<{ resumeUrl?: string | null }>>;
    };
    organization?: {
      findMany(
        args?: unknown,
      ): Promise<Array<{ logoObjectKey?: string | null }>>;
    };
    user?: {
      findMany(
        args?: unknown,
      ): Promise<Array<{ avatarObjectKey?: string | null }>>;
    };
    withSystemRlsBypass?: <T>(
      fn: (tx: DbQueryable) => Promise<T>,
    ) => Promise<T>;
    $transaction?: <T>(fn: (tx: DbQueryable) => Promise<T>) => Promise<T>;
    $executeRaw?: (...args: unknown[]) => Promise<unknown>;
    $executeRawUnsafe?: (
      query: string,
      ...values: unknown[]
    ) => Promise<unknown>;
    $disconnect?: () => Promise<void>;
  }
  const createdOwnDbClient = !options.dbClient;
  let rootDb: DbQueryable;
  if (options.dbClient) {
    rootDb = options.dbClient as DbQueryable;
  } else {
    const connectionString = resolveDatabaseUrlFromEnv(process.env);
    if (!connectionString) {
      throw new Error(
        "MinIO Orphan Cleanup aborted: DATABASE_URL or POSTGRES_* configuration is required.",
      );
    }
    rootDb = new PrismaClient({
      adapter: new PrismaPg({ connectionString }),
    }) as unknown as DbQueryable;
  }

  // 1. Gather all active DB references for resume, screening, logo, and avatar files
  const activeReferencedObjectNames = new Set<string>();

  const collectReferences = async (activeDb: DbQueryable) => {
    try {
      const candidateDocs = activeDb.candidateDocument
        ? await activeDb.candidateDocument.findMany({ select: { url: true } })
        : [];
      for (const doc of candidateDocs) {
        if (doc.url) {
          const objName = extractObjectNameFromUrl(doc.url, bucketName);
          if (objName) activeReferencedObjectNames.add(objName);
        }
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      throw new Error(
        `MinIO Orphan Cleanup aborted: Failed to query CandidateDocument references: ${message}`,
        { cause: err },
      );
    }

    try {
      const apps = activeDb.application
        ? await activeDb.application.findMany({
            select: { resumeUrl: true, screeningAnswers: true },
          })
        : [];
      for (const app of apps) {
        if (app.resumeUrl) {
          const objName = extractObjectNameFromUrl(app.resumeUrl, bucketName);
          if (objName) activeReferencedObjectNames.add(objName);
        }
        extractScreeningFileReferences(
          app.screeningAnswers,
          bucketName,
          activeReferencedObjectNames,
        );
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      throw new Error(
        `MinIO Orphan Cleanup aborted: Failed to query Application references: ${message}`,
        { cause: err },
      );
    }

    try {
      const candidates = activeDb.candidate
        ? await activeDb.candidate.findMany({ select: { resumeUrl: true } })
        : [];
      for (const cand of candidates) {
        if (cand.resumeUrl) {
          const objName = extractObjectNameFromUrl(cand.resumeUrl, bucketName);
          if (objName) activeReferencedObjectNames.add(objName);
        }
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      throw new Error(
        `MinIO Orphan Cleanup aborted: Failed to query Candidate references: ${message}`,
        { cause: err },
      );
    }

    try {
      const orgs = activeDb.organization
        ? await activeDb.organization.findMany({
            where: { logoObjectKey: { not: null } },
            select: { logoObjectKey: true },
          })
        : [];
      for (const org of orgs) {
        if (org.logoObjectKey) {
          const objName = extractObjectNameFromUrl(
            org.logoObjectKey,
            bucketName,
          );
          if (objName) activeReferencedObjectNames.add(objName);
        }
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      throw new Error(
        `MinIO Orphan Cleanup aborted: Failed to query Organization references: ${message}`,
        { cause: err },
      );
    }

    try {
      const users = activeDb.user
        ? await activeDb.user.findMany({
            where: { avatarObjectKey: { not: null } },
            select: { avatarObjectKey: true },
          })
        : [];
      for (const usr of users) {
        if (usr.avatarObjectKey) {
          const objName = extractObjectNameFromUrl(
            usr.avatarObjectKey,
            bucketName,
          );
          if (objName) activeReferencedObjectNames.add(objName);
        }
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      throw new Error(
        `MinIO Orphan Cleanup aborted: Failed to query User avatar references: ${message}`,
        { cause: err },
      );
    }
  };

  try {
    if (typeof rootDb.withSystemRlsBypass === "function") {
      await rootDb.withSystemRlsBypass((txDb) => collectReferences(txDb));
    } else if (typeof rootDb.$transaction === "function") {
      await rootDb.$transaction(async (txDb) => {
        if (typeof txDb.$executeRawUnsafe === "function") {
          await txDb.$executeRawUnsafe(
            `SELECT set_config('app.bypass_rls', 'on', true)`,
          );
        } else if (typeof txDb.$executeRaw === "function") {
          const strings = Object.assign(
            ["SELECT set_config('app.bypass_rls', 'on', true)"],
            { raw: ["SELECT set_config('app.bypass_rls', 'on', true)"] },
          ) as unknown as TemplateStringsArray;
          await txDb.$executeRaw(strings);
        } else {
          throw new Error(
            "MinIO Orphan Cleanup aborted: transaction client cannot enable app.bypass_rls.",
          );
        }
        await collectReferences(txDb);
      });
    } else if (createdOwnDbClient) {
      throw new Error(
        "MinIO Orphan Cleanup aborted: unable to establish RLS bypass visibility for standalone cleanup.",
      );
    } else {
      await collectReferences(rootDb);
    }
  } finally {
    if (createdOwnDbClient && typeof rootDb.$disconnect === "function") {
      await rootDb.$disconnect().catch(() => {});
    }
  }

  // 2. Scan managed objects across both tenant prefixes (`tenants/`) and user avatars (`users/`)
  const scannedByName = new Map<
    string,
    { name: string; size: number; lastModified: Date }
  >();

  let continuationToken: string | undefined;
  do {
    const response = await minioClient.send(
      new ListObjectsV2Command({
        Bucket: bucketName,
        ContinuationToken: continuationToken,
      }),
    );
    for (const obj of response.Contents ?? []) {
      const name = obj.Key;
      if (
        name &&
        !name.endsWith("/") &&
        (name.startsWith("tenants/") || name.startsWith("users/")) &&
        !scannedByName.has(name)
      ) {
        scannedByName.set(name, {
          name,
          size: obj.Size ?? 0,
          lastModified: obj.LastModified
            ? new Date(obj.LastModified)
            : new Date(),
        });
      }
    }
    continuationToken = response.IsTruncated
      ? response.NextContinuationToken
      : undefined;
  } while (continuationToken);

  const scannedObjects = Array.from(scannedByName.values());
  const now = Date.now();
  const thresholdMs = thresholdDays * 24 * 60 * 60 * 1000;

  const report: CleanupReport = {
    scannedCount: scannedObjects.length,
    dbRefCount: activeReferencedObjectNames.size,
    orphanCount: 0,
    preservedGraceCount: 0,
    deletedCount: 0,
    bytesFreed: 0,
    deletedFiles: [],
    preservedFiles: [],
    failedDeletions: [],
  };

  for (const obj of scannedObjects) {
    if (activeReferencedObjectNames.has(obj.name)) {
      continue;
    }

    report.orphanCount++;
    const ageMs = now - obj.lastModified.getTime();

    if (ageMs < thresholdMs) {
      report.preservedGraceCount++;
      report.preservedFiles.push(obj.name);
      continue;
    }

    if (dryRun) {
      report.deletedCount++;
      report.bytesFreed += obj.size;
      report.deletedFiles.push(obj.name);
      continue;
    }

    try {
      await minioClient.send(
        new DeleteObjectCommand({
          Bucket: bucketName,
          Key: obj.name,
        }),
      );
      report.deletedCount++;
      report.bytesFreed += obj.size;
      report.deletedFiles.push(obj.name);
    } catch (delErr) {
      const reason = delErr instanceof Error ? delErr.message : String(delErr);
      logger.error(`Failed to remove orphan object ${obj.name}: ${reason}`);
      report.failedDeletions?.push({ file: obj.name, reason });
    }
  }

  return report;
}
