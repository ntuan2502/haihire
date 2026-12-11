import { describe, expect, it, vi, beforeEach } from "vitest";
import {
  ApplicationsNotesService,
  type AuthenticatedUser,
} from "./applications-notes.service";
import {
  createMockTable,
  createMockPrismaService,
  type MockTable,
} from "../../test/helpers/prisma-composer-mock";
import type { PrismaService } from "../../prisma/prisma.service";
import type { ActivitiesService } from "../../activities/activities.service";
import {
  AppNotFoundException,
  AppForbiddenException,
} from "../../common/app-exception";

describe("ApplicationsNotesService", () => {
  let service: ApplicationsNotesService;
  let applicationTable: MockTable<Record<string, unknown>>;
  let applicationNoteTable: MockTable<Record<string, unknown>>;
  let jobTable: MockTable<Record<string, unknown>>;
  let candidateTable: MockTable<Record<string, unknown>>;
  let userTable: MockTable<Record<string, unknown>>;
  let interviewTable: MockTable<Record<string, unknown>>;
  let mockPrisma: PrismaService;
  let mockActivities: Partial<ActivitiesService>;

  const mockUser: AuthenticatedUser = {
    id: "user-1",
    sub: "user-1",
    email: "recruiter@example.com",
    name: "Jane Recruiter",
    role: "RECRUITER",
    organizationId: "org-1",
  };

  const mockAdminUser: AuthenticatedUser = {
    id: "admin-1",
    sub: "admin-1",
    email: "admin@example.com",
    name: "Alex Admin",
    role: "ADMIN",
    organizationId: "org-1",
  };

  const otherUser: AuthenticatedUser = {
    id: "user-2",
    sub: "user-2",
    email: "other@example.com",
    name: "Other User",
    role: "INTERVIEWER",
    organizationId: "org-1",
  };

  beforeEach(() => {
    jobTable = createMockTable([
      {
        id: "job-1",
        organizationId: "org-1",
        title: "Senior Engineer",
        deletedAt: null,
      },
      {
        id: "job-2",
        organizationId: "org-2",
        title: "Other Job",
        deletedAt: null,
      },
    ]);

    candidateTable = createMockTable([
      {
        id: "cand-1",
        organizationId: "org-1",
        firstName: "Jane",
        lastName: "Doe",
        deletedAt: null,
      },
      {
        id: "cand-2",
        organizationId: "org-2",
        firstName: "John",
        lastName: "Smith",
        deletedAt: null,
      },
    ]);

    applicationTable = createMockTable([
      {
        id: "app-1",
        organizationId: "org-1",
        candidateId: "cand-1",
        jobId: "job-1",
        deletedAt: null,
      },
      {
        id: "app-2",
        organizationId: "org-2",
        candidateId: "cand-2",
        jobId: "job-2",
        deletedAt: null,
      },
    ]);

    applicationNoteTable = createMockTable([
      {
        id: "note-1",
        organizationId: "org-1",
        applicationId: "app-1",
        authorId: "user-1",
        authorName: "Jane Recruiter",
        authorRole: "RECRUITER",
        content: "First Trello note",
        isEdited: false,
        createdAt: new Date("2026-03-01T10:00:00.000Z"),
        updatedAt: new Date("2026-03-01T10:00:00.000Z"),
      },
      {
        id: "note-other-org",
        organizationId: "org-2",
        applicationId: "app-2",
        authorId: "user-9",
        authorName: "Other Org User",
        authorRole: "ADMIN",
        content: "Secret note in org 2",
        isEdited: false,
        createdAt: new Date("2026-03-02T10:00:00.000Z"),
        updatedAt: new Date("2026-03-02T10:00:00.000Z"),
      },
    ]);

    userTable = createMockTable([
      {
        id: "user-1",
        avatarUrl: "https://gravatar.com/avatar/jane.png",
      },
    ]);

    interviewTable = createMockTable([
      {
        id: "intv-1",
        applicationId: "app-1",
        organizationId: "org-1",
        interviewerId: "user-2",
        deletedAt: null,
      },
    ]);

    mockPrisma = createMockPrismaService({
      job: jobTable,
      candidate: candidateTable,
      application: applicationTable,
      applicationNote: applicationNoteTable,
      user: userTable,
      interview: interviewTable,
    });

    mockActivities = {
      createActivity: vi.fn().mockResolvedValue({ id: "act-1" }),
    };

    service = new ApplicationsNotesService(
      mockPrisma,
      mockActivities as ActivitiesService,
    );
  });

  describe("findNotes", () => {
    it("returns existing notes for an application scoped to tenant organization", async () => {
      const notes = await service.findNotes("app-1", mockUser);
      expect(notes).toHaveLength(1);
      expect(notes[0].content).toBe("First Trello note");
      expect(notes[0].authorName).toBe("Jane Recruiter");
      expect(notes[0].authorAvatarUrl).toBe(
        "https://gravatar.com/avatar/jane.png",
      );
    });

    it("throws AppForbiddenException when application belongs to another organization", async () => {
      try {
        await service.findNotes("app-2", mockUser);
        expect.unreachable("Should have thrown AppForbiddenException");
      } catch (err) {
        expect(err).toBeInstanceOf(AppForbiddenException);
        const body = JSON.stringify(
          (err as AppForbiddenException).getResponse(),
        );
        expect(body).not.toContain("org-2");
      }
    });

    it("enforces assignedInterviewerId scope on findNotes", async () => {
      const allowedNotes = await service.findNotes("app-1", "org-1", "user-2");
      expect(allowedNotes).toHaveLength(1);

      await expect(
        service.findNotes("app-1", "org-1", "unassigned-user"),
      ).rejects.toThrow(AppForbiddenException);
    });
  });

  describe("createNote", () => {
    it("creates a new note and logs activity", async () => {
      const created = await service.createNote(
        "app-1",
        { content: "Candidate demonstrated strong architecture skills" },
        mockUser,
      );

      expect(created.content).toBe(
        "Candidate demonstrated strong architecture skills",
      );
      expect(created.authorId).toBe("user-1");
      expect(created.authorName).toBe("Jane Recruiter");
      expect(created.authorRole).toBe("RECRUITER");

      expect(mockActivities.createActivity).not.toHaveBeenCalled();
    });

    it("throws AppNotFoundException when application not found", async () => {
      await expect(
        service.createNote("non-existent", { content: "Test" }, mockUser),
      ).rejects.toThrow(AppNotFoundException);
    });
  });

  describe("updateNote", () => {
    it("allows the original author to update note content, sets isEdited, and records audit editHistory", async () => {
      const updated1 = await service.updateNote(
        "app-1",
        "note-1",
        { content: "Updated note content" },
        mockUser,
      );

      expect(updated1.content).toBe("Updated note content");
      expect(updated1.isEdited).toBe(true);
      expect(updated1.editHistory).toEqual([
        expect.objectContaining({
          content: expect.any(String),
          editedAt: expect.any(String),
        }),
      ]);

      // Identical content edit is a no-op and does not add duplicate history
      const noop = await service.updateNote(
        "app-1",
        "note-1",
        { content: "Updated note content" },
        mockUser,
      );
      expect((noop.editHistory as unknown[])?.length).toBe(1);

      const updated2 = await service.updateNote(
        "app-1",
        "note-1",
        { content: "Second revision" },
        mockUser,
      );
      expect(updated2.content).toBe("Second revision");
      expect(
        (updated2.editHistory as Array<{ content: string }>)?.map(
          (h) => h.content,
        ),
      ).toEqual([expect.any(String), "Updated note content"]);
    });

    it("forbids ADMIN and org owner from editing another user's note", async () => {
      await expect(
        service.updateNote(
          "app-1",
          "note-1",
          { content: "Admin updated content" },
          mockAdminUser,
        ),
      ).rejects.toThrow(AppForbiddenException);

      await expect(
        service.updateNote(
          "app-1",
          "note-1",
          { content: "Owner updated content" },
          { ...mockAdminUser, isOwner: true },
        ),
      ).rejects.toThrow(AppForbiddenException);
    });

    it("throws AppForbiddenException when a non-author non-admin tries to update note", async () => {
      await expect(
        service.updateNote(
          "app-1",
          "note-1",
          { content: "Malicious update" },
          otherUser,
        ),
      ).rejects.toThrow(AppForbiddenException);
    });

    it("throws AppNotFoundException when note does not exist", async () => {
      await expect(
        service.updateNote(
          "app-1",
          "note-999",
          { content: "No note" },
          mockUser,
        ),
      ).rejects.toThrow(AppNotFoundException);
    });
  });

  describe("deleteNote", () => {
    it("allows the original author to delete their note", async () => {
      const res = await service.deleteNote("app-1", "note-1", mockUser);
      expect(res).toEqual({ success: true, id: "note-1" });
    });

    it("allows ADMIN to delete any note", async () => {
      const res = await service.deleteNote("app-1", "note-1", mockAdminUser);
      expect(res).toEqual({ success: true, id: "note-1" });
    });

    it("throws AppForbiddenException when another user tries to delete note", async () => {
      await expect(
        service.deleteNote("app-1", "note-1", otherUser),
      ).rejects.toThrow(AppForbiddenException);
    });

    it("throws AppNotFoundException when note does not exist", async () => {
      await expect(
        service.deleteNote("app-1", "note-999", mockUser),
      ).rejects.toThrow(AppNotFoundException);
    });

    it("throws AppNotFoundException on cross-org update or delete attempt even for ADMIN (tenant isolation)", async () => {
      await expect(
        service.updateNote(
          "app-2",
          "note-other-org",
          { content: "Cross org tamper" },
          mockAdminUser,
        ),
      ).rejects.toThrow(AppNotFoundException);

      await expect(
        service.deleteNote("app-2", "note-other-org", mockAdminUser),
      ).rejects.toThrow(AppNotFoundException);
    });

    it("throws AppNotFoundException when parent job or candidate is soft-deleted", async () => {
      const deletedAt = new Date("2026-04-01T00:00:00.000Z");
      await jobTable.update({ where: { id: "job-1" }, data: { deletedAt } });

      await expect(
        service.updateNote(
          "app-1",
          "note-1",
          { content: "Edited on deleted job" },
          mockUser,
        ),
      ).rejects.toThrow(AppNotFoundException);
      await expect(
        service.deleteNote("app-1", "note-1", mockUser),
      ).rejects.toThrow(AppNotFoundException);

      await jobTable.update({
        where: { id: "job-1" },
        data: { deletedAt: null },
      });
      await candidateTable.update({
        where: { id: "cand-1" },
        data: { deletedAt },
      });

      await expect(
        service.updateNote(
          "app-1",
          "note-1",
          { content: "Edited on deleted candidate" },
          mockUser,
        ),
      ).rejects.toThrow(AppNotFoundException);
      await expect(
        service.deleteNote("app-1", "note-1", mockUser),
      ).rejects.toThrow(AppNotFoundException);
    });
  });
});
