---
name: haihire-security-rbac
description: Governs HttpOnly cookie JWT sessions, multi-tenant guards, 5-role/43-permission dynamic RBAC, owner-scoped UI permissions, SSRF defense, AES-256-GCM encryption, and CWE hardening across apps/api, apps/web, and packages/shared. Use when implementing or auditing auth, guards, permissions, uploads/downloads, outbound HTTP/SMTP/AI calls, secrets, or security fixes.
---

# HaiHire Security, Auth, RBAC & CWE Hardening Skill

End-to-end security controls enforced across `apps/api`, `apps/web`, and `packages/shared` (verified against `scripts/audit-permissions.ts` and `docs/architecture/security-rbac.md`).

---

## 1. Auth Cookies, Session Revocation & Guard Ordering

- **3-Cookie Model:** Server issues HttpOnly `haihire_token` (15m), HttpOnly `haihire_refresh_token` (7d), and client-readable `haihire_has_org` (7d). Keep auth secrets strictly server-side; client session refreshes post an empty body with `withCredentials: true`.
- **Session Verification (`apps/api/src/auth/jwt.strategy.ts` & `events/events.service.ts`):**
  - Reject `payload.type === "refresh"` on API access, verify `user.tokenVersion`, AND verify `payload.sid` against `UserSession` (`revokedAt === null && expiresAt > now`). Fall back to another active organization if the active org is soft-deleted.
- **Strict Controller Guard Order (`pnpm lint:permissions`):**
  - Decorate protected routes in exact execution order: `JwtAuthGuard` -> `TenantGuard` / `ActiveTenantGuard` -> `RolesGuard`, paired with `@RequirePermission(...)` or `@RequireAnyPermission(...)` validated against `PERMISSION_LIST`.
  - `TenantGuard` (`apps/api/src/common/guards/tenant.guard.ts`) rejects conflicting or array `organizationId` values across `params`/`query`/`body` and synchronizes `req.user.{organizationId,role,isOwner,organization}` before `RolesGuard` checks `ownerId` bypass.
- **Auth-Before-Locks Rule:** Always validate cheap authorization/binding checks (such as `assertInviteEmailMatch`) **before** acquiring row locks (`FOR SHARE`/`FOR UPDATE`) or reading locked tenant state (`apps/api/src/organizations/services/organizations-invites.service.ts`).

---

## 2. Multi-Layer Dynamic RBAC (Backend & Frontend)

- **Role & Permission Model (`packages/shared/src/permissions.ts`):** `5` roles (`ADMIN`, `RECRUITER`, `HIRING_MANAGER`, `INTERVIEWER`, `MEMBER`) and `43` permissions (`PROJECT_METRICS.md`), including scoped view tiers (`application:view_assigned`, `interview:view_own`) resolved via `resolveWorkspaceReadScope` (`apps/api/src/auth/workspace-permission.util.ts`) and audited by `pnpm lint:rbac-scope`.
- **Resolution Precedence (`PermissionResolverService`):** Org Owner (`Organization.ownerId`) & `ADMIN` -> per-org `OrganizationRolePermission` override (L1 in-memory `60s` + L2 Valkey/Redis `haihire:permissions:<orgId>` `60s` + Pub/Sub `haihire:permissions:invalidate`) -> static `@haihire/shared` `PERMISSIONS` defaults. Non-Owner/non-ADMIN callers can never grant/revoke permissions or modify `ADMIN` accounts.
- **Frontend Permission Discipline:**
  - Use `usePermissionState(perm)` (`{ allowed, isLoading }`) for page-level guards so custom-role lookups finish before rendering `403` (`StatusState`) or redirecting; use `useHasPermission(perm)` for controls.
  - **Owner-Scoped UI Permissions:** When a shared list aggregates records from multiple entities, check each item's owning resource permission (e.g., `CandidateDocumentsList` checks `doc.sourceApplicationId ? "application:document_download" : "candidate:document_download"`).

---

## 3. Anti-Enumeration, Cache Hardening & Secret Protection (CWE)

- **CWE-204 (Anti-Enumeration & Redaction):** Avoid leaking foreign tenant resource existence via 403 vs 404 probes or unnecessary `runWithSystemRlsBypass` lookups (e.g., `applications-notes.service.ts` returns uniform `404 RESOURCE_NOT_FOUND`). Whenever returning `403`, never leak foreign `organizationId` or private metadata in error payloads. Protect `GET /metrics` with `404` when `METRICS_TOKEN` is unset in production and SHA-256 + `crypto.timingSafeEqual`.
- **CWE-525 (Cache-Control Policy):** Set `Cache-Control: no-store` on all private resume/application document streams (`apps/api/src/common/document-storage.util.ts`); keep authenticated avatars `private, max-age=...` and public org logos `public, max-age=...`.
- **AES-256-GCM Encryption (`apps/api/src/common/encryption.service.ts`):** Encrypt stored integration secrets (`EmailSetting`, `OrganizationWebhookSetting`, `OrganizationAiConnection`) using per-record 16-byte random salt + `scryptSync` (`salt:iv:authTag:ciphertext`), bounded key cache, `computeAuditDiff` `[REDACTED]` masking (`audit-diff.util.ts`), and `sanitizeLogPath`.

---

## 4. SSRF, Upload Verification, XSS & Injection Defenses

- **Outbound SSRF Defense across 3 Surfaces (`apps/api/src/common/network.util.ts`):**
  1. **Webhooks (`webhook-http.ts`):** HTTPS-only, `agent: false`, DNS-rebinding-safe `lookup: lookupPublicAddress`, no redirects, `5s` timeout.
  2. **SMTP (`smtp.transporter.ts`):** `validatePublicHost` + custom `getSocket` with `lookupPublicAddress` + TLS >= 1.2 (`rejectUnauthorized` in prod).
  3. **AI Providers (`ai-provider.client.ts`):** Blocks cloud metadata IPs (`169.254.169.254`, `100.100.100.200`, `metadata.google.internal`), IPv4-mapped IPv6, private ranges, and embedded URL credentials; only opt-in `AI_ALLOWED_INTERNAL_HOSTS` permits self-hosted endpoints.
- **Upload Magic Bytes & Private Silo/MinIO (`upload-utils.ts`, `document-ref.ts`):**
  - Sanitize filenames with cross-platform regex (no `path.basename`); validate PDF magic bytes (`%PDF-` header + trailing `%%EOF` within 2KB -> `UPLOAD_TRUNCATED_FILE`) and image magic bytes (`PNG`/`JPEG`/`WebP`); block `..` / percent-encoded traversal; enforce `tenants/<orgId>/...` via `assertValidTenantResumeKey`; verify ref-count (`hasRemainingDocumentUrlReference`) before deleting S3 objects.
- **XSS, Email Header & CSV Formula Injection:**
  - Sanitize HTML strictly against `@haihire/shared` `RICH_TEXT_ALLOWED_TAGS`/`SCHEMES` (`apps/api/src/common/html-sanitizer.ts` via `sanitize-html`; `apps/web/src/lib/sanitize-rich-text.ts` SSR-safe parser — **do not use `dompurify`**), strip CR/LF via `interpolateEmailSubject`, and neutralize spreadsheet formulas (`^[=+\-@\t\r]`) with `escapeCsvCell`.
