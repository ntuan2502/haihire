/**
 * Returns true when an error thrown by Prisma represents the given Prisma
 * error code (e.g. `"P2002"`, `"P2025"`), regardless of ESM Error boundaries.
 */
export function isPrismaErrorCode(error: unknown, code: string): boolean {
  return Boolean(
    error &&
    typeof error === "object" &&
    "code" in error &&
    (error as { code?: unknown }).code === code,
  );
}

/**
 * Returns true when an error thrown by Prisma represents PostgreSQL error code P2002
 * (unique constraint violation), regardless of adapter/ESM Error boundary.
 */
export function isPrismaUniqueConstraintError(error: unknown): boolean {
  return isPrismaErrorCode(error, "P2002");
}
