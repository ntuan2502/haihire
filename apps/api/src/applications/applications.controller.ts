import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Optional,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Request,
  Res,
  UploadedFile,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { AuthGuard } from "@nestjs/passport";
import { Throttle } from "@nestjs/throttler";
import { RolesGuard } from "../auth/roles.guard";
import {
  RequireAnyPermission,
  RequirePermission,
} from "../auth/require-permission.decorator";
import type { Response } from "express";
import { AnyFilesInterceptor, FileInterceptor } from "@nestjs/platform-express";
import {
  ApplicationsService,
  type ApplicationViewScopeOptions,
} from "./applications.service";
import { AiScoringService } from "../ai/ai-scoring.service";
import { streamDocumentToResponse } from "../common/document-storage.util";
import { resumeFileFilter } from "../common/upload-utils";
import { DtoPipe } from "../common/dto-validation.pipe";
import {
  optionalDocumentDispositionQuery,
  optionalDocumentUrlQuery,
  optionalNonNegativeIntQuery,
  optionalPositiveIntQuery,
  optionalQueryString,
  optionalSourcingTimeRangeQuery,
  optionalUuidQuery,
  requiredDocumentNameQuery,
  requiredDocumentUrlQuery,
} from "../common/query-schemas";
import { ActiveTenantGuard } from "../common/guards/active-tenant.guard";
import { TenantGuard } from "../common/guards/tenant.guard";
import { OptionalJwtAuthGuard } from "../auth/optional-jwt-auth.guard";
import {
  AppBadRequestException,
  AppForbiddenException,
} from "../common/app-exception";
import { env } from "../config/env";
import {
  APP_ERROR_CODES,
  batchAiScoreSchema,
  MAX_APPLICATION_UPLOAD_FILES,
  MAX_RESUME_FILE_SIZE_BYTES,
  noteContentSchema,
  publicApplySchema,
  queryApplicationsSchema,
  updateApplicationCandidateSchema,
  updateApplicationStageSchema,
  type BatchAiScoreInput,
  type NoteContentSchema,
  type PublicApplySchema,
  type QueryApplicationsSchema,
  type TimeRangeFilter,
  type UpdateApplicationCandidateSchema,
  type UpdateApplicationStageSchema,
} from "@haihire/shared";
import { PermissionResolverService } from "../auth/permission-resolver.service";
import {
  resolveUserWorkspacePermission,
  resolveWorkspaceReadScope,
  type WorkspacePermissionUser,
} from "../auth/workspace-permission.util";
import { CaptchaService, extractRequestIp } from "../common/captcha.service";

@Controller("applications")
export class ApplicationsController {
  constructor(
    @Inject(ApplicationsService)
    private readonly applicationsService: ApplicationsService,
    @Optional()
    @Inject(PermissionResolverService)
    private readonly permissionResolver?: PermissionResolverService,
    @Optional()
    @Inject(AiScoringService)
    private readonly aiScoringService?: AiScoringService,
    @Optional()
    @Inject(CaptchaService)
    private readonly captchaService?: CaptchaService,
  ) {}

  private async resolveApplicationReadScope(
    req?: { user?: WorkspacePermissionUser },
    fallbackOrgId?: string,
  ): Promise<{
    fullCandidateAccess: boolean;
    scope?: ApplicationViewScopeOptions;
  }> {
    const user = req?.user;
    const [readScope, canViewCandidates] = await Promise.all([
      resolveWorkspaceReadScope(this.permissionResolver, user, fallbackOrgId),
      resolveUserWorkspacePermission(
        this.permissionResolver,
        user,
        "candidate:view",
        fallbackOrgId,
      ),
    ]);

    if (!readScope.canViewAllApplications && !user?.id) {
      throw new AppForbiddenException(
        APP_ERROR_CODES.FORBIDDEN,
        "Access denied: user identity required for scoped application access.",
      );
    }

    const { assignedInterviewerId, interviewerFilterId } = readScope;
    const fullCandidateAccess =
      canViewCandidates || !readScope.canViewAllApplications;
    const scope =
      assignedInterviewerId || interviewerFilterId
        ? {
            ...(assignedInterviewerId ? { assignedInterviewerId } : {}),
            ...(interviewerFilterId ? { interviewerFilterId } : {}),
          }
        : undefined;

    return { fullCandidateAccess, scope };
  }

