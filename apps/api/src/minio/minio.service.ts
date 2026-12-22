import { Inject, Injectable, Logger, Optional } from "@nestjs/common";
import type { OnModuleInit } from "@nestjs/common";
import type Redis from "ioredis";
import { randomUUID } from "node:crypto";
import { extname } from "node:path";
import type { Readable } from "node:stream";
import { REDIS_CLIENT } from "../redis/redis.module";
import { env } from "../config/env";
import {
  AppBadRequestException,
  AppForbiddenException,
} from "../common/app-exception";
import {
  DeleteObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  bodyToNodeReadable,
  bucketExists,
  createS3Client,
  ensureBucketExists,
  getSignedUrl,
  type S3Client,
} from "../common/s3-client";
import { APP_ERROR_CODES } from "@haihire/shared";

const STORAGE_USAGE_CACHE_TTL_SECONDS = 60;
const CONDITIONAL_INCRBY_LUA =
  "if redis.call('EXISTS', KEYS[1]) == 1 then return redis.call('INCRBY', KEYS[1], ARGV[1]) end return -1";

export interface UploadResult {
  url: string;
  fileName: string;
  originalName: string;
  size: number;
  mimeType: string;
}
@Injectable()
export class MinioService implements OnModuleInit {
  private readonly logger = new Logger(MinioService.name);
  private client: S3Client;
  private bucketName: string;
  private publicUrl: string;
  constructor(
    @Optional()
    @Inject(REDIS_CLIENT)
    private readonly redis?: Redis,
  ) {
    this.bucketName = env.MINIO_BUCKET_NAME;
    this.publicUrl = env.MINIO_PUBLIC_URL;
    this.client = createS3Client({
      endPoint: env.MINIO_ENDPOINT,
      port: env.MINIO_PORT,
      useSSL: env.MINIO_USE_SSL,
      accessKey: env.MINIO_ACCESS_KEY,
      secretKey: env.MINIO_SECRET_KEY,
    });
  }
  async onModuleInit() {
    try {
      const created = await ensureBucketExists(this.client, this.bucketName);
      if (created) {
        this.logger.log(
          `Bucket '${this.bucketName}' created (private access).`,
        );
      }
      this.logger.log(
        `S3 storage successfully connected to bucket: ${this.bucketName}`,
      );
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : String(error);
      this.logger.warn(`S3 storage initialization notice: ${msg}`);
    }
  }
  async checkHealth(): Promise<boolean> {
    try {
      return await bucketExists(this.client, this.bucketName);
    } catch {
      return false;
    }
  }
  private async putNamespacedFile(
    file: Express.Multer.File,
    namespacePrefix: string,
    folder: string,
    allowedExtensions: ReadonlySet<string>,
  ): Promise<UploadResult> {
    const ext = extname(file.originalname).toLowerCase();
    if (!ext || !allowedExtensions.has(ext)) {
      throw new AppBadRequestException(
        APP_ERROR_CODES.DOCUMENT_UPLOAD_FAILED,
        `Disallowed or missing file extension: ${ext || "(none)"}`,
      );
    }
    const uniqueFileName = `${namespacePrefix}${folder}/${Date.now()}-${randomUUID()}${ext}`;
    try {
      await this.client.send(
        new PutObjectCommand({
          Bucket: this.bucketName,
          Key: uniqueFileName,
          Body: file.buffer,
          ContentLength: file.size,
          ContentType: file.mimetype,
        }),
      );
    } catch (error: unknown) {
      this.logger.error(
        `Failed to upload object '${uniqueFileName}' to S3 storage`,
        error,
      );
      throw error;
    }
    const url = `${this.publicUrl}/${this.bucketName}/${uniqueFileName}`;
    return {
      url,
      fileName: uniqueFileName,
      originalName: file.originalname,
      size: file.size,
      mimeType: file.mimetype,
    };
  }
  private getStorageCacheKey(safeTenant: string): string {
    return `haihire:org_storage_bytes:${safeTenant}`;
  }

  private async invalidateTenantStorageCache(
    safeTenant: string,
  ): Promise<void> {
    if (!this.redis || !safeTenant) return;
    try {
      await this.redis.del(this.getStorageCacheKey(safeTenant));
    } catch {
      // Best-effort cache invalidation
    }
  }

