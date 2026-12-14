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
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { AuthGuard } from "@nestjs/passport";
import { Throttle } from "@nestjs/throttler";
import { RolesGuard } from "../auth/roles.guard";
import { RequirePermission } from "../auth/require-permission.decorator";
import { PermissionResolverService } from "../auth/permission-resolver.service";
import { resolveWorkspaceReadScope } from "../auth/workspace-permission.util";
import type { Response } from "express";
import { FileInterceptor } from "@nestjs/platform-express";
import { AiGenerationService } from "../ai/ai-generation.service";
import { AppForbiddenException } from "../common/app-exception";
import { CandidatesService } from "./candidates.service";
import { streamDocumentToResponse } from "../common/document-storage.util";
import { resumeFileFilter } from "../common/upload-utils";
import { DtoPipe } from "../common/dto-validation.pipe";
import {
  optionalDocumentDispositionQuery,
  optionalDocumentUrlQuery,
  optionalNonBlankDocumentUrlQuery,
  optionalNonBlankQueryString,
  optionalQueryString,
} from "../common/query-schemas";
import { ActiveTenantGuard } from "../common/guards/active-tenant.guard";
import { TenantGuard } from "../common/guards/tenant.guard";
import {
  APP_ERROR_CODES,
  candidateImportCommitSchema,
  candidateImportPreviewSchema,
  checkCandidateDuplicateSchema,
  createCandidateSchema,
  MAX_RESUME_FILE_SIZE_BYTES,
  noteContentSchema,
  queryCandidatesSchema,
  updateCandidateSchema,
  type CandidateImportCommitInput,
  type CandidateImportPreviewInput,
  type CheckCandidateDuplicateSchema,
  type CreateCandidateSchema,
  type NoteContentSchema,
  type QueryCandidatesSchema,
  type UpdateCandidateSchema,
} from "@haihire/shared";

@Controller("candidates")
@UseGuards(AuthGuard("jwt"), ActiveTenantGuard, TenantGuard)
export class CandidatesController {
  constructor(
    @Inject(CandidatesService)
    private readonly candidatesService: CandidatesService,
    @Optional()
    @Inject(AiGenerationService)
    private readonly aiGenerationService?: AiGenerationService,
    @Optional()
    @Inject(PermissionResolverService)
    private readonly permissionResolver?: PermissionResolverService,
  ) {}

  @Get()
  @UseGuards(RolesGuard)
  @RequirePermission("candidate:view")
  async listPaginated(
    @Request()
    req: {
      user?: {
        id?: string;
        role?: string;
        isOwner?: boolean;
        organizationId?: string | null;
      };
    },
    @Query(DtoPipe(queryCandidatesSchema)) query?: QueryCandidatesSchema,
  ) {
    const readScope = await resolveWorkspaceReadScope(
      this.permissionResolver,
      req?.user,
      query?.organizationId,
    );
    return this.candidatesService.listPaginated(
      query?.organizationId,
      {
        page: query?.page,
        limit: query?.limit,
        search: query?.search,
        filter: query?.filter,
        jobId: query?.jobId,
        sortBy: query?.sortBy,
        sortOrder: query?.sortOrder,
      },
      req?.user?.organizationId,
      readScope,
    );
  }

  @Get("check-duplicate")
  @UseGuards(RolesGuard)
  @RequirePermission("candidate:view")
  checkDuplicates(
    @Query(DtoPipe(checkCandidateDuplicateSchema))
    query: CheckCandidateDuplicateSchema,
    @Request() req: { user?: { organizationId?: string | null } },
  ) {
    return this.candidatesService.checkDuplicates(
      query,
      req?.user?.organizationId,
    );
  }

  @Post("parse-cv")
  @UseGuards(RolesGuard)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @RequirePermission("candidate:create")
  @UseInterceptors(
    FileInterceptor("resume", {
      limits: { fileSize: MAX_RESUME_FILE_SIZE_BYTES },
      fileFilter: resumeFileFilter,
    }),
  )
  parseCv(
    @UploadedFile() file: Express.Multer.File,
    @Request() req?: { user?: { organizationId?: string | null } },
  ) {
    const orgId = req?.user?.organizationId;
    if (!orgId) {
      throw new AppForbiddenException(
        APP_ERROR_CODES.FORBIDDEN,
        "Active organization context is required.",
      );
    }
    if (!this.aiGenerationService) {
      throw new AppForbiddenException(
        APP_ERROR_CODES.AI_NOT_CONFIGURED,
        "AI generation service is unavailable.",
      );
    }
    return this.aiGenerationService.parseCandidateCv(orgId, file);
  }

  @Post("import/preview")
  @UseGuards(RolesGuard)
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @RequirePermission("candidate:create")
  previewImport(
    @Body(DtoPipe(candidateImportPreviewSchema))
    dto: CandidateImportPreviewInput,
    @Request()
    req?: {
      user?: {
        id?: string;
        name?: string;
        email?: string;
        role?: string;
        isOwner?: boolean;
        organizationId?: string | null;
        organization?: { id?: string; ownerId?: string | null };
      };
    },
  ) {
    const orgId = req?.user?.organizationId;
    if (!orgId) {
      throw new AppForbiddenException(
        APP_ERROR_CODES.FORBIDDEN,
        "Active organization context is required.",
      );
    }
    return this.candidatesService.previewImport(orgId, dto, req?.user);
  }

