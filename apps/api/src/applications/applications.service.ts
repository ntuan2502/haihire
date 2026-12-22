import { Inject, Injectable } from "@nestjs/common";
import type {
  CandidateDocument,
  CreateApplicationSchema,
  NoteContentSchema,
  PublicApplySchema,
  TimeRangeFilter,
  UpdateApplicationCandidateSchema,
  UpdateApplicationStageSchema,
} from "@haihire/shared";
import {
  ApplicationsQueryService,
  ApplicationsSagaService,
  ApplicationsStageService,
  ApplicationsDocumentsService,
  ApplicationsNotesService,
} from "./services";
import { fixUtf8String } from "../common/doc-utils";

import type {
  ApplicationListOptions,
  ApplicationViewScopeOptions,
} from "./services/applications-query.service";

export { fixUtf8String };
export type { ApplicationListOptions, ApplicationViewScopeOptions };
export {
  ApplicationsQueryService,
  ApplicationsSagaService,
  ApplicationsStageService,
  ApplicationsDocumentsService,
  ApplicationsNotesService,
};

@Injectable()
export class ApplicationsService {
  constructor(
    @Inject(ApplicationsQueryService)
    private readonly query: ApplicationsQueryService,
    @Inject(ApplicationsSagaService)
    private readonly saga: ApplicationsSagaService,
    @Inject(ApplicationsStageService)
    private readonly stage: ApplicationsStageService,
    @Inject(ApplicationsDocumentsService)
    private readonly documents: ApplicationsDocumentsService,
    @Inject(ApplicationsNotesService)
    private readonly notes: ApplicationsNotesService,
  ) {}

  // ==========================================
  // 1. QUERY & LIFECYCLE OPERATIONS
  // ==========================================
  findByJob(
    jobId: string,
    organizationId?: string,
    options?: { limit?: number; offset?: number },
    fullCandidateAccess = true,
    scope?: ApplicationViewScopeOptions,
  ) {
    return this.query.findByJob(
      jobId,
      organizationId,
      options,
      fullCandidateAccess,
      scope,
    );
  }

  listPaginated(
    organizationId?: string,
    options?: ApplicationListOptions,
    tenantOrgId?: string | null,
    fullCandidateAccess = true,
    scope?: ApplicationViewScopeOptions,
  ) {
    return this.query.listPaginated(
      organizationId,
      options,
      tenantOrgId,
      fullCandidateAccess,
      scope,
    );
  }

  getStats(
    organizationId?: string,
    tenantOrgId?: string | null,
    assignedInterviewerId?: string | null,
    timeRange?: TimeRangeFilter,
  ) {
    return this.query.getStats(
      organizationId,
      tenantOrgId,
      assignedInterviewerId,
      timeRange,
    );
  }

  findOne(
    id: string,
    tenantOrgId?: string | null,
    fullCandidateAccess = true,
    scope?: ApplicationViewScopeOptions,
  ) {
    return this.query.findOne(id, tenantOrgId, fullCandidateAccess, scope);
  }

  updateCandidate(
    id: string,
    dto: UpdateApplicationCandidateSchema,
    tenantOrgId?: string | null,
    actor?: {
      id?: string;
      name?: string;
      email?: string;
      role?: string;
    } | null,
  ) {
    return this.query.updateCandidate(id, dto, tenantOrgId, actor);
  }

  remove(
    id: string,
    tenantOrgId?: string | null,
    actor?: string | { id?: string; name?: string; role?: string } | null,
  ) {
    return this.query.remove(id, tenantOrgId, actor);
  }

  // ==========================================
  // 2. APPLICATION CREATION SAGA
  // ==========================================
  create(
    dto: CreateApplicationSchema | PublicApplySchema,
    file?: Express.Multer.File,
    currentUser?: {
      id?: string;
      name?: string;
      email?: string;
      role?: string;
      organizationId?: string | null;
      isOwner?: boolean;
    } | null,
    screeningFiles?: Map<string, Express.Multer.File>,
    remoteIp?: string,
  ) {
    return this.saga.create(dto, file, currentUser, screeningFiles, remoteIp);
  }

  // ==========================================
  // 3. STATE MACHINE & STAGE TRANSITIONS
  // ==========================================
  updateStage(
    id: string,
    dto: UpdateApplicationStageSchema,
    tenantOrgId?: string | null,
    currentUser?: {
      id?: string;
      name?: string;
      role?: string;
      isOwner?: boolean;
    } | null,
  ) {
    return this.stage.updateStage(id, dto, tenantOrgId, currentUser);
  }

  // ==========================================
  // 4. DOCUMENT STORAGE & ATTACHMENTS
  // ==========================================
  uploadDocument(
    id: string,
    file: Express.Multer.File,
    documentType = "Resume",
    tenantOrgId?: string | null,
    actor?: {
      id?: string;
      name?: string;
      email?: string;
      role?: string;
    } | null,
  ) {
    return this.documents.uploadDocument(
      id,
      file,
      documentType,
      tenantOrgId,
      actor,
    );
  }

  prepareDocumentDownload(
    id: string,
    targetUrl?: string,
    targetName?: string,
    tenantOrgId?: string | null,
    currentUser?: { id?: string; name?: string } | null,
    assignedInterviewerId?: string | null,
  ) {
    return this.documents.prepareDocumentDownload(
      id,
      targetUrl,
      targetName,
      tenantOrgId,
      currentUser,
      assignedInterviewerId,
    );
  }

  deleteDocument(
    id: string,
    opts?: { documentId?: string; url?: string },
    tenantOrgId?: string | null,
    actor?: {
      id?: string;
      name?: string;
      email?: string;
      role?: string;
    } | null,
  ) {
    return this.documents.deleteDocument(id, opts, tenantOrgId, actor);
  }

  getCandidateDocuments(candidateId: string): Promise<CandidateDocument[]> {
    return this.documents.getCandidateDocuments(candidateId);
  }

  // ==========================================
  // 4. NOTE OPERATIONS (Trello-style Comments)
  // ==========================================
  findNotes(
    applicationId: string,
    tenantOrgId?: string | null,
    assignedInterviewerId?: string | null,
  ) {
    return this.notes.findNotes(
      applicationId,
      tenantOrgId,
      assignedInterviewerId,
    );
  }

  createNote(
    applicationId: string,
    dto: NoteContentSchema,
    user: {
      id: string;
      name?: string;
      role?: string;
      organizationId?: string | null;
    },
  ) {
    return this.notes.createNote(applicationId, dto, user);
  }

  updateNote(
    applicationId: string,
    noteId: string,
    dto: NoteContentSchema,
    user: {
      id: string;
      role?: string;
      isOwner?: boolean;
      organizationId?: string | null;
    },
  ) {
    return this.notes.updateNote(applicationId, noteId, dto, user);
  }

  deleteNote(
    applicationId: string,
    noteId: string,
    user: {
      id: string;
      role?: string;
      isOwner?: boolean;
      organizationId?: string | null;
    },
  ) {
    return this.notes.deleteNote(applicationId, noteId, user);
  }
}
