import { APP_ERROR_CODES } from "@haihire/shared";
import { AppForbiddenException } from "./app-exception";

export interface AuthenticatedUser {
  id: string;
  sub?: string;
  name?: string;
  email?: string;
  role?: string;
  organizationId?: string | null;
  isOwner?: boolean;
  avatarUrl?: string | null;
}

/**
 * Verifies whether the authenticated user is allowed to edit or delete a note.
 * Only the original author may edit note content; org owners/admins may
 * additionally delete notes for moderation.
 */
export function assertCanManageNote(
  note: { authorId: string },
  user: { id: string; role?: string; isOwner?: boolean },
  action: "edit" | "delete",
): void {
  const isAuthor = note.authorId === user.id;
  if (action === "edit") {
    if (!isAuthor) {
      throw new AppForbiddenException(
        APP_ERROR_CODES.FORBIDDEN,
        "You can only edit your own notes.",
      );
    }
    return;
  }

  const isAdmin = Boolean(user.isOwner || user.role === "ADMIN");
  if (!isAuthor && !isAdmin) {
    throw new AppForbiddenException(
      APP_ERROR_CODES.FORBIDDEN,
      "You can only delete your own notes.",
    );
  }
}

interface UserAvatarLookupPrisma {
  user?: {
    findMany?: (args: {
      where: { id: { in: string[] } };
      select: { id: true; avatarUrl: true };
    }) => Promise<Array<{ id: string; avatarUrl: string | null }>>;
  };
}

/**
 * Enriches application/candidate note records with each author's current `avatarUrl`
 * from `User` using a single batched query so UI avatars display real photos cleanly.
 */
export async function attachNoteAuthorAvatars<T extends { authorId: string }>(
  prisma: UserAvatarLookupPrisma,
  notes: T[],
): Promise<Array<T & { authorAvatarUrl: string | null }>> {
  if (notes.length === 0) {
    return [];
  }

  const avatarByUserId = new Map<string, string | null>();
  const authorIds = Array.from(
    new Set(notes.map((n) => n.authorId).filter(Boolean)),
  );

  if (authorIds.length > 0 && typeof prisma.user?.findMany === "function") {
    try {
      const users = await prisma.user.findMany({
        where: { id: { in: authorIds } },
        select: { id: true, avatarUrl: true },
      });
      for (const usr of users) {
        avatarByUserId.set(usr.id, usr.avatarUrl ?? null);
      }
    } catch {
      // Fallback gracefully to null avatar URLs when lookup is unavailable in tests
    }
  }

  return notes.map((note) => ({
    ...note,
    authorAvatarUrl: avatarByUserId.get(note.authorId) ?? null,
  }));
}
