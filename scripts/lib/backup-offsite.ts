import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  CreateMultipartUploadCommand,
  DeleteObjectsCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
  UploadPartCommand,
} from "../../apps/api/src/common/s3-client.ts";
import {
  computeFileSha256,
  encryptFileAes256Gcm,
  parseBackupEncryptionKey,
} from "./backup-crypto.ts";

export const MULTIPART_THRESHOLD_BYTES = 64 * 1024 * 1024; // 64 MiB
export const MULTIPART_PART_SIZE_BYTES = 16 * 1024 * 1024; // 16 MiB (>5 MiB S3 min)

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

function validateOffsiteEndpoint(
  rawEndpoint: string,
  targetEnv: Record<string, string | undefined>,
  hasEncryptionKey: boolean,
): string {
  let parsed: URL;
  try {
    parsed = new URL(rawEndpoint);
  } catch {
    throw new Error(
      `Invalid BACKUP_S3_ENDPOINT '${rawEndpoint}'. Expected a valid HTTPS URL.`,
    );
  }

  if (parsed.protocol === "https:") {
    return rawEndpoint;
  }

  if (parsed.protocol === "http:") {
    const rawAllow =
      targetEnv.BACKUP_S3_ALLOW_INSECURE_HTTP?.trim().toLowerCase();
    const allowInsecureHttp = rawAllow === "true" || rawAllow === "1";
    if (!allowInsecureHttp || !hasEncryptionKey) {
      throw new Error(
        "Insecure plain-HTTP BACKUP_S3_ENDPOINT is rejected by default. Use https://, or set BACKUP_S3_ALLOW_INSECURE_HTTP=true together with BACKUP_ENCRYPTION_KEY for local/private testing.",
      );
    }
    return rawEndpoint;
  }

  throw new Error(
    `Unsupported BACKUP_S3_ENDPOINT protocol '${parsed.protocol}'. Expected https://.`,
  );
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

  const rawEncryptionKey = targetEnv.BACKUP_ENCRYPTION_KEY?.trim();
  const encryptionKey = rawEncryptionKey
    ? parseBackupEncryptionKey(rawEncryptionKey)
    : undefined;

  const rawEndpoint = targetEnv.BACKUP_S3_ENDPOINT?.trim() || undefined;
  const endpoint = rawEndpoint
    ? validateOffsiteEndpoint(rawEndpoint, targetEnv, Boolean(encryptionKey))
    : undefined;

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
  const expectedPrefix = `${prefix}/`;
  if (!key.startsWith(expectedPrefix)) return false;
  const remainder = key.slice(expectedPrefix.length);
  const parts = remainder.split("/");
  if (parts.length !== 2) return false;
  const [runDir, baseName] = parts;
  if (!/^\d{4}-\d{2}-\d{2}T/.test(runDir)) return false;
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

async function uploadFileMultipart(params: {
  s3: S3Client;
  bucket: string;
  key: string;
  filePath: string;
  fileSize: number;
  contentType: string;
  partSize: number;
}): Promise<void> {
  const { s3, bucket, key, filePath, fileSize, contentType, partSize } = params;
  const createRes = await s3.send(
    new CreateMultipartUploadCommand({
      Bucket: bucket,
      Key: key,
      ContentType: contentType,
    }),
  );

  const uploadId = createRes.UploadId;
  if (!uploadId) {
    throw new Error(
      `Failed to initiate multipart upload for '${key}': missing UploadId.`,
    );
  }

  const parts: Array<{ ETag?: string; PartNumber: number }> = [];
  try {
    let offset = 0;
    let partNumber = 1;
    while (offset < fileSize) {
      const end = Math.min(offset + partSize - 1, fileSize - 1);
      const partLength = end - offset + 1;
      const bodyStream = fs.createReadStream(filePath, {
        start: offset,
        end,
      });
      bodyStream.on("error", () => {
        // Handled via s3.send rejection / finally cleanup
      });
      try {
        const partRes = await s3.send(
          new UploadPartCommand({
            Bucket: bucket,
            Key: key,
            UploadId: uploadId,
            PartNumber: partNumber,
            Body: bodyStream,
            ContentLength: partLength,
          }),
        );
        parts.push({ ETag: partRes.ETag, PartNumber: partNumber });
      } finally {
        if (!bodyStream.destroyed) {
          bodyStream.destroy();
        }
      }
      offset = end + 1;
      partNumber += 1;
    }

    await s3.send(
      new CompleteMultipartUploadCommand({
        Bucket: bucket,
        Key: key,
        UploadId: uploadId,
        MultipartUpload: { Parts: parts },
      }),
    );
  } catch (err) {
    try {
      await s3.send(
        new AbortMultipartUploadCommand({
          Bucket: bucket,
          Key: key,
          UploadId: uploadId,
        }),
      );
    } catch {
      // Best-effort abort; rethrow original upload failure
    }
    throw err;
  }
}

/**
 * Uploads PostgreSQL custom `.dump` + Silo/MinIO `.tar.gz` (skipping redundant plain `.sql`)
 * plus a zero-PII SHA-256 `manifest.json` under `<prefix>/<timestamp>/`.
 * Automatically switches to streaming multipart upload when an archive exceeds the threshold.
 */
export async function uploadBackupsOffsite(params: {
  config: OffsiteBackupConfig;
  timestamp: string;
  dbName: string;
  dumpPath: string;
  minioPath: string;
  client?: S3Client;
  multipartThresholdBytes?: number;
  multipartPartSizeBytes?: number;
}): Promise<OffsiteUploadResult> {
  const { config, timestamp, dbName, dumpPath, minioPath } = params;
  const s3 = params.client ?? createOffsiteS3Client(config);
  const encrypted = Boolean(config.encryptionKey);
  const keyPrefix = `${config.prefix}/${timestamp}`;
  const multipartThreshold =
    params.multipartThresholdBytes ?? MULTIPART_THRESHOLD_BYTES;
  const partSize = params.multipartPartSizeBytes ?? MULTIPART_PART_SIZE_BYTES;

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

      if (sizeBytes > multipartThreshold) {
        await uploadFileMultipart({
          s3,
          bucket: config.bucket,
          key: objectKey,
          filePath: uploadPath,
          fileSize: sizeBytes,
          contentType,
          partSize,
        });
      } else {
        const bodyStream = fs.createReadStream(uploadPath);
        bodyStream.on("error", () => {
          // Handled via s3.send rejection / finally cleanup
        });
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
          if (!bodyStream.destroyed) {
            bodyStream.destroy();
          }
        }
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
