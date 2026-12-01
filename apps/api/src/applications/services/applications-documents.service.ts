import { Inject, Injectable, Optional } from "@nestjs/common";
import crypto from "node:crypto";
import {
  APP_ERROR_CODES,
  isScreeningFileAnswer,
  type CandidateDocument,
} from "@haihire/shared";
import {
  AppBadRequestException,
  AppForbiddenException,
  AppNotFoundException,
  AppServiceUnavailableException,
} from "../../common/app-exception";
import { PrismaService, runInTransaction } from "../../prisma/prisma.service";
import { MinioService } from "../../minio/minio.service";
import { ActivitiesService } from "../../activities/activities.service";
import {
  validateUploadedFile,
  sanitizeFilename,
} from "../../common/upload-utils";
import { fixUtf8String, resolveDocumentMimeType } from "../../common/doc-utils";
import { toTimestamp, toInstant } from "../../common/date.util";
import { hasRemainingDocumentUrlReference } from "../../common/document-ref";
import { EventsService } from "../../events/events.service";
import { ApplicationsQueryService } from "./applications-query.service";

@Injectable()
export class ApplicationsDocumentsService {
  private readonly query: ApplicationsQueryService;

  constructor(
    @Inject(PrismaService)
    private readonly prisma: PrismaService,
    @Inject(MinioService)
    private readonly minioService: MinioService,
    @Optional()
    @Inject(ActivitiesService)
    private readonly activitiesService?: ActivitiesService,
    @Optional()
    @Inject(ApplicationsQueryService)
    queryService?: ApplicationsQueryService,
    @Optional()
    @Inject(EventsService)
    private readonly eventsService?: EventsService,
  ) {
    this.query =
      queryService || new ApplicationsQueryService(prisma, activitiesService);
  }

  async uploadDocument(
    id: string,
    file: Express.Multer.File,
    documentType = "Resume",
    tenantOrgId?: string | null,
  ) {
    const existing = await this.query.findOne(id, tenantOrgId);
    const targetOrgId =
      existing.job?.organizationId ||
      existing.candidate?.organizationId ||
      tenantOrgId;
    if (tenantOrgId && targetOrgId && targetOrgId !== tenantOrgId) {
      throw new AppForbiddenException(
        APP_ERROR_CODES.APPLICATION_INVALID_ORGANIZATION,
        "Access denied: application belongs to another organization.",
      );
    }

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

    let uploadResult: {
      url: string;
      fileName?: string;
      originalName: string;
      size: number;
      mimeType: string;
    };

    try {
      uploadResult = await this.minioService.uploadFile(
        file,
        "resumes",
        targetOrgId,
      );
      uploadResult.originalName = cleanOriginalName;
    } catch {
      throw new AppServiceUnavailableException(
        APP_ERROR_CODES.DOCUMENT_UPLOAD_FAILED,
        "Failed to upload document to storage service",
      );
    }

    const newDocId = crypto.randomUUID();
    const cleanDocName = fixUtf8String(uploadResult.originalName);

    try {
      await runInTransaction(this.prisma, async (tx) => {
        if (existing.candidateId) {
          try {
            const cand = await tx.candidate.findFirst({
              where: { id: existing.candidateId },
              select: { id: true, organizationId: true },
            });
            if (cand) {
              await tx.candidateDocument.create({
                data: {
                  id: newDocId,
                  candidateId: cand.id,
                  organizationId: cand.organizationId,
                  name: cleanDocName,
                  url: uploadResult.url,
                  size: uploadResult.size ?? null,
                  mimeType: uploadResult.mimeType ?? null,
                  type: documentType || "Resume",
                  updatedAt: toInstant(),
                },
              });
            }
          } catch {
            // ignore if mock or table unavailable in test
          }
        }

        await tx.application.update({
          where: { id },
          data: {
            resumeUrl: uploadResult.url,
            resumeFileName: cleanDocName,
            resumeFileSize: uploadResult.size ?? null,
            resumeMimeType: uploadResult.mimeType ?? null,
          },
        });
      });
    } catch (err) {
      const cleanupKey = uploadResult.fileName || uploadResult.url;
      if (cleanupKey) {
        await this.minioService
          .deleteFile?.(cleanupKey)
          ?.catch(() => undefined);
      }
      throw err;
    }

    const orgId =
      existing.job?.organizationId ||
      existing.candidate?.organizationId ||
      tenantOrgId;
    if (orgId) {
      this.eventsService?.emit({
        type: "APPLICATIONS_CHANGED",
        organizationId: orgId,
        data: { applicationId: id },
      });
      this.eventsService?.emit({
        type: "CANDIDATES_CHANGED",
        organizationId: orgId,
        data: { candidateId: existing.candidateId },
      });
    }

    return this.query.findOne(id, tenantOrgId);
  }

