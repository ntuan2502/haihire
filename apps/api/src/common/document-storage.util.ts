import { HttpException } from "@nestjs/common";
import type { Response } from "express";
import { APP_ERROR_CODES } from "@haihire/shared";
import type { MinioService } from "../minio/minio.service";
import type { AbuseGuardService } from "./abuse-guard.service";
import {
  AppBadRequestException,
  AppForbiddenException,
  AppNotFoundException,
  AppServiceUnavailableException,
} from "./app-exception";
import { fixUtf8String, resolveDocumentMimeType } from "./doc-utils";
import { sanitizeFilename, validateUploadedFile } from "./upload-utils";

export interface PreparedDocumentDownloadPayload {
  stream: NodeJS.ReadableStream;
  fileName: string;
  asciiFallback: string;
  encodedFileName: string;
  mimeType: string | null;
}

export async function uploadValidatedResumeDocument(
  minioService: MinioService,
  file: Express.Multer.File | undefined | null,
  organizationId?: string | null,
  abuseGuard?: AbuseGuardService,
): Promise<{
  url: string;
  fileName?: string;
  originalName: string;
  size: number;
  mimeType: string;
}> {
  if (!file) {
    throw new AppBadRequestException(
      APP_ERROR_CODES.DOCUMENT_FILE_REQUIRED,
      "No document file provided",
    );
  }

  validateUploadedFile(file);
  const cleanOriginalName = sanitizeFilename(
    fixUtf8String(file.originalname || "document.pdf"),
  );

  try {
    if (organizationId && abuseGuard) {
      await abuseGuard.assertOrgStorageQuota(organizationId, file.size);
    }
    const uploadResult = await minioService.uploadFile(
      file,
      "resumes",
      organizationId ?? undefined,
    );
    return {
      ...uploadResult,
      originalName: fixUtf8String(cleanOriginalName),
    };
  } catch (err) {
    if (err instanceof HttpException) {
      throw err;
    }
    throw new AppServiceUnavailableException(
      APP_ERROR_CODES.DOCUMENT_UPLOAD_FAILED,
      "Failed to upload document to storage service",
    );
  }
}

export async function fetchAuthorizedDocumentDownload(
  minioService: MinioService,
  params: {
    downloadUrl: string;
    rawFileName: string;
    matchedMimeType?: string | null;
    organizationId?: string | null;
  },
): Promise<PreparedDocumentDownloadPayload> {
  const cleanFileName = fixUtf8String(params.rawFileName);
  const asciiFallback = cleanFileName.replace(/[^\x20-\x7E]|["\\;]/g, "_");
  const encodedFileName = encodeURIComponent(cleanFileName);
  const mimeType = resolveDocumentMimeType(
    params.matchedMimeType,
    cleanFileName || params.downloadUrl,
  );

  let stream: NodeJS.ReadableStream;
  try {
    stream = await minioService.getObjectStream(
      params.downloadUrl,
      params.organizationId,
    );
  } catch (err: unknown) {
    if (err instanceof AppForbiddenException) {
      throw err;
    }
    throw new AppNotFoundException(
      APP_ERROR_CODES.DOCUMENT_RETRIEVE_FAILED,
      "Document file could not be retrieved from storage",
    );
  }

  return {
    stream,
    fileName: cleanFileName,
    asciiFallback,
    encodedFileName,
    mimeType,
  };
}

export function streamDocumentToResponse(
  res: Response,
  payload: Pick<
    PreparedDocumentDownloadPayload,
    "asciiFallback" | "encodedFileName" | "mimeType" | "stream"
  >,
  disposition?: string,
): void {
  const safeAsciiFallback = payload.asciiFallback.replace(
    /[^\x20-\x7E]|["\\;]/g,
    "_",
  );
  const dispType = disposition === "inline" ? "inline" : "attachment";
  res.setHeader(
    "Content-Disposition",
    `${dispType}; filename="${safeAsciiFallback}"; filename*=UTF-8''${payload.encodedFileName}`,
  );
  res.setHeader("Cache-Control", "no-store");
  if (payload.mimeType) {
    res.setHeader("Content-Type", payload.mimeType);
  }

  const { stream } = payload;
  if (typeof stream.on === "function") {
    stream.on("error", (err) => {
      if (!res.headersSent) {
        res.status(502).end();
      } else if (typeof res.destroy === "function") {
        res.destroy(err instanceof Error ? err : undefined);
      }
    });
  }
  if (typeof res.on === "function") {
    res.on("close", () => {
      const destroyable = stream as { destroy?: () => void };
      if (!res.writableEnded && typeof destroyable.destroy === "function") {
        destroyable.destroy();
      }
    });
  }

  stream.pipe(res);
}