  async getTenantUsageBytes(tenantOrgId: string): Promise<number> {
    const safeTenant = tenantOrgId?.trim().replace(/[^a-zA-Z0-9_-]/g, "") || "";
    if (!safeTenant) return 0;

    const cacheKey = this.getStorageCacheKey(safeTenant);
    if (this.redis) {
      try {
        const cached = await this.redis.get(cacheKey);
        if (cached !== null) {
          const parsed = Number(cached);
          if (Number.isFinite(parsed) && parsed >= 0) {
            return parsed;
          }
        }
      } catch {
        // Fall through to live S3 scan on Redis error
      }
    }

    const prefix = `tenants/${safeTenant}/`;
    let totalBytes = 0;
    let continuationToken: string | undefined;
    do {
      const response = await this.client.send(
        new ListObjectsV2Command({
          Bucket: this.bucketName,
          Prefix: prefix,
          ContinuationToken: continuationToken,
        }),
      );
      for (const obj of response.Contents ?? []) {
        if (obj.Key && !obj.Key.endsWith("/")) {
          totalBytes +=
            typeof obj.Size === "number" && obj.Size > 0 ? obj.Size : 0;
        }
      }
      continuationToken = response.IsTruncated
        ? response.NextContinuationToken
        : undefined;
    } while (continuationToken);

    if (this.redis) {
      try {
        await this.redis.set(
          cacheKey,
          String(totalBytes),
          "EX",
          STORAGE_USAGE_CACHE_TTL_SECONDS,
        );
      } catch {
        // Best-effort cache population
      }
    }

    return totalBytes;
  }

