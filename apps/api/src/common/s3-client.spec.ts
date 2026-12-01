import { Readable } from "node:stream";
import { describe, expect, it, vi } from "vitest";
import {
  CreateBucketCommand,
  HeadBucketCommand,
  bodyToNodeReadable,
  bucketExists,
  buildS3Endpoint,
  createS3Client,
  ensureBucketExists,
  isS3BucketAlreadyExistsError,
  isS3NotFoundError,
  type S3Client,
} from "./s3-client";

describe("s3-client helpers", () => {
  describe("buildS3Endpoint", () => {
    it("formats HTTP endpoint with non-default port", () => {
      expect(buildS3Endpoint("localhost", 9000, false)).toBe(
        "http://localhost:9000",
      );
    });

    it("omits default ports 80 for HTTP and 443 for HTTPS", () => {
      expect(buildS3Endpoint("s3.internal", 80, false)).toBe(
        "http://s3.internal",
      );
      expect(buildS3Endpoint("s3.internal", 443, true)).toBe(
        "https://s3.internal",
      );
    });

    it("formats HTTPS endpoint with custom port and normalizes existing URLs", () => {
      expect(buildS3Endpoint("s3.internal", 9443, true)).toBe(
        "https://s3.internal:9443",
      );
      expect(buildS3Endpoint("https://s3.internal/", 443, true)).toBe(
        "https://s3.internal",
      );
      expect(buildS3Endpoint("http://minio/", 9000, false)).toBe(
        "http://minio:9000",
      );
    });
  });

  describe("createS3Client", () => {
    it("configures path-style access and WHEN_REQUIRED checksum modes", async () => {
      const client = createS3Client({
        endPoint: "localhost",
        port: 9000,
        useSSL: false,
        accessKey: "minioadmin",
        secretKey: "minioadmin",
      });

      expect(client.config.forcePathStyle).toBe(true);
      await expect(client.config.requestChecksumCalculation()).resolves.toBe(
        "WHEN_REQUIRED",
      );
      await expect(client.config.responseChecksumValidation()).resolves.toBe(
        "WHEN_REQUIRED",
      );
      await expect(client.config.region()).resolves.toBe("us-east-1");
    });
  });

  describe("error classifiers and bucket helpers", () => {
    it("identifies S3 not-found and bucket-already-exists errors", () => {
      expect(isS3NotFoundError({ $metadata: { httpStatusCode: 404 } })).toBe(
        true,
      );
      expect(isS3NotFoundError({ name: "NotFound" })).toBe(true);
      expect(isS3NotFoundError({ Code: "NoSuchBucket" })).toBe(true);
      expect(isS3NotFoundError(new Error("ECONNREFUSED"))).toBe(false);

      expect(
        isS3BucketAlreadyExistsError({ name: "BucketAlreadyOwnedByYou" }),
      ).toBe(true);
      expect(
        isS3BucketAlreadyExistsError({ $metadata: { httpStatusCode: 409 } }),
      ).toBe(true);
      expect(isS3BucketAlreadyExistsError({ name: "AccessDenied" })).toBe(
        false,
      );
    });

    it("bucketExists returns true when HeadBucket succeeds, false on 404, and rethrows unexpected errors", async () => {
      const send = vi
        .fn()
        .mockResolvedValueOnce({})
        .mockRejectedValueOnce({
          name: "NotFound",
          $metadata: { httpStatusCode: 404 },
        })
        .mockRejectedValueOnce(new Error("Network timeout"));
      const client = { send } as unknown as S3Client;

      await expect(bucketExists(client, "haihire-resumes")).resolves.toBe(true);
      expect(send.mock.calls[0]?.[0]).toBeInstanceOf(HeadBucketCommand);

      await expect(bucketExists(client, "haihire-resumes")).resolves.toBe(
        false,
      );
      await expect(bucketExists(client, "haihire-resumes")).rejects.toThrow(
        "Network timeout",
      );
    });

    it("ensureBucketExists skips CreateBucket when present, creates when missing, and tolerates race", async () => {
      const existingSend = vi.fn().mockResolvedValueOnce({});
      await expect(
        ensureBucketExists(
          { send: existingSend } as unknown as S3Client,
          "haihire-resumes",
        ),
      ).resolves.toBe(false);
      expect(existingSend).toHaveBeenCalledTimes(1);

      const createSend = vi
        .fn()
        .mockRejectedValueOnce({ $metadata: { httpStatusCode: 404 } })
        .mockResolvedValueOnce({});
      await expect(
        ensureBucketExists(
          { send: createSend } as unknown as S3Client,
          "haihire-resumes",
        ),
      ).resolves.toBe(true);
      expect(createSend.mock.calls[1]?.[0]).toBeInstanceOf(CreateBucketCommand);

      const raceSend = vi
        .fn()
        .mockRejectedValueOnce({ name: "NoSuchBucket" })
        .mockRejectedValueOnce({ name: "BucketAlreadyOwnedByYou" });
      await expect(
        ensureBucketExists(
          { send: raceSend } as unknown as S3Client,
          "haihire-resumes",
        ),
      ).resolves.toBe(false);
    });
  });

  describe("bodyToNodeReadable", () => {
    it("passes through Node Readable streams, converts Web streams, and rejects empty bodies", () => {
      const nodeStream = Readable.from(["hello"]);
      expect(bodyToNodeReadable(nodeStream)).toBe(nodeStream);

      const webStream = new ReadableStream({
        start(controller) {
          controller.enqueue(new TextEncoder().encode("ok"));
          controller.close();
        },
      });
      const converted = bodyToNodeReadable({
        transformToWebStream: () => webStream,
      });
      expect(converted).toBeInstanceOf(Readable);

      expect(() => bodyToNodeReadable(undefined)).toThrow(
        "did not contain a readable body stream",
      );
    });
  });
});