  private async resolveAssignedInterviewerId(
    user: WorkspacePermissionUser | undefined,
    fallbackOrgId?: string,
    requireAssignedPermission = false,
  ): Promise<string | undefined> {
    const readScope = await resolveWorkspaceReadScope(
      this.permissionResolver,
      user,
      fallbackOrgId,
    );
    if (readScope.canViewAllApplications) {
      return undefined;
    }
    if (requireAssignedPermission && !readScope.canViewAssignedApplications) {
      throw new AppForbiddenException(
        APP_ERROR_CODES.FORBIDDEN,
        "Access denied: insufficient permissions to access this application.",
      );
    }
    if (!user?.id) {
      throw new AppForbiddenException(
        APP_ERROR_CODES.FORBIDDEN,
        "Access denied: user identity required for scoped application access.",
      );
    }
    return user.id;
  }

  @Get()
  @UseGuards(AuthGuard("jwt"), ActiveTenantGuard, TenantGuard, RolesGuard)
  @RequireAnyPermission("application:view", "application:view_assigned")
  async listPaginated(
    @Request() req: { user?: WorkspacePermissionUser },
    @Query(DtoPipe(queryApplicationsSchema)) query?: QueryApplicationsSchema,
  ) {
    const { fullCandidateAccess, scope } =
      await this.resolveApplicationReadScope(req, query?.organizationId);
    const listOptions = {
      page: query?.page,
      limit: query?.limit,
      search: query?.search,
      jobId: query?.jobId,
      stage: query?.stage,
      score: query?.score,
      sortBy: query?.sortBy,
      sortOrder: query?.sortOrder,
    };
    return scope
      ? this.applicationsService.listPaginated(
          query?.organizationId,
          listOptions,
          req?.user?.organizationId,
          fullCandidateAccess,
          scope,
        )
      : this.applicationsService.listPaginated(
          query?.organizationId,
          listOptions,
          req?.user?.organizationId,
          fullCandidateAccess,
        );
  }

  @Get("stats")
  @UseGuards(AuthGuard("jwt"), ActiveTenantGuard, TenantGuard, RolesGuard)
  @RequireAnyPermission("application:view", "application:view_assigned")
  async getStats(
    @Request() req: { user?: WorkspacePermissionUser },
    @Query("organizationId", DtoPipe(optionalUuidQuery))
    organizationId?: string,
    @Query("timeRange", DtoPipe(optionalSourcingTimeRangeQuery))
    timeRange?: TimeRangeFilter,
  ) {
    const assignedInterviewerId = await this.resolveAssignedInterviewerId(
      req?.user,
      organizationId,
    );
    if (timeRange) {
      return this.applicationsService.getStats(
        organizationId,
        req?.user?.organizationId,
        assignedInterviewerId ?? null,
        timeRange,
      );
    }
    return assignedInterviewerId
      ? this.applicationsService.getStats(
          organizationId,
          req?.user?.organizationId,
          assignedInterviewerId,
        )
      : this.applicationsService.getStats(
          organizationId,
          req?.user?.organizationId,
        );
  }

