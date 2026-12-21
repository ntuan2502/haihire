import { Injectable, Inject, Optional } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { PrismaService } from "../../prisma/prisma.service";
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

const ACTIVE_APPLICATION_WHERE = {
  deletedAt: null,
  job: { deletedAt: null },
  candidate: { deletedAt: null },
} as const;

@Injectable()
export class ApplicationsNotesService {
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
    applicationId: string,
    tenantOrgOrUser?: string | AuthenticatedUser | null,
    assignedInterviewerId?: string | null,
  ) {
    const tenantOrgId =
      typeof tenantOrgOrUser === "object" && tenantOrgOrUser !== null
        ? (tenantOrgOrUser as AuthenticatedUser).organizationId
        : tenantOrgOrUser;

    const app = await this.prisma.application.findFirst({
      where: { id: applicationId, deletedAt: null },
      include: {
        job: { select: { organizationId: true, deletedAt: true } },
        candidate: { select: { organizationId: true, deletedAt: true } },
      },
    });

    if (
      !app ||
      app.deletedAt ||
      app.job?.deletedAt ||
      app.candidate?.deletedAt
    ) {
      throw new AppNotFoundException(
        APP_ERROR_CODES.APPLICATION_NOT_FOUND,
        `Application with ID ${applicationId} not found`,
        { applicationId },
      );
    }

    const appOrgId =
      (app as { organizationId?: string }).organizationId ||
      app.job?.organizationId ||
      app.candidate?.organizationId;
    if (tenantOrgId && appOrgId && tenantOrgId !== appOrgId) {
      throw new AppForbiddenException(
        APP_ERROR_CODES.APPLICATION_INVALID_ORGANIZATION,
        "Access denied: application belongs to another organization.",
        { applicationId },
      );
    }

    const targetOrgId = tenantOrgId || appOrgId || "";

    if (assignedInterviewerId) {
      const assignedInterview = await this.prisma.interview.findFirst({
        where: {
          applicationId,
          interviewerId: assignedInterviewerId,
          ...(targetOrgId ? { organizationId: targetOrgId } : {}),
          deletedAt: null,
        },
        select: { id: true },
      });
      if (!assignedInterview) {
        throw new AppForbiddenException(
          APP_ERROR_CODES.FORBIDDEN,
          "Access denied: you can only view notes for applications assigned to your interviews.",
          { applicationId },
        );
      }
    }

    const notes = await this.prisma.applicationNote.findMany({
      where: {
        applicationId,
        ...(targetOrgId ? { organizationId: targetOrgId } : {}),
      },
      orderBy: { createdAt: "desc" },
    });

    return attachNoteAuthorAvatars(this.prisma, notes);
  }

  async createNote(
    applicationId: string,
    dto: NoteContentSchema,
    user: {
      id: string;
      name?: string;
      role?: string;
      avatarUrl?: string | null;
      organizationId?: string | null;
    },
  ) {
    const app = await this.prisma.application.findFirst({
      where: { id: applicationId, deletedAt: null },
      include: {
        job: { select: { organizationId: true, deletedAt: true } },
        candidate: { select: { organizationId: true, deletedAt: true } },
      },
    });

    if (
      !app ||
      app.deletedAt ||
      app.job?.deletedAt ||
      app.candidate?.deletedAt
    ) {
      throw new AppNotFoundException(
        APP_ERROR_CODES.APPLICATION_NOT_FOUND,
        `Application with ID ${applicationId} not found`,
        { applicationId },
      );
    }

    const appOrgId =
      (app as { organizationId?: string }).organizationId ||
      app.job?.organizationId ||
      app.candidate?.organizationId;
    if (user.organizationId && appOrgId && user.organizationId !== appOrgId) {
      throw new AppForbiddenException(
        APP_ERROR_CODES.APPLICATION_INVALID_ORGANIZATION,
        "Access denied: cannot add notes to another organization's application.",
        { applicationId },
      );
    }

    const targetOrgId = user.organizationId || appOrgId || "";

    const note = await this.prisma.applicationNote.create({
      data: {
        organizationId: targetOrgId,
        applicationId,
        authorId: user.id,
        authorName: user.name || "User",
        authorRole: user.role || "MEMBER",
        content: dto.content.trim(),
        isEdited: false,
      },
    });

    if (targetOrgId) {
      this.eventsService?.emit({
        type: "APPLICATIONS_CHANGED",
        organizationId: targetOrgId,
        data: { applicationId: app.id },
      });
      try {
        await this.auditLog?.logOrg(
          targetOrgId,
          user.id,
          AUDIT_ACTIONS.APPLICATION_NOTE_CREATED,
          AUDIT_RESOURCES.APPLICATION,
          { noteId: note.id, contentLength: note.content.length },
          undefined,
          { targetId: app.id, targetLabel: app.id },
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
    applicationId: string,
    noteId: string,
    organizationId?: string | null,
  ) {
    const note = await this.prisma.applicationNote.findFirst({
      where: {
        id: noteId,
        applicationId,
        application: ACTIVE_APPLICATION_WHERE,
        ...(organizationId ? { organizationId } : {}),
      },
    });

    if (!note) {
      throw new AppNotFoundException(
        APP_ERROR_CODES.RESOURCE_NOT_FOUND,
        `Note with ID ${noteId} not found`,
        { noteId, applicationId },
      );
    }

    return note;
  }

  async updateNote(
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
    const note = await this.findScopedNoteOrThrow(
      applicationId,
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
    const updatedNotes = await this.prisma.applicationNote.updateManyAndReturn({
      where: {
        id: noteId,
        applicationId,
        ...(noteOrgId ? { organizationId: noteOrgId } : {}),
        application: ACTIVE_APPLICATION_WHERE,
      },
      data: {
        content: trimmedContent,
        isEdited: true,
        editHistory: nextEditHistory as unknown as Prisma.InputJsonValue,
      },
    });
    if (updatedNotes.length !== 1) {
      throw new AppNotFoundException(
        APP_ERROR_CODES.RESOURCE_NOT_FOUND,
        `Note with ID ${noteId} not found`,
        { noteId, applicationId },
      );
    }
    const updatedNote = updatedNotes[0];

    if (noteOrgId) {
      this.eventsService?.emit({
        type: "APPLICATIONS_CHANGED",
        organizationId: noteOrgId,
        data: { applicationId },
      });
      try {
        await this.auditLog?.logOrg(
          noteOrgId,
          user.id,
          AUDIT_ACTIONS.APPLICATION_NOTE_UPDATED,
          AUDIT_RESOURCES.APPLICATION,
          {
            noteId,
            previousLength: note.content.length,
            newLength: trimmedContent.length,
          },
          undefined,
          { targetId: applicationId, targetLabel: applicationId },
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
    applicationId: string,
    noteId: string,
    user: {
      id: string;
      role?: string;
      isOwner?: boolean;
      organizationId?: string | null;
    },
  ) {
    const note = await this.findScopedNoteOrThrow(
      applicationId,
      noteId,
      user.organizationId,
    );
    assertCanManageNote(note, user, "delete");

    const noteOrgId = note.organizationId || user.organizationId;
    const deletedRes = await this.prisma.applicationNote.deleteMany({
      where: {
        id: noteId,
        applicationId,
        ...(noteOrgId ? { organizationId: noteOrgId } : {}),
        application: ACTIVE_APPLICATION_WHERE,
      },
    });
    if (deletedRes.count !== 1) {
      throw new AppNotFoundException(
        APP_ERROR_CODES.RESOURCE_NOT_FOUND,
        `Note with ID ${noteId} not found`,
        { noteId, applicationId },
      );
    }

    if (noteOrgId) {
      this.eventsService?.emit({
        type: "APPLICATIONS_CHANGED",
        organizationId: noteOrgId,
        data: { applicationId },
      });
      try {
        await this.auditLog?.logOrg(
          noteOrgId,
          user.id,
          AUDIT_ACTIONS.APPLICATION_NOTE_DELETED,
          AUDIT_RESOURCES.APPLICATION,
          { noteId },
          undefined,
          { targetId: applicationId, targetLabel: applicationId },
        );
      } catch {
        // Fail-open audit logging
      }
    }

    return { success: true, id: noteId };
  }
}