  @Post("import/commit")
  @UseGuards(RolesGuard)
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @RequirePermission("candidate:create")
  commitImport(
    @Body(DtoPipe(candidateImportCommitSchema))
    dto: CandidateImportCommitInput,
    @Request()
    req?: {
      user?: {
        id?: string;
        name?: string;
        email?: string;
        role?: string;
        isOwner?: boolean;
        organizationId?: string | null;
        organization?: { id?: string; ownerId?: string | null };
      };
    },
  ) {
    const orgId = req?.user?.organizationId;
    if (!orgId) {
      throw new AppForbiddenException(
        APP_ERROR_CODES.FORBIDDEN,
        "Active organization context is required.",
      );
    }
    return this.candidatesService.commitImport(orgId, dto, req?.user);
  }

  @Get(":id")
  @UseGuards(RolesGuard)
  @RequirePermission("candidate:view")
  async findOne(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Request()
    req: {
      user?: {
        id?: string;
        name?: string;
        role?: string;
        isOwner?: boolean;
        organizationId?: string | null;
      };
    },
  ) {
    const readScope = await resolveWorkspaceReadScope(
      this.permissionResolver,
      req?.user,
    );
    return this.candidatesService.findOne(
      id,
      req?.user?.organizationId,
      req?.user,
      readScope,
    );
  }

  @Post()
  @UseGuards(RolesGuard)
  @RequirePermission("candidate:create")
  @UseInterceptors(
    FileInterceptor("resume", {
      limits: { fileSize: MAX_RESUME_FILE_SIZE_BYTES },
      fileFilter: resumeFileFilter,
    }),
  )
  create(
    @Body(DtoPipe(createCandidateSchema)) dto: CreateCandidateSchema,
    @UploadedFile() file: Express.Multer.File,
    @Request()
    req: {
      user?: {
        id?: string;
        name?: string;
        role?: string;
        organizationId?: string | null;
      };
    },
  ) {
    return this.candidatesService.create(
      dto,
      file,
      req?.user?.organizationId || undefined,
      req?.user,
    );
  }

  @Patch(":id")
  @UseGuards(RolesGuard)
  @RequirePermission("candidate:update")
  update(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(DtoPipe(updateCandidateSchema)) dto: UpdateCandidateSchema,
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
    return this.candidatesService.update(
      id,
      dto,
      req?.user?.organizationId,
      req?.user,
    );
  }

  @Post(":id/documents")
  @UseGuards(RolesGuard)
  @RequirePermission("candidate:document_upload")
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
        role?: string;
        organizationId?: string | null;
      };
    },
  ) {
    return this.candidatesService.uploadDocument(
      id,
      file,
      documentType,
      req?.user?.organizationId,
      req?.user,
    );
  }

  @Get(":id/documents/download")
  @UseGuards(RolesGuard)
  @RequirePermission("candidate:document_download")
  async downloadDocument(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Query("url", DtoPipe(optionalDocumentUrlQuery))
    targetUrl: string | undefined,
    @Query("name", DtoPipe(optionalQueryString)) targetName: string | undefined,
    @Res() res: Response,
    @Request()
    req: {
      user?: { id?: string; name?: string; organizationId?: string | null };
    },
    @Query("disposition", DtoPipe(optionalDocumentDispositionQuery))
    disposition?: string,
  ) {
    const payload = await this.candidatesService.prepareDocumentDownload(
      id,
      targetUrl,
      targetName,
      req?.user?.organizationId,
      req?.user,
    );
    streamDocumentToResponse(res, payload, disposition);
  }

  @Delete(":id/documents")
  @UseGuards(RolesGuard)
  @RequirePermission("candidate:document_delete")
  deleteDocument(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Query("documentId", DtoPipe(optionalNonBlankQueryString))
    documentId?: string,
    @Query("url", DtoPipe(optionalNonBlankDocumentUrlQuery)) url?: string,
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
    return this.candidatesService.deleteDocument(
      id,
      { documentId, url },
      req?.user?.organizationId,
      req?.user,
    );
  }

  @Delete(":id")
  @UseGuards(RolesGuard)
  @RequirePermission("candidate:delete")
  remove(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Request() req?: { user?: { id?: string; organizationId?: string | null } },
  ) {
    return this.candidatesService.remove(
      id,
      req?.user?.organizationId,
      req?.user?.id,
    );
  }

  @Get(":id/notes")
  @UseGuards(RolesGuard)
  @RequirePermission("candidate:view")
  findNotes(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Request()
    req?: { user?: { id?: string; organizationId?: string | null } },
  ) {
    return this.candidatesService.findNotes(id, req?.user?.organizationId);
  }

  @Post(":id/notes")
  @UseGuards(RolesGuard)
  @RequirePermission("candidate:update")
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
    return this.candidatesService.createNote(id, dto, req.user);
  }

  @Patch(":id/notes/:noteId")
  @UseGuards(RolesGuard)
  @RequirePermission("candidate:update")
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
    return this.candidatesService.updateNote(id, noteId, dto, req.user);
  }

  @Delete(":id/notes/:noteId")
  @UseGuards(RolesGuard)
  @RequirePermission("candidate:update")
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
    return this.candidatesService.deleteNote(id, noteId, req.user);
  }
}
