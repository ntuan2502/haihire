/**
 * Returns true when an error thrown by Prisma represents PostgreSQL error code P2002
 * (unique constraint violation), regardless of adapter/ESM Error boundary.
 */
export function isPrismaUniqueConstraintError(error: unknown): boolean {
  return Boolean(
    error &&
    typeof error === "object" &&
    "code" in error &&
    (error as { code?: unknown }).code === "P2002",
  );
}
