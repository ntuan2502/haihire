import { HttpStatus } from "@nestjs/common";
import { APP_ERROR_CODES } from "@haihire/shared";
import { PassThrough } from "node:stream";
import { describe, expect, it, vi } from "vitest";
import type { Response } from "express";
import { AppException, AppServiceUnavailableException } from "./app-exception";
import type { MinioService } from "../minio/minio.service";
import type { AbuseGuardService } from "./abuse-guard.service";
import {
  streamDocumentToResponse,
  uploadValidatedResumeDocument,
} from "./document-storage.util";

describe("streamDocumentToResponse", () => {
  it("sets Cache-Control: no-store alongside Content-Disposition and Content-Type", () => {
    const setHeader = vi.fn();
    const res = new PassThrough() as unknown as Response & {
      setHeader: ReturnType<typeof vi.fn>;
      headersSent: boolean;
    };
    res.setHeader = setHeader;
    res.headersSent = false;

    const stream = new PassThrough();
    streamDocumentToResponse(res, {
      stream,
      asciiFallback: "resume.pdf",
      encodedFileName: "resume.pdf",
      mimeType: "application/pdf",
    });

    expect(setHeader).toHaveBeenCalledWith("Cache-Control", "no-store");
    expect(setHeader).toHaveBeenCalledWith(
      "Content-Disposition",
      "attachment; filename=\"resume.pdf\"; filename*=UTF-8''resume.pdf",
    );
    expect(setHeader).toHaveBeenCalledWith("Content-Type", "application/pdf");
    stream.end();
  });
});

describe("uploadValidatedResumeDocument", () => {
  const validPdf = {
    originalname: "resume.pdf",
    mimetype: "application/pdf",
    buffer: Buffer.from("%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF"),
    size: 40,
  } as Express.Multer.File;

  it("checks AbuseGuardService quota and rethrows HttpException intact", async () => {
    const minio = { uploadFile: vi.fn() } as unknown as MinioService;
    const abuseGuard = {
      assertOrgStorageQuota: vi
        .fn()
        .mockRejectedValue(
          new AppException(
            APP_ERROR_CODES.ORG_STORAGE_QUOTA_EXCEEDED,
            "Quota exceeded",
            HttpStatus.PAYLOAD_TOO_LARGE,
            { limitMb: 500 },
          ),
        ),
    } as unknown as AbuseGuardService;

    await expect(
      uploadValidatedResumeDocument(minio, validPdf, "org-1", abuseGuard),
    ).rejects.toMatchObject({
      code: APP_ERROR_CODES.ORG_STORAGE_QUOTA_EXCEEDED,
    });
    expect(minio.uploadFile).not.toHaveBeenCalled();

    const minioHttpErr = {
      uploadFile: vi
        .fn()
        .mockRejectedValue(
          new AppException(
            APP_ERROR_CODES.ORG_STORAGE_QUOTA_EXCEEDED,
            "Quota exceeded",
            HttpStatus.PAYLOAD_TOO_LARGE,
          ),
        ),
    } as unknown as MinioService;
    await expect(
      uploadValidatedResumeDocument(minioHttpErr, validPdf, "org-1"),
    ).rejects.toMatchObject({
      code: APP_ERROR_CODES.ORG_STORAGE_QUOTA_EXCEEDED,
    });
  });

  it("maps non-HTTP quota I/O errors to 503 DOCUMENT_UPLOAD_FAILED", async () => {
    const minio = { uploadFile: vi.fn() } as unknown as MinioService;
    const abuseGuard = {
      assertOrgStorageQuota: vi
        .fn()
        .mockRejectedValue(new Error("S3 ListObjectsV2 failed")),
    } as unknown as AbuseGuardService;

    await expect(
      uploadValidatedResumeDocument(minio, validPdf, "org-1", abuseGuard),
    ).rejects.toSatisfy(
      (err: unknown) =>
        err instanceof AppServiceUnavailableException &&
        err.code === APP_ERROR_CODES.DOCUMENT_UPLOAD_FAILED &&
        err.getStatus() === HttpStatus.SERVICE_UNAVAILABLE,
    );
    expect(minio.uploadFile).not.toHaveBeenCalled();
  });
});
