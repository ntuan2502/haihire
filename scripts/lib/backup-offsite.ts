import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import {
  DeleteObjectsCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "../../apps/api/src/common/s3-client.ts";
import {
  computeFileSha256,
  encryptFileAes256Gcm,
  parseBackupEncryptionKey,
} from "./backup-crypto.ts";

export interface OffsiteBackupConfig {
  bucket: string;
  endpoint?: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  prefix: string;
  forcePathStyle: boolean;
  retentionDays: number;
  encryptionKey?: Buffer;
}

export interface OffsiteManifestFile {
  name: string;
  key: string;
  sizeBytes: number;
  plaintextSizeBytes: number;
  plaintextSha256: string;
  uploadedSha256: string;
  contentType: string;
  encrypted: boolean;
}

export interface OffsiteBackupManifest {
  version: 1;
  timestamp: string;
  dbName: string;
  encrypted: boolean;
  encryptionAlgorithm: "aes-256-gcm" | null;
  files: OffsiteManifestFile[];
}

export interface OffsiteUploadResult {
  manifestKey: string;
  uploadedKeys: string[];
  encrypted: boolean;
}

function parsePositiveIntEnv(
  rawValue: string | undefined,
  defaultValue: string,
  name: string,
): number {
  const trimmed =
    rawValue !== undefined && rawValue.trim() !== ""
      ? rawValue.trim()
      : defaultValue;
  if (!/^\d+$/.test(trimmed)) {
    throw new Error(
      `Invalid ${name} '${rawValue}'. Expected a positive integer.`,
    );
  }
  const parsed = Number.parseInt(trimmed, 10);
  if (!Number.isSafeInteger(parsed) || parsed < 1) {
    throw new Error(
      `Invalid ${name} '${rawValue}'. Expected a positive integer >= 1.`,
    );
  }
  return parsed;
}

/**
 * Resolves off-site S3-compatible backup settings (R2 / AWS S3 / Backblaze B2 / MinIO).
 * Returns `undefined` when `BACKUP_S3_BUCKET` is unset.
 */
export function resolveOffsiteConfig(
  targetEnv: Record<string, string | undefined>,
): OffsiteBackupConfig | undefined {
  const bucket = targetEnv.BACKUP_S3_BUCKET?.trim();
  if (!bucket) {
    return undefined;
  }

  const accessKeyId = targetEnv.BACKUP_S3_ACCESS_KEY_ID?.trim();
  const secretAccessKey = targetEnv.BACKUP_S3_SECRET_ACCESS_KEY?.trim();
  if (!accessKeyId || !secretAccessKey) {
    throw new Error(
      "BACKUP_S3_ACCESS_KEY_ID and BACKUP_S3_SECRET_ACCESS_KEY are required when BACKUP_S3_BUCKET is set.",
    );
  }

  const endpoint = targetEnv.BACKUP_S3_ENDPOINT?.trim() || undefined;
  const region =
    targetEnv.BACKUP_S3_REGION?.trim() || (endpoint ? "auto" : "us-east-1");
  const rawForcePathStyle =
    targetEnv.BACKUP_S3_FORCE_PATH_STYLE?.trim().toLowerCase();
  const forcePathStyle =
    rawForcePathStyle === "true" || rawForcePathStyle === "1"
      ? true
      : rawForcePathStyle === "false" || rawForcePathStyle === "0"
        ? false
        : Boolean(endpoint);

  const prefix = (
    targetEnv.BACKUP_S3_PREFIX?.trim() || "haihire-backups"
  ).replace(/^\/+|\/+$/g, "");
  const retentionDays = parsePositiveIntEnv(
    targetEnv.BACKUP_S3_RETENTION_DAYS,
    "30",
    "BACKUP_S3_RETENTION_DAYS",
  );

  const rawEncryptionKey = targetEnv.BACKUP_ENCRYPTION_KEY?.trim();
  const encryptionKey = rawEncryptionKey
    ? parseBackupEncryptionKey(rawEncryptionKey)
    : undefined;

  return {
    bucket,
    endpoint,
    region,
    accessKeyId,
    secretAccessKey,
    prefix: prefix || "haihire-backups",
    forcePathStyle,
    retentionDays,
    encryptionKey,
  };
}

/**
 * Creates an AWS SDK v3 S3 client compatible with Cloudflare R2, Backblaze B2, AWS S3, and MinIO.
 * Sets `WHEN_REQUIRED` checksum flags to avoid CRC32 rejections on non-AWS S3 providers.
 */
export function createOffsiteS3Client(config: OffsiteBackupConfig): S3Client {
  return new S3Client({
    ...(config.endpoint ? { endpoint: config.endpoint } : {}),
    region: config.region,
    forcePathStyle: config.forcePathStyle,
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
  });
}

function isHaiHireOffsiteBackupArtifact(key: string, prefix: string): boolean {
  if (!key.startsWith(`${prefix}/`)) return false;
  const baseName = key.slice(key.lastIndexOf("/") + 1);
  if (baseName === "manifest.json") return true;
  if (
    baseName.startsWith("haihire-db-") &&
    (baseName.endsWith(".dump") || baseName.endsWith(".dump.enc"))
  ) {
    return true;
  }
  if (
    baseName.startsWith("haihire-minio-") &&
    (baseName.endsWith(".tar.gz") || baseName.endsWith(".tar.gz.enc"))
  ) {
    return true;
  }
  return false;
}

/**
 * Uploads PostgreSQL custom `.dump` + Silo/MinIO `.tar.gz` (skipping redundant plain `.sql`)
 * plus a zero-PII SHA-256 `manifest.json` under `<prefix>/<timestamp>/`.
 */
export async function uploadBackupsOffsite(params: {
  config: OffsiteBackupConfig;
  timestamp: string;
  dbName: string;
  dumpPath: string;
  minioPath: string;
  client?: S3Client;
}): Promise<OffsiteUploadResult> {
  const { config, timestamp, dbName, dumpPath, minioPath } = params;
  const s3 = params.client ?? createOffsiteS3Client(config);
  const encrypted = Boolean(config.encryptionKey);
  const keyPrefix = `${config.prefix}/${timestamp}`;

  const artifacts = [
    { localPath: dumpPath, contentType: "application/octet-stream" },
    { localPath: minioPath, contentType: "application/gzip" },
  ];

  const tempDir = encrypted
    ? fs.mkdtempSync(path.join(os.tmpdir(), "haihire-backup-enc-"))
    : undefined;

  try {
    const manifestFiles: OffsiteManifestFile[] = [];
    const uploadedKeys: string[] = [];

    for (const artifact of artifacts) {
      const baseName = path.basename(artifact.localPath);
      const plaintextSizeBytes = fs.statSync(artifact.localPath).size;
      const plaintextSha256 = await computeFileSha256(artifact.localPath);

      let uploadPath = artifact.localPath;
      let uploadName = baseName;
      let uploadedSha256 = plaintextSha256;
      let contentType = artifact.contentType;

      if (config.encryptionKey && tempDir) {
        uploadName = `${baseName}.enc`;
        uploadPath = path.join(tempDir, uploadName);
        await encryptFileAes256Gcm(
          artifact.localPath,
          uploadPath,
          config.encryptionKey,
        );
        uploadedSha256 = await computeFileSha256(uploadPath);
        contentType = "application/octet-stream";
      }

      const sizeBytes = fs.statSync(uploadPath).size;
      const objectKey = `${keyPrefix}/${uploadName}`;

      const bodyStream = fs.createReadStream(uploadPath);
      try {
        await s3.send(
          new PutObjectCommand({
            Bucket: config.bucket,
            Key: objectKey,
            Body: bodyStream,
            ContentLength: sizeBytes,
            ContentType: contentType,
          }),
        );
      } finally {
        bodyStream.destroy();
      }

      uploadedKeys.push(objectKey);
      manifestFiles.push({
        name: uploadName,
        key: objectKey,
        sizeBytes,
        plaintextSizeBytes,
        plaintextSha256,
        uploadedSha256,
        contentType,
        encrypted,
      });
    }

    const manifest: OffsiteBackupManifest = {
      version: 1,
      timestamp,
      dbName,
      encrypted,
      encryptionAlgorithm: encrypted ? "aes-256-gcm" : null,
      files: manifestFiles,
    };

    const manifestKey = `${keyPrefix}/manifest.json`;
    const manifestBody = JSON.stringify(manifest, null, 2);
    await s3.send(
      new PutObjectCommand({
        Bucket: config.bucket,
        Key: manifestKey,
        Body: Buffer.from(manifestBody, "utf-8"),
        ContentLength: Buffer.byteLength(manifestBody, "utf-8"),
        ContentType: "application/json",
      }),
    );
    uploadedKeys.push(manifestKey);

    return {
      manifestKey,
      uploadedKeys,
      encrypted,
    };
  } finally {
    if (tempDir) {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  }
}

/**
 * Deletes expired HaiHire backup artifacts from the off-site S3 bucket based on `retentionDays`.
 * Only removes keys matching HaiHire's backup naming contract under `<prefix>/`.
 */
export async function pruneOffsiteBackups(
  config: OffsiteBackupConfig,
  client?: S3Client,
  nowMs: number = Date.now(),
): Promise<{ deletedCount: number }> {
  const s3 = client ?? createOffsiteS3Client(config);
  const cutoffMs = nowMs - config.retentionDays * 24 * 60 * 60 * 1000;
  const keysToDelete: string[] = [];
  let continuationToken: string | undefined;

  do {
    const response = await s3.send(
      new ListObjectsV2Command({
        Bucket: config.bucket,
        Prefix: `${config.prefix}/`,
        ContinuationToken: continuationToken,
      }),
    );

    for (const item of response.Contents ?? []) {
      const key = item.Key;
      const lastModifiedMs = item.LastModified?.getTime();
      if (!key || lastModifiedMs === undefined) continue;
      if (
        lastModifiedMs < cutoffMs &&
        isHaiHireOffsiteBackupArtifact(key, config.prefix)
      ) {
        keysToDelete.push(key);
      }
    }

    continuationToken = response.IsTruncated
      ? response.NextContinuationToken
      : undefined;
  } while (continuationToken);

  let deletedCount = 0;
  for (let i = 0; i < keysToDelete.length; i += 1000) {
    const batch = keysToDelete.slice(i, i + 1000);
    const result = await s3.send(
      new DeleteObjectsCommand({
        Bucket: config.bucket,
        Delete: {
          Objects: batch.map((Key) => ({ Key })),
          Quiet: false,
        },
      }),
    );

    if (result.Errors && result.Errors.length > 0) {
      const firstErr = result.Errors[0];
      throw new Error(
        `Off-site backup prune failed for ${result.Errors.length} object(s): ${firstErr.Key ?? "unknown"} (${firstErr.Code ?? "Error"}: ${firstErr.Message ?? "unknown"})`,
      );
    }

    deletedCount += batch.length;
  }

  return { deletedCount };
}
