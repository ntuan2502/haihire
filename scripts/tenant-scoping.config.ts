/**
 * Tenant Scoping Static Analysis Configuration
 *
 * Defines whitelists, models without organizationId columns,
 * and safe query patterns for multi-tenant data isolation verification.
 */

// 1. Models that physically DO NOT have an `organizationId` column in schema
// (schema.prisma). These models inherit tenant context from relational parents
// or use primary key scoping.
export const MODELS_WITHOUT_ORG_COLUMN = new Set([
  "Organization", // Primary key is `id`, queried by id or slug
  "User", // Decoupled from single-tenant state in Milestone 2 (no organizationId column)
  "UserSession", // User-scoped session rows without organizationId column
  "UserSecurityLog", // User-scoped security audit logs without organizationId column
  "UserActionToken", // User-scoped one-time verification/reset tokens without organizationId column
]);

// 2. Non-tenant-scoped or infrastructure service files excluded from tenant audit
export const NON_TENANT_SCOPED_FILES = [
  // Auth has no organization context during login / token verification
  "apps/api/src/auth/auth.service.ts",
  // Infrastructure services
  "apps/api/src/app.service.ts",
  "apps/api/src/common/encryption.service.ts",
  "apps/api/src/common/webhook/webhook-notifier.service.ts",
  "apps/api/src/email/email.service.ts",
  "apps/api/src/email/services/email-system.service.ts",
  // Enforces ScopedEmailLogFilter ({ organizationId } | { scope: "SYSTEM" }) at TypeScript compile time
  "apps/api/src/email/services/email-log-query.ts",
  "apps/api/src/events/events.service.ts",
  "apps/api/src/metrics/metrics.service.ts",
  "apps/api/src/minio/minio.service.ts",
  "apps/api/src/prisma/prisma.service.ts",
  // Public careers endpoints (unauthenticated candidates browsing jobs)
  "apps/api/src/jobs/jobs.public.service.ts",
];

// 3. The tenant-scoped business modules subject to strict static analysis
export const TENANT_SCOPED_MODULES = [
  "applications",
  "candidates",
  "jobs",
  "interviews",
  "sourcing",
  "activities",
  "organizations",
  "webhook-settings",
  "ai",
  "email",
  "notifications",
  "trash",
];

// 4. Safe query patterns or method names permitted without explicit organizationId
export const SAFE_QUERY_PATTERNS: RegExp[] = [
  // Public careers query by company slug
  /findBySlug/,
  // Health check query
  /healthCheck/,
  // Public tracking link click recording by token
  /recordClick/,
  // Public/cross-org invite token resolution before org membership exists (ORM & row-lock SQL)
  /where:\s*\{\s*token\b/,
  /WHERE\s+"token"\s*=/,
  // User-scoped default membership lookup when no active organization is selected yet
  /where:\s*\{\s*userId\s*\}/,
  /where:\s*\{\s*userId(?::[^,}]+)?\s*,\s*organization:\s*\{\s*deletedAt:\s*null\s*\}/,
  // Platform-wide audit log query (cross-organization administrative view)
  /findAllPlatform/,
  // Scheduled cross-org system maintenance retention sweeps guarded by withSystemRlsBypass
  /purgeExpiredOrgLogs/,
  /purgeExpiredOperationalData/,
  /runScheduledPermanentPurgeSweep/,
  /purgeExpiredRejectedApplications/,
  /purgeExpiredTrashRecords/,
  /purgeOrganizationPermanently/,
];
