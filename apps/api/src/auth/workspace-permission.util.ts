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

export interface WorkspaceReadScope {
  canViewAllApplications: boolean;
  canViewAssignedApplications: boolean;
  canViewApplications: boolean;
  assignedInterviewerId?: string;
  canViewAllInterviews: boolean;
  canViewOwnInterviews: boolean;
  canViewInterviews: boolean;
  interviewerFilterId?: string;
}

/**
 * Resolves the caller's two-tier read scope for applications and interviews
 * (unrestricted vs assigned/own only) using a single centralized helper.
 */
export async function resolveWorkspaceReadScope(
  permissionResolver: PermissionResolverService | undefined,
  user: WorkspacePermissionUser | null | undefined,
  fallbackOrgId?: string | null,
): Promise<WorkspaceReadScope> {
  const [
    canViewAllApplications,
    rawCanViewAssignedApplications,
    canViewAllInterviews,
    canViewOwnInterviews,
  ] = await Promise.all([
    resolveUserWorkspacePermission(
      permissionResolver,
      user,
      "application:view",
      fallbackOrgId,
    ),
    resolveUserWorkspacePermission(
      permissionResolver,
      user,
      "application:view_assigned",
      fallbackOrgId,
    ),
    resolveUserWorkspacePermission(
      permissionResolver,
      user,
      "interview:view",
      fallbackOrgId,
    ),
    resolveUserWorkspacePermission(
      permissionResolver,
      user,
      "interview:view_own",
      fallbackOrgId,
    ),
  ]);

  const canViewAssignedApplications =
    !canViewAllApplications &&
    rawCanViewAssignedApplications &&
    Boolean(user?.id);
  const canViewApplications =
    canViewAllApplications || canViewAssignedApplications;
  const assignedInterviewerId = canViewAssignedApplications
    ? user?.id
    : undefined;

  const canViewInterviews = canViewAllInterviews || canViewOwnInterviews;
  const interviewerFilterId = canViewAllInterviews
    ? undefined
    : canViewOwnInterviews
      ? (user?.id ?? "__none__")
      : "__none__";

  return {
    canViewAllApplications,
    canViewAssignedApplications,
    canViewApplications,
    assignedInterviewerId,
    canViewAllInterviews,
    canViewOwnInterviews,
    canViewInterviews,
    interviewerFilterId,
  };
}

export function buildApplicationScopeWhere(
  scope?: Pick<WorkspaceReadScope, "assignedInterviewerId">,
) {
  return scope?.assignedInterviewerId
    ? {
        interviews: {
          some: {
            interviewerId: scope.assignedInterviewerId,
            deletedAt: null,
          },
        },
      }
    : {};
}

export function buildInterviewScopeWhere(
  scope?: Pick<WorkspaceReadScope, "interviewerFilterId">,
) {
  return scope?.interviewerFilterId
    ? { interviewerId: scope.interviewerFilterId }
    : {};
}
