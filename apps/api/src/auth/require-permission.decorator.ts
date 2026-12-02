import { SetMetadata } from "@nestjs/common";
import type { Permission } from "@haihire/shared";

export const PERMISSION_KEY = "permission";
export const ANY_PERMISSIONS_KEY = "anyPermissions";

/**
 * Decorator to enforce permission-based access control on routes.
 * Evaluated by RolesGuard (or RequirePermissionGuard).
 */
export const RequirePermission = (permission: Permission) =>
  SetMetadata(PERMISSION_KEY, permission);

/**
 * Decorator to enforce that the caller holds at least one of the listed permissions.
 * Evaluated by RolesGuard (or RequirePermissionGuard).
 */
export const RequireAnyPermission = (
  first: Permission,
  ...rest: Permission[]
) => SetMetadata(ANY_PERMISSIONS_KEY, [first, ...rest]);