  @Get("job/:jobId")
  @UseGuards(AuthGuard("jwt"), ActiveTenantGuard, RolesGuard)
  @RequireAnyPermission("application:view", "application:view_assigned")
  async findByJob(
    @Param("jobId", new ParseUUIDPipe()) jobId: string,
    @Query("limit", DtoPipe(optionalPositiveIntQuery)) limit?: number,
    @Query("offset", DtoPipe(optionalNonNegativeIntQuery)) offset?: number,
    @Request() req?: { user?: WorkspacePermissionUser },
  ) {
    const { fullCandidateAccess, scope } =
      await this.resolveApplicationReadScope(req);
    return scope
      ? this.applicationsService.findByJob(
          jobId,
          req?.user?.organizationId || undefined,
          { limit, offset },
          fullCandidateAccess,
          scope,
        )
      : this.applicationsService.findByJob(
          jobId,
          req?.user?.organizationId || undefined,
          { limit, offset },
          fullCandidateAccess,
        );
  }

  @Post("job/:jobId/ai-score-batch")
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @UseGuards(AuthGuard("jwt"), ActiveTenantGuard, RolesGuard)
  @RequirePermission("application:update")
  async triggerJobBatchAiScore(
    @Param("jobId", new ParseUUIDPipe()) jobId: string,
    @Body(DtoPipe(batchAiScoreSchema)) dto: BatchAiScoreInput,
    @Request() req: { user?: { organizationId?: string | null } },
  ) {
    const organizationId = req?.user?.organizationId;
    if (!organizationId || !this.aiScoringService) {
      throw new AppBadRequestException(
        APP_ERROR_CODES.AI_NOT_CONFIGURED,
        "AI scoring is not available for this organization.",
      );
    }
    return this.aiScoringService.enqueueJobPendingScores(
      organizationId,
      jobId,
      dto.limit,
    );
  }

  @Post(":id/ai-score")
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @UseGuards(AuthGuard("jwt"), ActiveTenantGuard, RolesGuard)
  @RequirePermission("application:update")
  async triggerApplicationAiScore(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Request() req: { user?: { organizationId?: string | null } },
  ) {
    const organizationId = req?.user?.organizationId;
    if (!organizationId || !this.aiScoringService) {
      throw new AppBadRequestException(
        APP_ERROR_CODES.AI_NOT_CONFIGURED,
        "AI scoring is not available for this organization.",
      );
    }
    return this.aiScoringService.enqueueApplicationScore(organizationId, id);
  }

  @Get(":id")
  @UseGuards(AuthGuard("jwt"), ActiveTenantGuard, RolesGuard)
  @RequireAnyPermission("application:view", "application:view_assigned")
  async findOne(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Request() req: { user?: WorkspacePermissionUser },
  ) {
    const { fullCandidateAccess, scope } =
      await this.resolveApplicationReadScope(req);
    return scope
      ? this.applicationsService.findOne(
          id,
          req?.user?.organizationId,
          fullCandidateAccess,
          scope,
        )
      : this.applicationsService.findOne(
          id,
          req?.user?.organizationId,
          fullCandidateAccess,
        );
  }

  @Throttle({
    default: { limit: env.NODE_ENV === "production" ? 10 : 100, ttl: 60000 },
  })
  @Post("apply")
  @UseGuards(OptionalJwtAuthGuard)
  @UseInterceptors(
    AnyFilesInterceptor({
      limits: {
        fileSize: MAX_RESUME_FILE_SIZE_BYTES,
        files: MAX_APPLICATION_UPLOAD_FILES,
      },
      fileFilter: resumeFileFilter,
    }),
  )
  async create(
    @Body(DtoPipe(publicApplySchema)) dto: PublicApplySchema,
    @UploadedFiles()
    files: Express.Multer.File[],
    @Request()
    req?: {
      ip?: string;
      headers?: { "x-forwarded-for"?: string | string[] };
      user?: {
        id?: string;
        name?: string;
        email?: string;
        role?: string;
        organizationId?: string | null;
        isOwner?: boolean;
      } | null;
    },
  ) {
    if (
      (!req?.user || !req.user.organizationId) &&
      (dto.candidateId || dto.resumeUrl || dto.resumeFileName)
    ) {
      throw new AppBadRequestException(
        APP_ERROR_CODES.VALIDATION_ERROR,
        "Administrative fields (candidateId, resumeUrl, resumeFileName) are not permitted for public applications.",
      );
    }
    const remoteIp = extractRequestIp(req);
    if (!req?.user?.organizationId) {
      await this.captchaService?.verify(dto.captchaToken, remoteIp);
    }
    const uploadedFiles = Array.isArray(files) ? files : [];
    const uploaded =
      uploadedFiles.find((f) => f.fieldname === "resume") ||
      uploadedFiles.find((f) => f.fieldname === "file");

    const screeningFiles = new Map<string, Express.Multer.File>();
    for (const f of uploadedFiles) {
      if (f.fieldname?.startsWith("screeningFile:")) {
        const qId = f.fieldname.slice("screeningFile:".length).trim();
        if (qId && !screeningFiles.has(qId)) {
          screeningFiles.set(qId, f);
        }
      }
    }

    return this.applicationsService.create(
      dto,
      uploaded,
      req?.user,
      screeningFiles.size > 0 ? screeningFiles : undefined,
      remoteIp,
    );
  }

