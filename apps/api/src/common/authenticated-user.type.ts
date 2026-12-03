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
}

/**
 * Verifies whether the authenticated user is allowed to edit or delete a note
 * (author, org owner, or org admin).
 */
export function assertCanManageNote(
  note: { authorId: string },
  user: { id: string; role?: string; isOwner?: boolean },
  action: "edit" | "delete",
): void {
  const isAuthor = note.authorId === user.id;
  const isAdmin = Boolean(user.isOwner || user.role === "ADMIN");
  if (!isAuthor && !isAdmin) {
    throw new AppForbiddenException(
      APP_ERROR_CODES.FORBIDDEN,
      `You can only ${action} your own notes.`,
    );
  }
}
