import { Readable } from "node:stream";
import type { ReadableStream as NodeWebReadableStream } from "node:stream/web";
import {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  CreateBucketCommand,
  CreateMultipartUploadCommand,
  DeleteObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadBucketCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
  UploadPartCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

export {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  CreateBucketCommand,
  CreateMultipartUploadCommand,
  DeleteObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadBucketCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
  UploadPartCommand,
  getSignedUrl,
};

export interface S3ConnectionOptions {
  endPoint: string;
  port: number;
  useSSL: boolean;
  accessKey: string;
  secretKey: string;
  region?: string;
}

/**
 * Builds a normalized S3 HTTP(S) endpoint URL, omitting redundant default ports (`80`/`443`).
 */
export function buildS3Endpoint(
  endPoint: string,
  port: number,
  useSSL: boolean,
): string {
  const trimmed = endPoint.trim().replace(/\/+$/, "");
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    const parsed = new URL(trimmed);
    if (
      !parsed.port &&
      !(
        (parsed.protocol === "https:" && port === 443) ||
        (parsed.protocol === "http:" && port === 80)
      )
    ) {
      parsed.port = String(port);
    }
    return parsed.toString().replace(/\/+$/, "");
  }
  const protocol = useSSL ? "https" : "http";
  const omitPort = (useSSL && port === 443) || (!useSSL && port === 80);
  return omitPort
    ? `${protocol}://${trimmed}`
    : `${protocol}://${trimmed}:${port}`;
}

/**
 * Creates a path-style AWS SDK v3 S3 client preconfigured for self-hosted S3 servers (`pgsty/silo`).
 */
export function createS3Client(options: S3ConnectionOptions): S3Client {
  return new S3Client({
    endpoint: buildS3Endpoint(options.endPoint, options.port, options.useSSL),
    region: options.region || "us-east-1",
    forcePathStyle: true,
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
    credentials: {
      accessKeyId: options.accessKey,
      secretAccessKey: options.secretKey,
    },
  });
}

function getS3ErrorShape(err: unknown): {
  statusCode?: number;
  name?: string;
  code?: string;
} {
  if (!err || typeof err !== "object") return {};
  const record = err as {
    name?: unknown;
    Code?: unknown;
    code?: unknown;
    $metadata?: { httpStatusCode?: unknown };
  };
  return {
    statusCode:
      typeof record.$metadata?.httpStatusCode === "number"
        ? record.$metadata.httpStatusCode
        : undefined,
    name: typeof record.name === "string" ? record.name : undefined,
    code:
      typeof record.Code === "string"
        ? record.Code
        : typeof record.code === "string"
          ? record.code
          : undefined,
  };
}

/**
 * Returns true when an S3 error indicates a missing bucket or object (`404` / `NotFound` / `NoSuchBucket` / `NoSuchKey`).
 */
export function isS3NotFoundError(err: unknown): boolean {
  const { statusCode, name, code } = getS3ErrorShape(err);
  if (statusCode === 404) return true;
  const tag = code || name;
  return tag === "NotFound" || tag === "NoSuchBucket" || tag === "NoSuchKey";
}

/**
 * Returns true when bucket creation races with an already-present bucket.
 */
export function isS3BucketAlreadyExistsError(err: unknown): boolean {
  const { statusCode, name, code } = getS3ErrorShape(err);
  if (statusCode === 409) return true;
  const tag = code || name;
  return tag === "BucketAlreadyOwnedByYou" || tag === "BucketAlreadyExists";
}

/**
 * Checks whether an S3 bucket exists via `HeadBucketCommand`, returning `false` only for 404 / NotFound errors.
 */
export async function bucketExists(
  client: S3Client,
  bucket: string,
): Promise<boolean> {
  try {
    await client.send(new HeadBucketCommand({ Bucket: bucket }));
    return true;
  } catch (err: unknown) {
    if (isS3NotFoundError(err)) {
      return false;
    }
    throw err;
  }
}

/**
 * Ensures an S3 bucket exists, creating it if absent and tolerating concurrent creation races.
 * Returns `true` when this call created the bucket, or `false` when it already existed.
 */
export async function ensureBucketExists(
  client: S3Client,
  bucket: string,
): Promise<boolean> {
  const exists = await bucketExists(client, bucket);
  if (exists) {
    return false;
  }
  try {
    await client.send(new CreateBucketCommand({ Bucket: bucket }));
    return true;
  } catch (err: unknown) {
    if (isS3BucketAlreadyExistsError(err)) {
      return false;
    }
    throw err;
  }
}

/**
 * Normalizes an AWS SDK v3 `GetObjectCommandOutput.Body` into a Node.js `Readable` stream.
 */
export function bodyToNodeReadable(body: unknown): Readable {
  if (body instanceof Readable) {
    return body;
  }
  if (
    body &&
    typeof body === "object" &&
    "transformToWebStream" in body &&
    typeof (body as { transformToWebStream: unknown }).transformToWebStream ===
      "function"
  ) {
    const webStream = (
      body as { transformToWebStream: () => NodeWebReadableStream }
    ).transformToWebStream();
    return Readable.fromWeb(webStream);
  }
  if (
    body &&
    typeof body === "object" &&
    "getReader" in body &&
    typeof (body as { getReader: unknown }).getReader === "function"
  ) {
    return Readable.fromWeb(body as NodeWebReadableStream);
  }
  throw new Error(
    "S3 GetObject response did not contain a readable body stream.",
  );
}