  async uploadFile(
    file: Express.Multer.File,
    folder = "resumes",
    tenantOrgId?: string | null,
    allowedExtensions: ReadonlySet<string> = new Set([".pdf"]),
  ): Promise<UploadResult> {
    if (!tenantOrgId || !tenantOrgId.trim()) {
      throw new AppBadRequestException(
        APP_ERROR_CODES.TENANT_ID_REQUIRED_FOR_UPLOAD,
        "Tenant organization ID is required for file uploads to enforce tenant namespace isolation.",
      );
    }
    const safeTenant = tenantOrgId.trim().replace(/[^a-zA-Z0-9_-]/g, "");
    if (!safeTenant) {
      throw new AppBadRequestException(
        APP_ERROR_CODES.TENANT_ID_REQUIRED_FOR_UPLOAD,
        "Tenant organization ID is required for file uploads to enforce tenant namespace isolation.",
      );
    }
    const result = await this.putNamespacedFile(
      file,
      `tenants/${safeTenant}/`,
      folder,
      allowedExtensions,
    );
    if (this.redis && result.size > 0) {
      try {
        await this.redis.eval(
          CONDITIONAL_INCRBY_LUA,
          1,
          this.getStorageCacheKey(safeTenant),
          String(result.size),
        );
      } catch {
        // Best-effort cache update
      }
    }
    return result;
  }
  async uploadUserFile(
    file: Express.Multer.File,
    userId: string,
    folder = "avatars",
    allowedExtensions: ReadonlySet<string> = new Set([
      ".png",
      ".jpg",
      ".jpeg",
      ".webp",
    ]),
  ): Promise<UploadResult> {
    const safeUserId = userId?.trim().replace(/[^a-zA-Z0-9_-]/g, "") || "";
    if (!safeUserId) {
      throw new AppBadRequestException(
        APP_ERROR_CODES.VALIDATION_ERROR,
        "User ID is required for user file uploads.",
      );
    }
    return this.putNamespacedFile(
      file,
      `users/${safeUserId}/`,
      folder,
      allowedExtensions,
    );
  }
  getClient(): S3Client {
    return this.client;
  }
  getBucketName(): string {
    return this.bucketName;
  }
  async deleteTenantPrefix(tenantOrgId: string): Promise<number> {
    const safeTenant = tenantOrgId?.trim().replace(/[^a-zA-Z0-9_-]/g, "") || "";
    if (!safeTenant) {
      throw new AppForbiddenException(
        APP_ERROR_CODES.FORBIDDEN,
        "Access denied: missing organization context",
      );
    }
    const prefix = `tenants/${safeTenant}/`;
    const objectNames: string[] = [];
    let continuationToken: string | undefined;
    do {
      const response = await this.client.send(
        new ListObjectsV2Command({
          Bucket: this.bucketName,
          Prefix: prefix,
          ContinuationToken: continuationToken,
        }),
      );
      for (const obj of response.Contents ?? []) {
        if (obj.Key && !obj.Key.endsWith("/")) {
          objectNames.push(obj.Key);
        }
      }
      continuationToken = response.IsTruncated
        ? response.NextContinuationToken
        : undefined;
    } while (continuationToken);
    if (objectNames.length === 0) return 0;
    try {
      const chunkSize = 1000;
      for (let i = 0; i < objectNames.length; i += chunkSize) {
        const chunk = objectNames.slice(i, i + chunkSize);
        const delResult = await this.client.send(
          new DeleteObjectsCommand({
            Bucket: this.bucketName,
            Delete: {
              Objects: chunk.map((Key) => ({ Key })),
              Quiet: true,
            },
          }),
        );
        if (delResult.Errors && delResult.Errors.length > 0) {
          const first = delResult.Errors[0];
          throw new Error(
            `Failed to delete object '${first?.Key ?? "unknown"}': ${first?.Message ?? first?.Code ?? "Unknown S3 error"}`,
          );
        }
      }
    } catch (error: unknown) {
      this.logger.error(
        `Failed to delete tenant objects under '${prefix}'`,
        error,
      );
      throw error;
    }
    await this.invalidateTenantStorageCache(safeTenant);
    return objectNames.length;
  }
  async deleteFile(fileName: string): Promise<void> {
    try {
      await this.client.send(
        new DeleteObjectCommand({
          Bucket: this.bucketName,
          Key: fileName,
        }),
      );
    } catch (error: unknown) {
      this.logger.error(
        `Failed to delete file '${fileName}' from S3 storage`,
        error,
      );
      throw error;
    }
    const tenantMatch = fileName.match(/^tenants\/([a-zA-Z0-9_-]+)\//);
    if (tenantMatch?.[1]) {
      await this.invalidateTenantStorageCache(tenantMatch[1]);
    }
  }
  extractObjectName(urlOrPath: string): string {
    if (!urlOrPath) return "";
    let clean = urlOrPath.trim();
    try {
      if (clean.startsWith("http://") || clean.startsWith("https://")) {
        const parsed = new URL(clean);
        clean = parsed.pathname;
      }
    } catch {
      // not a full url, keep as path
    }
    // Normalize slashes
    clean = clean.replace(/\\/g, "/");
    // Strip leading slashes
    clean = clean.replace(/^\/+/, "");
    // Strip bucketName prefix if present
    if (clean.startsWith(`${this.bucketName}/`)) {
      clean = clean.slice(this.bucketName.length + 1);
    }
    // Prevent directory traversal (including percent-encoded sequences)
    let decoded = clean;
    try {
      decoded = decodeURIComponent(clean);
    } catch {
      // keep raw path if malformed URI sequence
    }
    if (clean.includes("..") || decoded.includes("..")) {
      throw new AppBadRequestException(
        APP_ERROR_CODES.VALIDATION_ERROR,
        "Invalid object path: directory traversal not allowed",
      );
    }
    return clean;
  }
  assertTenantAccess(objectName: string, tenantOrgId?: string | null): void {
    const safeTenant = tenantOrgId?.trim().replace(/[^a-zA-Z0-9_-]/g, "") || "";
    if (!safeTenant) {
      throw new AppForbiddenException(
        APP_ERROR_CODES.FORBIDDEN,
        "Access denied: missing organization context",
      );
    }
    const expectedPrefix = `tenants/${safeTenant}/`;
    if (!objectName.startsWith(expectedPrefix)) {
      throw new AppForbiddenException(
        APP_ERROR_CODES.FORBIDDEN,
        "Access denied: file does not belong to this organization",
      );
    }
  }
  assertUserAccess(objectName: string, userId: string): void {
    const safeUserId = userId?.trim().replace(/[^a-zA-Z0-9_-]/g, "") || "";
    if (!safeUserId) {
      throw new AppForbiddenException(
        APP_ERROR_CODES.FORBIDDEN,
        "Access denied: missing user context",
      );
    }
    const expectedPrefix = `users/${safeUserId}/`;
    if (!objectName.startsWith(expectedPrefix)) {
      throw new AppForbiddenException(
        APP_ERROR_CODES.FORBIDDEN,
        "Access denied: file does not belong to this user",
      );
    }
  }
  async getObjectStream(
    urlOrPath: string,
    tenantOrgId?: string | null,
  ): Promise<Readable> {
    const objectName = this.extractObjectName(urlOrPath);
    this.assertTenantAccess(objectName, tenantOrgId);
    const response = await this.client.send(
      new GetObjectCommand({
        Bucket: this.bucketName,
        Key: objectName,
      }),
    );
    return bodyToNodeReadable(response.Body);
  }
  async getUserObjectStream(
    urlOrPath: string,
    userId: string,
  ): Promise<Readable> {
    const objectName = this.extractObjectName(urlOrPath);
    this.assertUserAccess(objectName, userId);
    const response = await this.client.send(
      new GetObjectCommand({
        Bucket: this.bucketName,
        Key: objectName,
      }),
    );
    return bodyToNodeReadable(response.Body);
  }
  async getPresignedUrl(
    urlOrPath: string,
    expirySeconds = 3600,
    tenantOrgId?: string | null,
  ): Promise<string> {
    const objectName = this.extractObjectName(urlOrPath);
    this.assertTenantAccess(objectName, tenantOrgId);
    return await getSignedUrl(
      this.client,
      new GetObjectCommand({
        Bucket: this.bucketName,
        Key: objectName,
      }),
      { expiresIn: expirySeconds },
    );
  }
  getFileUrl(fileName: string): string {
    return `${this.publicUrl}/${this.bucketName}/${fileName}`;
  }
}
