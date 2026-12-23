import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  CreateMultipartUploadCommand,
  DeleteObjectsCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  UploadPartCommand,
  type S3Client,
} from "../../apps/api/src/common/s3-client.ts";
import {
  createOffsiteS3Client,
  pruneOffsiteBackups,
  resolveOffsiteConfig,
  uploadBackupsOffsite,
  type OffsiteBackupManifest,
} from "../lib/backup-offsite.ts";

describe("backup-offsite", () => {
  const tempDirs: string[] = [];

  function makeTempDir(): string {
    const dir = mkdtempSync(join(tmpdir(), "haihire-backup-offsite-test-"));
    tempDirs.push(dir);
    return dir;
  }

  afterEach(() => {
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop();
      if (dir) rmSync(dir, { recursive: true, force: true });
    }
  });

  it("returns undefined when BACKUP_S3_BUCKET is unset", () => {
    expect(resolveOffsiteConfig({})).toBeUndefined();
    expect(resolveOffsiteConfig({ BACKUP_S3_BUCKET: "   " })).toBeUndefined();
  });

  it("validates required S3 credentials, retention days, and encryption key fail-closed", () => {
    expect(() =>
      resolveOffsiteConfig({ BACKUP_S3_BUCKET: "my-backups" }),
    ).toThrow(/BACKUP_S3_ACCESS_KEY_ID/);

    expect(() =>
      resolveOffsiteConfig({
        BACKUP_S3_BUCKET: "my-backups",
        BACKUP_S3_ACCESS_KEY_ID: "ak",
        BACKUP_S3_SECRET_ACCESS_KEY: "sk",
        BACKUP_S3_RETENTION_DAYS: "0",
      }),
    ).toThrow(/Invalid BACKUP_S3_RETENTION_DAYS/);

    expect(() =>
      resolveOffsiteConfig({
        BACKUP_S3_BUCKET: "my-backups",
        BACKUP_S3_ACCESS_KEY_ID: "ak",
        BACKUP_S3_SECRET_ACCESS_KEY: "sk",
        BACKUP_ENCRYPTION_KEY: "bad-key",
      }),
    ).toThrow(/Invalid BACKUP_ENCRYPTION_KEY/);
  });

  it("resolves R2/S3 defaults cleanly and configures WHEN_REQUIRED checksums", () => {
    const keyHex = randomBytes(32).toString("hex");
    const cfg = resolveOffsiteConfig({
      BACKUP_S3_BUCKET: "haihire-r2",
      BACKUP_S3_ENDPOINT: "https://acct.r2.cloudflarestorage.com",
      BACKUP_S3_ACCESS_KEY_ID: "ak",
      BACKUP_S3_SECRET_ACCESS_KEY: "sk",
      BACKUP_S3_PREFIX: "/prod/backups/",
      BACKUP_ENCRYPTION_KEY: keyHex,
    });

    expect(cfg).toBeDefined();
    expect(cfg?.region).toBe("auto");
    expect(cfg?.forcePathStyle).toBe(true);
    expect(cfg?.prefix).toBe("prod/backups");
    expect(cfg?.retentionDays).toBe(30);
    expect(cfg?.encryptionKey?.length).toBe(32);

    const client = createOffsiteS3Client(cfg!);
    expect(client.config.requestChecksumCalculation).toBeDefined();
  });

  it("uploads only .dump, minio.tar.gz, and SHA-256 manifest.json (skipping plain .sql)", async () => {
    const dir = makeTempDir();
    const dumpPath = join(dir, "haihire-db-haihire_prod-2026-12-22.dump");
    const minioPath = join(dir, "haihire-minio-2026-12-22.tar.gz");
    writeFileSync(dumpPath, Buffer.from("pg-custom-dump-bytes"));
    writeFileSync(minioPath, Buffer.from("gzipped-minio-bytes"));

    const uploaded = new Map<string, { contentType?: string; body: Buffer }>();
    const mockClient = {
      send: vi.fn(async (cmd: unknown) => {
        if (cmd instanceof PutObjectCommand) {
          const chunks: Buffer[] = [];
          const body = cmd.input.Body;
          if (Buffer.isBuffer(body)) {
            chunks.push(body);
          } else if (
            body &&
            typeof body === "object" &&
            Symbol.asyncIterator in body
          ) {
            for await (const chunk of body as AsyncIterable<Buffer>) {
              chunks.push(Buffer.from(chunk));
            }
          }
          uploaded.set(cmd.input.Key!, {
            contentType: cmd.input.ContentType,
            body: Buffer.concat(chunks),
          });
        }
        return {};
      }),
    } as unknown as S3Client;

    const cfg = resolveOffsiteConfig({
      BACKUP_S3_BUCKET: "haihire-backups-bucket",
      BACKUP_S3_ACCESS_KEY_ID: "ak",
      BACKUP_S3_SECRET_ACCESS_KEY: "sk",
    })!;

    const result = await uploadBackupsOffsite({
      config: cfg,
      timestamp: "2026-12-22T02-30-00-000Z",
      dbName: "haihire_prod",
      dumpPath,
      minioPath,
      client: mockClient,
    });

    expect(result.encrypted).toBe(false);
    expect(result.uploadedKeys).toHaveLength(3);
    expect(result.uploadedKeys.some((k) => k.endsWith(".sql"))).toBe(false);
    expect(result.manifestKey).toBe(
      "haihire-backups/2026-12-22T02-30-00-000Z/manifest.json",
    );

    const manifest = JSON.parse(
      uploaded.get(result.manifestKey)!.body.toString("utf-8"),
    ) as OffsiteBackupManifest;
    expect(manifest.encrypted).toBe(false);
    expect(manifest.encryptionAlgorithm).toBeNull();
    expect(manifest.files).toHaveLength(2);
    expect(manifest.files[0].plaintextSha256).toBe(
      manifest.files[0].uploadedSha256,
    );
  });

  it("encrypts off-site artifacts with AES-256-GCM when BACKUP_ENCRYPTION_KEY is set", async () => {
    const dir = makeTempDir();
    const dumpPath = join(dir, "haihire-db-haihire_prod-2026-12-22.dump");
    const minioPath = join(dir, "haihire-minio-2026-12-22.tar.gz");
    writeFileSync(dumpPath, Buffer.from("sensitive-dump-bytes"));
    writeFileSync(minioPath, Buffer.from("sensitive-cv-bytes"));

    const uploaded = new Map<string, Buffer>();
    const mockClient = {
      send: vi.fn(async (cmd: unknown) => {
        if (cmd instanceof PutObjectCommand) {
          const chunks: Buffer[] = [];
          const body = cmd.input.Body;
          if (Buffer.isBuffer(body)) {
            chunks.push(body);
          } else if (
            body &&
            typeof body === "object" &&
            Symbol.asyncIterator in body
          ) {
            for await (const chunk of body as AsyncIterable<Buffer>) {
              chunks.push(Buffer.from(chunk));
            }
          }
          uploaded.set(cmd.input.Key!, Buffer.concat(chunks));
        }
        return {};
      }),
    } as unknown as S3Client;

    const cfg = resolveOffsiteConfig({
      BACKUP_S3_BUCKET: "haihire-backups-bucket",
      BACKUP_S3_ACCESS_KEY_ID: "ak",
      BACKUP_S3_SECRET_ACCESS_KEY: "sk",
      BACKUP_ENCRYPTION_KEY: randomBytes(32).toString("hex"),
    })!;

    const result = await uploadBackupsOffsite({
      config: cfg,
      timestamp: "2026-12-22T02-30-00-000Z",
      dbName: "haihire_prod",
      dumpPath,
      minioPath,
      client: mockClient,
    });

    expect(result.encrypted).toBe(true);
    const encDumpKey = result.uploadedKeys.find((k) => k.endsWith(".dump.enc"));
    const encMinioKey = result.uploadedKeys.find((k) =>
      k.endsWith(".tar.gz.enc"),
    );
    expect(encDumpKey).toBeDefined();
    expect(encMinioKey).toBeDefined();
    expect(uploaded.get(encDumpKey!)!.subarray(0, 4).toString("ascii")).toBe(
      "HHBK",
    );

    const manifest = JSON.parse(
      uploaded.get(result.manifestKey)!.toString("utf-8"),
    ) as OffsiteBackupManifest;
    expect(manifest.encrypted).toBe(true);
    expect(manifest.encryptionAlgorithm).toBe("aes-256-gcm");
    expect(manifest.files[0].plaintextSha256).not.toBe(
      manifest.files[0].uploadedSha256,
    );
  });

  it("prunes only expired HaiHire backup keys across paginated ListObjectsV2 responses", async () => {
    const nowMs = Date.UTC(2026, 11, 22, 2, 30, 0);
    const oldDate = new Date(nowMs - 40 * 24 * 60 * 60 * 1000);
    const recentDate = new Date(nowMs - 5 * 24 * 60 * 60 * 1000);

    const deletedKeys: string[] = [];
    const mockClient = {
      send: vi.fn(async (cmd: unknown) => {
        if (cmd instanceof ListObjectsV2Command) {
          if (!cmd.input.ContinuationToken) {
            return {
              IsTruncated: true,
              NextContinuationToken: "page-2",
              Contents: [
                {
                  Key: "haihire-backups/2026-11-01T02-30-00-000Z/haihire-db-prod.dump.enc",
                  LastModified: oldDate,
                },
                {
                  Key: "haihire-backups/2026-11-01T02-30-00-000Z/unrelated-note.txt",
                  LastModified: oldDate,
                },
                {
                  Key: "haihire-backups/staging/2026-11-01T02-30-00-000Z/haihire-db-staging.dump",
                  LastModified: oldDate,
                },
              ],
            };
          }
          return {
            IsTruncated: false,
            Contents: [
              {
                Key: "haihire-backups/2026-11-01T02-30-00-000Z/manifest.json",
                LastModified: oldDate,
              },
              {
                Key: "haihire-backups/2026-12-17T02-30-00-000Z/haihire-minio-new.tar.gz.enc",
                LastModified: recentDate,
              },
            ],
          };
        }
        if (cmd instanceof DeleteObjectsCommand) {
          for (const obj of cmd.input.Delete?.Objects ?? []) {
            if (obj.Key) deletedKeys.push(obj.Key);
          }
          return { Errors: [] };
        }
        return {};
      }),
    } as unknown as S3Client;

    const cfg = resolveOffsiteConfig({
      BACKUP_S3_BUCKET: "haihire-backups-bucket",
      BACKUP_S3_ACCESS_KEY_ID: "ak",
      BACKUP_S3_SECRET_ACCESS_KEY: "sk",
      BACKUP_S3_RETENTION_DAYS: "30",
    })!;

    const res = await pruneOffsiteBackups(cfg, mockClient, nowMs);
    expect(res.deletedCount).toBe(2);
    expect(deletedKeys).toEqual([
      "haihire-backups/2026-11-01T02-30-00-000Z/haihire-db-prod.dump.enc",
      "haihire-backups/2026-11-01T02-30-00-000Z/manifest.json",
    ]);
  });

  it("fails closed when DeleteObjects returns partial errors", async () => {
    const nowMs = Date.UTC(2026, 11, 22, 2, 30, 0);
    const oldDate = new Date(nowMs - 40 * 24 * 60 * 60 * 1000);

    const mockClient = {
      send: vi.fn(async (cmd: unknown) => {
        if (cmd instanceof ListObjectsV2Command) {
          return {
            IsTruncated: false,
            Contents: [
              {
                Key: "haihire-backups/2026-11-01T02-30-00-000Z/haihire-db-prod.dump",
                LastModified: oldDate,
              },
            ],
          };
        }
        if (cmd instanceof DeleteObjectsCommand) {
          return {
            Errors: [
              {
                Key: "haihire-backups/2026-11-01T02-30-00-000Z/haihire-db-prod.dump",
                Code: "AccessDenied",
                Message: "Forbidden",
              },
            ],
          };
        }
        return {};
      }),
    } as unknown as S3Client;

    const cfg = resolveOffsiteConfig({
      BACKUP_S3_BUCKET: "haihire-backups-bucket",
      BACKUP_S3_ACCESS_KEY_ID: "ak",
      BACKUP_S3_SECRET_ACCESS_KEY: "sk",
    })!;

    await expect(pruneOffsiteBackups(cfg, mockClient, nowMs)).rejects.toThrow(
      /AccessDenied/,
    );
  });

  it("rejects plain-HTTP endpoints unless opt-in and encryption key are both present", () => {
    expect(() =>
      resolveOffsiteConfig({
        BACKUP_S3_BUCKET: "local-test",
        BACKUP_S3_ENDPOINT: "http://minio.local:9000",
        BACKUP_S3_ACCESS_KEY_ID: "ak",
        BACKUP_S3_SECRET_ACCESS_KEY: "sk",
      }),
    ).toThrow(/Insecure plain-HTTP/);

    expect(() =>
      resolveOffsiteConfig({
        BACKUP_S3_BUCKET: "local-test",
        BACKUP_S3_ENDPOINT: "http://minio.local:9000",
        BACKUP_S3_ACCESS_KEY_ID: "ak",
        BACKUP_S3_SECRET_ACCESS_KEY: "sk",
        BACKUP_S3_ALLOW_INSECURE_HTTP: "true",
      }),
    ).toThrow(/Insecure plain-HTTP/);

    expect(() =>
      resolveOffsiteConfig({
        BACKUP_S3_BUCKET: "local-test",
        BACKUP_S3_ENDPOINT: "ftp://example.com",
        BACKUP_S3_ACCESS_KEY_ID: "ak",
        BACKUP_S3_SECRET_ACCESS_KEY: "sk",
      }),
    ).toThrow(/Unsupported BACKUP_S3_ENDPOINT protocol/);

    const allowed = resolveOffsiteConfig({
      BACKUP_S3_BUCKET: "local-test",
      BACKUP_S3_ENDPOINT: "http://minio.local:9000",
      BACKUP_S3_ACCESS_KEY_ID: "ak",
      BACKUP_S3_SECRET_ACCESS_KEY: "sk",
      BACKUP_S3_ALLOW_INSECURE_HTTP: "true",
      BACKUP_ENCRYPTION_KEY: randomBytes(32).toString("hex"),
    });
    expect(allowed?.endpoint).toBe("http://minio.local:9000");
  });

  it("uses streaming multipart upload when archive exceeds threshold and aborts on failure", async () => {
    const dir = makeTempDir();
    const dumpPath = join(dir, "haihire-db-haihire_prod-2026-12-22.dump");
    const minioPath = join(dir, "haihire-minio-2026-12-22.tar.gz");
    writeFileSync(dumpPath, Buffer.alloc(120, 0x41));
    writeFileSync(minioPath, Buffer.alloc(20, 0x42));

    const partNumbers: number[] = [];
    let completed = false;
    const mockClient = {
      send: vi.fn(async (cmd: unknown) => {
        if (cmd instanceof CreateMultipartUploadCommand) {
          return { UploadId: "upl-1" };
        }
        if (cmd instanceof UploadPartCommand) {
          partNumbers.push(cmd.input.PartNumber!);
          return { ETag: `"etag-${cmd.input.PartNumber}"` };
        }
        if (cmd instanceof CompleteMultipartUploadCommand) {
          completed = true;
          return {};
        }
        return {};
      }),
    } as unknown as S3Client;

    const cfg = resolveOffsiteConfig({
      BACKUP_S3_BUCKET: "haihire-backups-bucket",
      BACKUP_S3_ACCESS_KEY_ID: "ak",
      BACKUP_S3_SECRET_ACCESS_KEY: "sk",
    })!;

    await uploadBackupsOffsite({
      config: cfg,
      timestamp: "2026-12-22T02-30-00-000Z",
      dbName: "haihire_prod",
      dumpPath,
      minioPath,
      client: mockClient,
      multipartThresholdBytes: 50,
      multipartPartSizeBytes: 50,
    });

    expect(partNumbers).toEqual([1, 2, 3]);
    expect(completed).toBe(true);

    // Abort on part failure
    let aborted = false;
    const failingClient = {
      send: vi.fn(async (cmd: unknown) => {
        if (cmd instanceof CreateMultipartUploadCommand) {
          return { UploadId: "upl-fail" };
        }
        if (cmd instanceof UploadPartCommand) {
          const body = cmd.input.Body;
          if (body && typeof body === "object" && "destroy" in body) {
            (body as { destroy: () => void }).destroy();
          }
          throw new Error("network reset");
        }
        if (cmd instanceof AbortMultipartUploadCommand) {
          aborted = true;
          return {};
        }
        return {};
      }),
    } as unknown as S3Client;

    await expect(
      uploadBackupsOffsite({
        config: cfg,
        timestamp: "2026-12-22T02-30-00-000Z",
        dbName: "haihire_prod",
        dumpPath,
        minioPath,
        client: failingClient,
        multipartThresholdBytes: 50,
        multipartPartSizeBytes: 50,
      }),
    ).rejects.toThrow(/network reset/);
    expect(aborted).toBe(true);
    await new Promise((r) => setTimeout(r, 15));
  });
});
