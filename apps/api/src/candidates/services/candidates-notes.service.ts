import { Injectable, Inject, Optional } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import {
  PrismaService,
  runWithSystemRlsBypass,
} from "../../prisma/prisma.service";
import { ActivitiesService } from "../../activities/activities.service";
import {
  AppNotFoundException,
  AppForbiddenException,
} from "../../common/app-exception";
import {
  assertCanManageNote,
  attachNoteAuthorAvatars,
  type AuthenticatedUser,
} from "../../common/authenticated-user.type";
import {
  APP_ERROR_CODES,
  AUDIT_ACTIONS,
  AUDIT_RESOURCES,
  NOTE_EDIT_HISTORY_MAX_ENTRIES,
  parseNoteEditHistory,
  type NoteContentSchema,
  type NoteEditHistoryEntry,
} from "@haihire/shared";
import { EventsService } from "../../events/events.service";
import { OrganizationsAuditLogService } from "../../organizations/services/organizations-audit-log.service";

export type { AuthenticatedUser };

@Injectable()
export class CandidatesNotesService {
  constructor(
    @Inject(PrismaService)
    private readonly prisma: PrismaService,
    @Optional()
    @Inject(ActivitiesService)
    private readonly _activitiesService?: ActivitiesService,
    @Optional()
    @Inject(EventsService)
    private readonly eventsService?: EventsService,
    @Optional()
    @Inject(OrganizationsAuditLogService)
    private readonly auditLog?: OrganizationsAuditLogService,
  ) {}

  async findNotes(
    candidateId: string,
    tenantOrgOrUser?: string | AuthenticatedUser | null,
  ) {
    const tenantOrgId =
      typeof tenantOrgOrUser === "object" && tenantOrgOrUser !== null
        ? (tenantOrgOrUser as AuthenticatedUser).organizationId
        : tenantOrgOrUser;

    const candidate = await this.prisma.candidate.findFirst({
      where: { id: candidateId, deletedAt: null },
      select: { id: true, organizationId: true },
    });

    if (!candidate) {
      throw new AppNotFoundException(
        APP_ERROR_CODES.CANDIDATE_NOT_FOUND,
        `Candidate with ID ${candidateId} not found`,
        { candidateId },
      );
    }

    if (
      tenantOrgId &&
      candidate.organizationId &&
      tenantOrgId !== candidate.organizationId
    ) {
      throw new AppForbiddenException(
        APP_ERROR_CODES.CANDIDATE_ORG_MISMATCH,
        "Access denied: candidate belongs to another organization.",
        { candidateId },
      );
    }

    const targetOrgId = tenantOrgId || candidate.organizationId || "";

    const notes = await this.prisma.candidateNote.findMany({
      where: {
        candidateId,
        ...(targetOrgId ? { organizationId: targetOrgId } : {}),
      },
      orderBy: { createdAt: "desc" },
    });

    return attachNoteAuthorAvatars(this.prisma, notes);
  }

  async createNote(
    candidateId: string,
    dto: NoteContentSchema,
    user: {
      id: string;
      name?: string;
      role?: string;
      avatarUrl?: string | null;
      organizationId?: string | null;
    },
  ) {
    const candidate = await this.prisma.candidate.findFirst({
      where: { id: candidateId, deletedAt: null },
      select: { id: true, organizationId: true },
    });

    if (!candidate) {
      throw new AppNotFoundException(
        APP_ERROR_CODES.CANDIDATE_NOT_FOUND,
        `Candidate with ID ${candidateId} not found`,
        { candidateId },
      );
    }

    if (
      user.organizationId &&
      candidate.organizationId &&
      user.organizationId !== candidate.organizationId
    ) {
      throw new AppForbiddenException(
        APP_ERROR_CODES.CANDIDATE_ORG_MISMATCH,
        "Access denied: cannot add notes to another organization's candidate.",
        { candidateId },
      );
    }

    const targetOrgId = user.organizationId || candidate.organizationId || "";

    const note = await this.prisma.candidateNote.create({
      data: {
        organizationId: targetOrgId,
        candidateId,
        authorId: user.id,
        authorName: user.name || "User",
        authorRole: user.role || "MEMBER",
        content: dto.content.trim(),
        isEdited: false,
      },
    });

    if (targetOrgId) {
      this.eventsService?.emit({
        type: "CANDIDATES_CHANGED",
        organizationId: targetOrgId,
        data: { candidateId },
      });
      try {
        await this.auditLog?.logOrg(
          targetOrgId,
          user.id,
          AUDIT_ACTIONS.CANDIDATE_NOTE_CREATED,
          AUDIT_RESOURCES.CANDIDATE,
          { noteId: note.id, contentLength: note.content.length },
          undefined,
          { targetId: candidateId, targetLabel: candidateId },
        );
      } catch {
        // Fail-open audit logging
      }
    }

    if (user.avatarUrl !== undefined) {
      return { ...note, authorAvatarUrl: user.avatarUrl };
    }
    const [enriched] = await attachNoteAuthorAvatars(this.prisma, [note]);
    return enriched ?? { ...note, authorAvatarUrl: null };
  }