  async prepareDocumentDownload(
    id: string,
    targetUrl?: string,
    targetName?: string,
    tenantOrgId?: string | null,
    currentUser?: { id?: string; name?: string } | null,
  ) {
    const app = await this.query.findOne(id, tenantOrgId);

    const downloadUrl = targetUrl || app.resumeUrl;
    if (!downloadUrl) {
      throw new AppNotFoundException(
        APP_ERROR_CODES.DOCUMENT_NOT_FOUND,
        "Document not found",
      );
    }

    // SSRF prevention: Verify that targetUrl belongs to this application
    let matchedDocMimeType: string | null | undefined = app.resumeMimeType;
    if (targetUrl) {
      const targetObj = this.minioService.extractObjectName(targetUrl);
      const allowedEntries: Array<{ url: string; mimeType?: string | null }> =
        [];
      if (app.resumeUrl) {
        allowedEntries.push({
          url: app.resumeUrl,
          mimeType: app.resumeMimeType,
        });
      }
      if (app.candidate?.resumeUrl) {
        allowedEntries.push({ url: app.candidate.resumeUrl });
      }
      if (Array.isArray(app.screeningAnswers)) {
        for (const item of app.screeningAnswers) {
          if (
            item &&
            typeof item === "object" &&
            isScreeningFileAnswer((item as { answer?: unknown }).answer)
          ) {
            const fileAnswer = (
              item as { answer: { url: string; mimeType: string } }
            ).answer;
            allowedEntries.push({
              url: fileAnswer.url,
              mimeType: fileAnswer.mimeType,
            });
          }
        }
      }
      if (app.candidateId) {
        try {
          const candDocs = await this.getCandidateDocuments(app.candidateId);
          for (const doc of candDocs) {
            if (doc?.url) {
              allowedEntries.push({ url: doc.url, mimeType: doc.mimeType });
            }
          }
        } catch {
          // ignore
        }
      }

      const matchedEntry = allowedEntries.find(
        (entry) =>
          entry.url === targetUrl ||
          this.minioService.extractObjectName(entry.url) === targetObj,
      );
      if (!matchedEntry) {
        throw new AppForbiddenException(
          APP_ERROR_CODES.DOCUMENT_NOT_FOUND,
          "Access denied: specified document does not belong to this application.",
          { id },
        );
      }
      matchedDocMimeType = matchedEntry.mimeType ?? matchedDocMimeType;
    }

    const rawName = targetName || app.resumeFileName || "document.pdf";
    const cleanFileName = fixUtf8String(rawName);
    const asciiFallback = cleanFileName.replace(/[^\x20-\x7E]|["\\;]/g, "_");
    const encodedFileName = encodeURIComponent(cleanFileName);
    const resolvedMimeType = resolveDocumentMimeType(
      matchedDocMimeType,
      cleanFileName || downloadUrl,
    );

    const appOrgId =
      app?.job?.organizationId ||
      app?.candidate?.organizationId ||
      tenantOrgId ||
      null;

    let stream: NodeJS.ReadableStream;
    try {
      stream = await this.minioService.getObjectStream(downloadUrl, appOrgId);
    } catch (err: unknown) {
      if (err instanceof AppForbiddenException) {
        throw err;
      }
      throw new AppNotFoundException(
        APP_ERROR_CODES.DOCUMENT_RETRIEVE_FAILED,
        "Document file could not be retrieved from storage",
      );
    }

    if (currentUser?.id && app.candidateId && this.activitiesService) {
      const appOrgId =
        app?.job?.organizationId || app?.candidate?.organizationId || "default";
      this.activitiesService
        .createActivity({
          organizationId: appOrgId,
          candidateId: app.candidateId,
          applicationId: app.id,
          type: "NOTE_ADDED",
          title: "Document Downloaded",
          description: `Document "${cleanFileName}" was downloaded by ${currentUser.name || "recruiter"}`,
          actorId: currentUser.id,
          actorName: currentUser.name || "Recruiter",
          metadata: {
            action: "DOWNLOAD_DOCUMENT",
            subType: "DOCUMENT_DOWNLOADED",
            fileName: cleanFileName,
            userName: currentUser.name || "Recruiter",
            documentUrl: downloadUrl,
            applicationId: app.id,
          },
        })
        .catch(() => {});
    }

    return {
      app,
      downloadUrl,
      cleanFileName,
      asciiFallback,
      encodedFileName,
      mimeType: resolvedMimeType,
      stream,
    };
  }

  async deleteDocument(
    id: string,
    opts?: { documentId?: string; url?: string },
    tenantOrgId?: string | null,
  ) {
    const app = await this.query.findOne(id, tenantOrgId);

    const organizationId =
      app.job?.organizationId || app.candidate?.organizationId;
    if (!organizationId) {
      throw new AppForbiddenException(
        APP_ERROR_CODES.APPLICATION_INVALID_ORGANIZATION,
        "Application organization is required to delete documents",
      );
    }

    const isSyntheticId =
      opts?.documentId === `doc-${id}` ||
      opts?.documentId === `doc-${app.candidateId}`;

    const deleteWhere = opts?.documentId
      ? isSyntheticId
        ? opts?.url
          ? {
              url: opts.url,
              candidateId: app.candidateId,
              organizationId,
            }
          : null
        : {
            id: opts.documentId,
            candidateId: app.candidateId,
            organizationId,
          }
      : opts?.url
        ? {
            url: opts.url,
            candidateId: app.candidateId,
            organizationId,
          }
        : null;

    let docsToDelete: Array<{ url: string }> = [];
    if (deleteWhere) {
      docsToDelete = await this.prisma.candidateDocument.findMany({
        where: deleteWhere,
        select: { url: true },
      });
    }

    let urlsToDeleteFromMinio: string[] = [];

    await runInTransaction(this.prisma, async (tx) => {
      if (deleteWhere) {
        await tx.candidateDocument.deleteMany({
          where: deleteWhere,
        });
      }

      await tx.application.update({
        where: { id },
        data: {
          resumeUrl: null,
          resumeFileName: null,
          resumeFileSize: null,
          resumeMimeType: null,
        },
      });

      const targetDeletedUrl = opts?.url || app.resumeUrl;
      if (
        app.candidate?.resumeUrl &&
        targetDeletedUrl &&
        app.candidate.resumeUrl === targetDeletedUrl &&
        (isSyntheticId ||
          (!opts?.documentId && !opts?.url) ||
          opts?.url === app.candidate.resumeUrl) &&
        typeof tx.candidate?.update === "function"
      ) {
        await tx.candidate.update({
          where: { id: app.candidateId },
          data: {
            resumeUrl: null,
            resumeFileName: null,
            resumeFileSize: null,
            resumeMimeType: null,
          },
        });
      }

      const candidateUrlsToCheck = new Set<string>();
      for (const doc of docsToDelete) {
        if (doc.url) candidateUrlsToCheck.add(doc.url);
      }
      if (app.resumeUrl) {
        candidateUrlsToCheck.add(app.resumeUrl);
      }

      const unreferenced: string[] = [];
      for (const url of candidateUrlsToCheck) {
        if (
          !(await hasRemainingDocumentUrlReference(tx, organizationId, url))
        ) {
          unreferenced.push(url);
        }
      }
      urlsToDeleteFromMinio = unreferenced;
    });

    if (
      urlsToDeleteFromMinio.length > 0 &&
      typeof this.minioService?.extractObjectName === "function" &&
      typeof this.minioService?.deleteFile === "function"
    ) {
      for (const url of urlsToDeleteFromMinio) {
        const objectName = this.minioService.extractObjectName(url);
        if (!objectName) continue;
        if (typeof this.minioService?.assertTenantAccess === "function") {
          try {
            this.minioService.assertTenantAccess(objectName, organizationId);
          } catch {
            continue;
          }
        }
        await this.minioService.deleteFile(objectName).catch(() => {});
      }
    }

    this.eventsService?.emit({
      type: "APPLICATIONS_CHANGED",
      organizationId,
      data: { applicationId: id },
    });
    this.eventsService?.emit({
      type: "CANDIDATES_CHANGED",
      organizationId,
      data: { candidateId: app.candidateId },
    });

    return this.query.findOne(id, tenantOrgId);
  }

  async getCandidateDocuments(
    candidateId: string,
    organizationId?: string | null,
  ): Promise<CandidateDocument[]> {
    try {
      const queried = await this.prisma.candidateDocument.findMany({
        where: {
          candidateId,
          ...(organizationId ? { organizationId } : {}),
        },
        select: {
          id: true,
          candidateId: true,
          organizationId: true,
          name: true,
          url: true,
          size: true,
          mimeType: true,
          type: true,
          createdAt: true,
        },
      });
      return queried.map((d) => ({
        ...d,
        createdAt: d.createdAt
          ? new Date(toTimestamp(d.createdAt)).toISOString()
          : new Date().toISOString(),
      }));
    } catch {
      return [];
    }
  }
}