  @Patch(":id/stage")
  @UseGuards(AuthGuard("jwt"), ActiveTenantGuard, RolesGuard)
  @RequirePermission("application:update_stage")
  updateStage(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(DtoPipe(updateApplicationStageSchema))
    dto: UpdateApplicationStageSchema,
    @Request()
    req?: {
      user?: {
        id?: string;
        name?: string;
        role?: string;
        organizationId?: string | null;
      };
    },
  ) {
    return this.applicationsService.updateStage(
      id,
      dto,
      req?.user?.organizationId,
      req?.user,
    );
  }

  @Patch(":id")
  @UseGuards(AuthGuard("jwt"), ActiveTenantGuard, RolesGuard)
  @RequirePermission("application:update")
  updateCandidate(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(DtoPipe(updateApplicationCandidateSchema))
    dto: UpdateApplicationCandidateSchema,
    @Request()
    req?: {
      user?: {
        id?: string;
        name?: string;
        email?: string;
        role?: string;
        organizationId?: string | null;
      };
    },
  ) {
    return this.applicationsService.updateCandidate(
      id,
      dto,
      req?.user?.organizationId,
      req?.user,
    );
  }

  @Post(":id/documents")
  @UseGuards(AuthGuard("jwt"), ActiveTenantGuard, RolesGuard)
  @RequirePermission("application:document_upload")
  @UseInterceptors(
    FileInterceptor("file", {
      limits: { fileSize: MAX_RESUME_FILE_SIZE_BYTES },
      fileFilter: resumeFileFilter,
    }),
  )
  uploadDocument(
    @Param("id", new ParseUUIDPipe()) id: string,
    @UploadedFile() file: Express.Multer.File,
    @Query("type", DtoPipe(optionalQueryString)) documentType?: string,
    @Request()
    req?: {
      user?: {
        id?: string;
        name?: string;
        email?: string;
        role?: string;
        organizationId?: string | null;
      };
    },
  ) {
    return this.applicationsService.uploadDocument(
      id,
      file,
      documentType,
      req?.user?.organizationId,
      req?.user,
    );
  }

  @Get(":id/documents/download")
  @UseGuards(AuthGuard("jwt"), ActiveTenantGuard, RolesGuard)
  @RequirePermission("application:document_download")
  async downloadDocument(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Query("url", DtoPipe(requiredDocumentUrlQuery)) targetUrl: string,
    @Query("name", DtoPipe(requiredDocumentNameQuery)) targetName: string,
    @Res() res: Response,
    @Request()
    req: {
      user?: WorkspacePermissionUser & { name?: string };
    },
    @Query("disposition", DtoPipe(optionalDocumentDispositionQuery))
    disposition?: string,
  ) {
    const assignedInterviewerId = await this.resolveAssignedInterviewerId(
      req?.user,
      undefined,
      true,
    );
    const payload = assignedInterviewerId
      ? await this.applicationsService.prepareDocumentDownload(
          id,
          targetUrl,
          targetName,
          req?.user?.organizationId,
          req?.user,
          assignedInterviewerId,
        )
      : await this.applicationsService.prepareDocumentDownload(
          id,
          targetUrl,
          targetName,
          req?.user?.organizationId,
          req?.user,
        );
    streamDocumentToResponse(res, payload, disposition);
  }

