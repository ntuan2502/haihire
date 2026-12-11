import { Inject, Injectable, Optional } from "@nestjs/common";
import {
  CandidatesCrudService,
  CandidatesDocumentsService,
  CandidatesImportService,
  CandidatesProfileService,
  CandidatesNotesService,
} from "./services";
import type { ImportActorUser } from "./services/candidates-import.service";
import type {
  CandidateImportCommitInput,
  CandidateImportPreviewInput,
  CheckCandidateDuplicateSchema,
  CreateCandidateSchema,
  NoteContentSchema,
  UpdateCandidateSchema,
} from "@haihire/shared";
import type { AuthenticatedUser } from "./services/candidates-notes.service";

import type { CandidateActorInput } from "./services/candidates-crud.service";
import type { CandidateListOptions } from "./services/candidates-crud.service";
import type { WorkspaceReadScope } from "../auth/workspace-permission.util";

@Injectable()
export class CandidatesService {
  constructor(
    @Inject(CandidatesCrudService)
    private readonly crud: CandidatesCrudService,
    @Inject(CandidatesDocumentsService)
    private readonly documents: CandidatesDocumentsService,
    @Inject(CandidatesProfileService)
    private readonly profile: CandidatesProfileService,
    @Inject(CandidatesNotesService)
    private readonly notes: CandidatesNotesService,
    @Optional()
    @Inject(CandidatesImportService)
    private readonly importService?: CandidatesImportService,
  ) {}

  async listPaginated(
    organizationId?: string,
    options?: CandidateListOptions,
    tenantOrgId?: string | null,
    readScope?: WorkspaceReadScope,
  ) {
    return this.crud.listPaginated(
      organizationId,
      options,
      tenantOrgId,
      readScope,
    );
  }

  async findOne(
    id: string,
    tenantOrgId?: string | null,
    currentUser?: { id?: string; name?: string } | null,
    readScope?: WorkspaceReadScope,
  ) {
    return this.profile.findOne(id, tenantOrgId, currentUser, readScope);
  }

  async create(
    dto: CreateCandidateSchema,
    file?: Express.Multer.File,
    defaultOrgId?: string,
    actor?: CandidateActorInput,
  ) {
    return this.crud.create(dto, file, defaultOrgId, actor);
  }

  async update(
    id: string,
    dto: UpdateCandidateSchema,
    tenantOrgId?: string | null,
    actor?: CandidateActorInput,
  ) {
    return this.crud.update(id, dto, tenantOrgId, actor);
  }

  async uploadDocument(
    id: string,
    file: Express.Multer.File,
    documentType = "Resume",
    tenantOrgId?: string | null,
    currentUser?: { id?: string; name?: string; role?: string } | null,
  ) {
    return this.documents.uploadDocument(
      id,
      file,
      documentType,
      tenantOrgId,
      currentUser,
    );
  }

  async prepareDocumentDownload(
    id: string,
    targetUrl?: string,
    targetName?: string,
    tenantOrgId?: string | null,
    currentUser?: { id?: string; name?: string } | null,
  ) {
    return this.documents.prepareDocumentDownload(
      id,
      targetUrl,
      targetName,
      tenantOrgId,
      currentUser,
    );
  }

  async deleteDocument(
    id: string,
    opts?: { documentId?: string; url?: string },
    tenantOrgId?: string | null,
    currentUser?: { id?: string; name?: string; role?: string } | null,
  ) {
    return this.documents.deleteDocument(id, opts, tenantOrgId, currentUser);
  }

  async remove(
    id: string,
    tenantOrgId?: string | null,
    actorId?: string | null,
  ) {
    return this.crud.remove(id, tenantOrgId, actorId);
  }

  async checkDuplicates(
    query: CheckCandidateDuplicateSchema,
    tenantOrgId?: string | null,
  ) {
    return this.crud.checkDuplicates(query, tenantOrgId);
  }

  async previewImport(
    tenantOrgId: string | null | undefined,
    dto: CandidateImportPreviewInput,
    user?: ImportActorUser | null,
  ) {
    if (!this.importService) {
      throw new Error("CandidatesImportService is not initialized.");
    }
    return this.importService.previewImport(tenantOrgId, dto, user);
  }

  async commitImport(
    tenantOrgId: string | null | undefined,
    dto: CandidateImportCommitInput,
    user?: ImportActorUser | null,
  ) {
    if (!this.importService) {
      throw new Error("CandidatesImportService is not initialized.");
    }
    return this.importService.commitImport(tenantOrgId, dto, user);
  }

  async findNotes(
    candidateId: string,
    tenantOrgOrUser?: string | AuthenticatedUser | null,
  ) {
    return this.notes.findNotes(candidateId, tenantOrgOrUser);
  }

  async createNote(
    candidateId: string,
    dto: NoteContentSchema,
    user: AuthenticatedUser,
  ) {
    return this.notes.createNote(candidateId, dto, user);
  }

  async updateNote(
    candidateId: string,
    noteId: string,
    dto: NoteContentSchema,
    user: AuthenticatedUser,
  ) {
    return this.notes.updateNote(candidateId, noteId, dto, user);
  }

  async deleteNote(
    candidateId: string,
    noteId: string,
    user: AuthenticatedUser,
  ) {
    return this.notes.deleteNote(candidateId, noteId, user);
  }
}
