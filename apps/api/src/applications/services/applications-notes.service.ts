import { Injectable, Inject, Optional } from "@nestjs/common";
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
  type AuthenticatedUser,
} from "../../common/authenticated-user.type";
import { APP_ERROR_CODES } from "@haihire/shared";
import type { CreateApplicationNoteDto } from "../dto/create-application-note.dto";
import type { UpdateApplicationNoteDto } from "../dto/update-application-note.dto";
import { EventsService } from "../../events/events.service";

export type { AuthenticatedUser };

@Injectable()
export class ApplicationsNotesService {
  constructor(
    @Inject(PrismaService)
    private readonly prisma: PrismaService,
    @Optional()
    @Inject(ActivitiesService)
    private readonly activitiesService?: ActivitiesService,
    @Optional()
    @Inject(EventsService)
    private readonly eventsService?: EventsService,
  ) {}

  async findNotes(
    applicationId: string,
    tenantOrgOrUser?: string | AuthenticatedUser | null,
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

    const notes = await this.prisma.applicationNote.findMany({
      where: {
        applicationId,
        ...(targetOrgId ? { organizationId: targetOrgId } : {}),
      },
      orderBy: { createdAt: "desc" },
    });

    return notes;
  }

  async createNote(
    applicationId: string,
    dto: CreateApplicationNoteDto,
    user: {
      id: string;
      name?: string;
      role?: string;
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

    // Record ActivityLog entry for timeline integration
    if (this.activitiesService && targetOrgId) {
      try {
        await this.activitiesService.createActivity({
          organizationId: targetOrgId,
          candidateId: app.candidateId,
          applicationId: app.id,
          type: "NOTE_ADDED",
          title: "Note Added",
          description: dto.content.trim(),
          actorId: user.id,
          actorName: user.name || "User",
          actorRole: user.role || "MEMBER",
        });
      } catch {
        // Ignore activity log failure
      }
    }

    if (targetOrgId) {
      this.eventsService?.emit({
        type: "APPLICATIONS_CHANGED",
        organizationId: targetOrgId,
        data: { applicationId: app.id },
      });
      this.eventsService?.emit({
        type: "ACTIVITIES_CHANGED",
        organizationId: targetOrgId,
        data: { candidateId: app.candidateId, applicationId: app.id },
      });
    }

    return note;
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
        application: { deletedAt: null },
        ...(organizationId ? { organizationId } : {}),
      },
    });

    if (!note) {
      if (organizationId) {
        const otherOrgNote = await runWithSystemRlsBypass(this.prisma, (tx) =>
          tx.applicationNote.findFirst({
            where: { id: noteId },
            select: { id: true, organizationId: true },
          }),
        );
        if (otherOrgNote && otherOrgNote.organizationId !== organizationId) {
          throw new AppForbiddenException(
            APP_ERROR_CODES.FORBIDDEN_READ_ONLY,
            "Access denied: note belongs to another organization.",
            { noteId, applicationId },
          );
        }
      }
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
    dto: UpdateApplicationNoteDto,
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

    const noteOrgId = note.organizationId || user.organizationId;
    const updatedRes = await this.prisma.applicationNote.updateMany({
      where: {
        id: noteId,
        applicationId,
        ...(noteOrgId ? { organizationId: noteOrgId } : {}),
        application: { deletedAt: null },
      },
      data: {
        content: dto.content.trim(),
        isEdited: true,
      },
    });
    if (updatedRes.count !== 1) {
      throw new AppNotFoundException(
        APP_ERROR_CODES.RESOURCE_NOT_FOUND,
        `Note with ID ${noteId} not found`,
        { noteId, applicationId },
      );
    }

    const updatedNote = await this.prisma.applicationNote.findFirst({
      where: {
        id: noteId,
        applicationId,
        ...(noteOrgId ? { organizationId: noteOrgId } : {}),
      },
    });
    if (!updatedNote) {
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
    }

    return updatedNote;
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
        application: { deletedAt: null },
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
    }

    return { success: true, id: noteId };
  }
}