  private async findScopedNoteOrThrow(
    candidateId: string,
    noteId: string,
    organizationId?: string | null,
  ) {
    const note = await this.prisma.candidateNote.findFirst({
      where: {
        id: noteId,
        candidateId,
        ...(organizationId ? { organizationId } : {}),
        candidate: { deletedAt: null },
      },
    });

    if (!note) {
      if (organizationId) {
        const otherOrgNote = await runWithSystemRlsBypass(this.prisma, (tx) =>
          tx.candidateNote.findFirst({
            where: { id: noteId },
            select: { id: true, organizationId: true },
          }),
        );
        if (otherOrgNote && otherOrgNote.organizationId !== organizationId) {
          throw new AppForbiddenException(
            APP_ERROR_CODES.FORBIDDEN_READ_ONLY,
            "Access denied: note belongs to another organization.",
            { noteId, candidateId },
          );
        }
      }
      throw new AppNotFoundException(
        APP_ERROR_CODES.RESOURCE_NOT_FOUND,
        `Note with ID ${noteId} not found`,
        { noteId, candidateId },
      );
    }

    return note;
  }

  async updateNote(
    candidateId: string,
    noteId: string,
    dto: NoteContentSchema,
    user: {
      id: string;
      role?: string;
      isOwner?: boolean;
      organizationId?: string | null;
    },
  ) {
    const note = await this.findScopedNoteOrThrow(
      candidateId,
      noteId,
      user.organizationId,
    );
    assertCanManageNote(note, user, "edit");

    const trimmedContent = dto.content.trim();
    if (trimmedContent === note.content.trim()) {
      const [enrichedNoop] = await attachNoteAuthorAvatars(this.prisma, [note]);
      return enrichedNoop ?? { ...note, authorAvatarUrl: null };
    }

    const previousHistory = parseNoteEditHistory(
      (note as { editHistory?: unknown }).editHistory,
    );
    const nextEditHistory: NoteEditHistoryEntry[] = [
      ...previousHistory,
      {
        content: note.content,
        editedAt: new Date().toISOString(),
      },
    ].slice(-NOTE_EDIT_HISTORY_MAX_ENTRIES);

    const noteOrgId = note.organizationId || user.organizationId;
    const updatedRes = await this.prisma.candidateNote.updateMany({
      where: {
        id: noteId,
        candidateId,
        ...(noteOrgId ? { organizationId: noteOrgId } : {}),
        candidate: { deletedAt: null },
      },
      data: {
        content: trimmedContent,
        isEdited: true,
        editHistory: nextEditHistory as unknown as Prisma.InputJsonValue,
      },
    });
    if (updatedRes.count !== 1) {
      throw new AppNotFoundException(
        APP_ERROR_CODES.RESOURCE_NOT_FOUND,
        `Note with ID ${noteId} not found`,
        { noteId, candidateId },
      );
    }
    const updatedNote = await this.prisma.candidateNote.findFirst({
      where: {
        id: noteId,
        candidateId,
        ...(noteOrgId ? { organizationId: noteOrgId } : {}),
      },
    });
    if (!updatedNote) {
      throw new AppNotFoundException(
        APP_ERROR_CODES.RESOURCE_NOT_FOUND,
        `Note with ID ${noteId} not found`,
        { noteId, candidateId },
      );
    }

    if (noteOrgId) {
      this.eventsService?.emit({
        type: "CANDIDATES_CHANGED",
        organizationId: noteOrgId,
        data: { candidateId },
      });
      try {
        await this.auditLog?.logOrg(
          noteOrgId,
          user.id,
          AUDIT_ACTIONS.CANDIDATE_NOTE_UPDATED,
          AUDIT_RESOURCES.CANDIDATE,
          {
            noteId,
            previousLength: note.content.length,
            newLength: trimmedContent.length,
          },
          undefined,
          { targetId: candidateId, targetLabel: candidateId },
        );
      } catch {
        // Fail-open audit logging
      }
    }

    const [enrichedUpdated] = await attachNoteAuthorAvatars(this.prisma, [
      updatedNote,
    ]);
    return enrichedUpdated ?? { ...updatedNote, authorAvatarUrl: null };
  }

  async deleteNote(
    candidateId: string,
    noteId: string,
    user: {
      id: string;
      role?: string;
      isOwner?: boolean;
      organizationId?: string | null;
    },
  ) {
    const note = await this.findScopedNoteOrThrow(
      candidateId,
      noteId,
      user.organizationId,
    );
    assertCanManageNote(note, user, "delete");

    const noteOrgId = note.organizationId || user.organizationId;
    const deletedRes = await this.prisma.candidateNote.deleteMany({
      where: {
        id: noteId,
        candidateId,
        ...(noteOrgId ? { organizationId: noteOrgId } : {}),
        candidate: { deletedAt: null },
      },
    });
    if (deletedRes.count !== 1) {
      throw new AppNotFoundException(
        APP_ERROR_CODES.RESOURCE_NOT_FOUND,
        `Note with ID ${noteId} not found`,
        { noteId, candidateId },
      );
    }

    if (noteOrgId) {
      this.eventsService?.emit({
        type: "CANDIDATES_CHANGED",
        organizationId: noteOrgId,
        data: { candidateId },
      });
      try {
        await this.auditLog?.logOrg(
          noteOrgId,
          user.id,
          AUDIT_ACTIONS.CANDIDATE_NOTE_DELETED,
          AUDIT_RESOURCES.CANDIDATE,
          { noteId },
          undefined,
          { targetId: candidateId, targetLabel: candidateId },
        );
      } catch {
        // Fail-open audit logging
      }
    }

    return { success: true, message: "Note deleted successfully" };
  }
}