  @Delete(":id/documents")
  @UseGuards(AuthGuard("jwt"), ActiveTenantGuard, RolesGuard)
  @RequirePermission("application:document_delete")
  deleteDocument(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Query("documentId", DtoPipe(optionalQueryString)) documentId?: string,
    @Query("url", DtoPipe(optionalDocumentUrlQuery)) url?: string,
    @Request()
    req?: {
      user?: {
        id?: string;
        name?: string;
        email?: string;
        role?: string;
        organizationId?: string | null;
      };
    },
  ) {
    return this.applicationsService.deleteDocument(
      id,
      { documentId, url },
      req?.user?.organizationId,
      req?.user,
    );
  }

  @Delete(":id")
  @UseGuards(AuthGuard("jwt"), ActiveTenantGuard, RolesGuard)
  @RequirePermission("application:delete")
  remove(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Request()
    req?: {
      user?: {
        id?: string;
        name?: string;
        role?: string;
        organizationId?: string | null;
      };
    },
  ) {
    return this.applicationsService.remove(
      id,
      req?.user?.organizationId,
      req?.user,
    );
  }

  // ==========================================
  // NOTE ENDPOINTS (Trello-style Comments)
  // ==========================================
  @Get(":id/notes")
  @UseGuards(AuthGuard("jwt"), ActiveTenantGuard, RolesGuard)
  @RequireAnyPermission("application:view", "application:view_assigned")
  async findNotes(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Request() req?: { user?: WorkspacePermissionUser },
  ) {
    const assignedInterviewerId = await this.resolveAssignedInterviewerId(
      req?.user,
    );
    return assignedInterviewerId
      ? this.applicationsService.findNotes(
          id,
          req?.user?.organizationId,
          assignedInterviewerId,
        )
      : this.applicationsService.findNotes(id, req?.user?.organizationId);
  }

  @Post(":id/notes")
  @UseGuards(AuthGuard("jwt"), ActiveTenantGuard, RolesGuard)
  @RequirePermission("application:update")
  createNote(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(DtoPipe(noteContentSchema)) dto: NoteContentSchema,
    @Request()
    req: {
      user: {
        id: string;
        name?: string;
        role?: string;
        organizationId?: string | null;
      };
    },
  ) {
    return this.applicationsService.createNote(id, dto, req.user);
  }

  @Patch(":id/notes/:noteId")
  @UseGuards(AuthGuard("jwt"), ActiveTenantGuard, RolesGuard)
  @RequirePermission("application:update")
  updateNote(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Param("noteId", new ParseUUIDPipe()) noteId: string,
    @Body(DtoPipe(noteContentSchema)) dto: NoteContentSchema,
    @Request()
    req: {
      user: {
        id: string;
        role?: string;
        isOwner?: boolean;
        organizationId?: string | null;
      };
    },
  ) {
    return this.applicationsService.updateNote(id, noteId, dto, req.user);
  }

  @Delete(":id/notes/:noteId")
  @UseGuards(AuthGuard("jwt"), ActiveTenantGuard, RolesGuard)
  @RequirePermission("application:update")
  deleteNote(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Param("noteId", new ParseUUIDPipe()) noteId: string,
    @Request()
    req: {
      user: {
        id: string;
        role?: string;
        isOwner?: boolean;
        organizationId?: string | null;
      };
    },
  ) {
    return this.applicationsService.deleteNote(id, noteId, req.user);
  }
}
