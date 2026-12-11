import { hasPermission, type Permission, Role } from "@haihire/shared";
import type { PermissionResolverService } from "./permission-resolver.service";

export interface WorkspacePermissionUser {
  id?: string;
  role?: string;
  isOwner?: boolean;
  organizationId?: string | null;
  organization?: { id?: string; ownerId?: string | null } | null;
}

/**
 * Checks whether the caller is the owner of the target organization or holds
 * the specified permission via PermissionResolverService (with static fallback).
 */
export async function resolveUserWorkspacePermission(
  permissionResolver: PermissionResolverService | undefined,
  user: WorkspacePermissionUser | null | undefined,
  permission: Permission,
  fallbackOrgId?: string | null,
): Promise<boolean> {
  if (!user) {
    return false;
  }

  const targetOrgId = user.organizationId || fallbackOrgId || undefined;
  const isOwner = Boolean(
    user.isOwner ||
    ((!user.organization?.id || user.organization.id === targetOrgId) &&
      user.organization?.ownerId &&
      user.organization.ownerId === user.id),
  );
  if (isOwner) {
    return true;
  }

  if (!user.role) {
    return false;
  }

  if (permissionResolver && targetOrgId) {
    return permissionResolver.resolvePermission(
      targetOrgId,
      user.role as Role,
      permission,
    );
  }

  return hasPermission(user.role, permission);
}
