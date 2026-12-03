import { z } from "zod";
import type { Permission } from "./permissions";
import {
  ORG_SLUG_MAX_LENGTH,
  ORG_SLUG_MIN_LENGTH,
  ORG_SLUG_REGEX,
} from "./slug";

export const SOFT_DELETE_RECOVERY_DAYS = 30;
export const SOFT_DELETE_RECOVERY_MS =
  SOFT_DELETE_RECOVERY_DAYS * 24 * 60 * 60 * 1000;

export const TRASH_ENTITY_TYPES = [
  "job",
  "candidate",
  "application",
  "interview",
  "tracking_link",
] as const;

export type TrashEntityType = (typeof TRASH_ENTITY_TYPES)[number];

export const TRASH_ENTITY_PERMISSION_MAP: Record<TrashEntityType, Permission> =
  {
    job: "job:delete",
    candidate: "candidate:delete",
    application: "application:delete",
    interview: "interview:delete",
    tracking_link: "sourcing:delete",
  };

export const TRASH_ENTITY_PERMISSIONS: readonly Permission[] = [
  "job:delete",
  "candidate:delete",
  "application:delete",
  "interview:delete",
  "sourcing:delete",
];

export interface TrashParentBlocker {
  type: "job" | "candidate" | "application";
  id: string;
  label: string;
}

export interface TrashItem {
  id: string;
  entityType: TrashEntityType;
  title: string;
  subtitle?: string | null;
  deletedAt: string;
  expiresAt: string;
  daysRemaining: number;
  deletedById?: string | null;
  deletedByName?: string | null;
  blockedByParent?: TrashParentBlocker | null;
}

export interface TrashListResponse {
  items: TrashItem[];
  counts: Record<TrashEntityType, number>;
  allowedTypes: TrashEntityType[];
  total?: number;
  page?: number;
  limit?: number;
  totalPages?: number;
}

export interface DeletedOrganizationItem {
  id: string;
  name: string;
  slug: string;
  logoUrl?: string | null;
  deletedAt: string;
  expiresAt: string;
  daysRemaining: number;
  slugAvailable: boolean;
}

export interface RestoreTrashResult {
  success: boolean;
  entityType: TrashEntityType;
  id: string;
}

export { ORG_SLUG_REGEX };

export const restoreOrganizationSchema = z.object({
  newSlug: z
    .string()
    .trim()
    .toLowerCase()
    .min(ORG_SLUG_MIN_LENGTH)
    .max(ORG_SLUG_MAX_LENGTH)
    .regex(ORG_SLUG_REGEX, "Invalid organization slug format")
    .optional(),
});

export type RestoreOrganizationSchema = z.infer<
  typeof restoreOrganizationSchema
>;

export const trashQuerySchema = z.object({
  type: z.enum(["all", ...TRASH_ENTITY_TYPES]).optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export type TrashQuerySchema = z.infer<typeof trashQuerySchema>;

/**
 * Returns the oldest `deletedAt` timestamp still eligible for self-service recovery.
 */
export function getSoftDeleteRecoveryCutoff(now: Date = new Date()): Date {
  return new Date(now.getTime() - SOFT_DELETE_RECOVERY_MS);
}

/**
 * Returns the deadline timestamp after which self-service recovery is locked.
 */
export function getSoftDeleteExpiresAt(deletedAt: Date | string): Date {
  const parsed = deletedAt instanceof Date ? deletedAt : new Date(deletedAt);
  return new Date(parsed.getTime() + SOFT_DELETE_RECOVERY_MS);
}

/**
 * Returns remaining whole days (minimum 0) before self-service recovery expires.
 */
export function getSoftDeleteDaysRemaining(
  deletedAt: Date | string,
  now: Date = new Date(),
): number {
  const expiresAt = getSoftDeleteExpiresAt(deletedAt);
  const diffMs = expiresAt.getTime() - now.getTime();
  if (diffMs <= 0) return 0;
  return Math.ceil(diffMs / (24 * 60 * 60 * 1000));
}

/**
 * Checks whether a soft-deleted record is still within the 30-day self-service recovery window.
 */
export function isWithinSoftDeleteRecoveryWindow(
  deletedAt: Date | string,
  now: Date = new Date(),
): boolean {
  const parsed = deletedAt instanceof Date ? deletedAt : new Date(deletedAt);
  return parsed.getTime() >= getSoftDeleteRecoveryCutoff(now).getTime();
}
