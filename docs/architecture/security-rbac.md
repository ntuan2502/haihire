# Security Architecture & Dynamic RBAC

HaiHire implements defense-in-depth security across network boundaries, authentication cookies, tenant isolation, role/permission resolution, object storage, and outbound integrations.

---

## 1. Authentication & Session Lifecycle (`apps/api/src/auth/`)

- **HttpOnly Cookie JWT + Bearer Fallback:** `AuthController` (`POST /auth/login`, `POST /auth/register`, `POST /auth/refresh`, `POST /auth/logout`) issues signed JWT access/refresh tokens (`haihire_token`, `haihire_refresh_token`) alongside a client-readable org-membership hint cookie (`haihire_has_org`) evaluated by [apps/web/src/proxy.ts](../../apps/web/src/proxy.ts).
- **Immediate Session Revocation (`tokenVersion`):** `User.tokenVersion` increments on logout-all, `POST /auth/change-password`, and `POST /auth/reset-password`; `JwtStrategy` validates `payload.tokenVersion === user.tokenVersion` against PostgreSQL on authenticated requests.
- **Email Verification & Password Reset (`UserActionToken`):** SHA-256 hashed single-use action tokens (`apps/api/src/auth/auth-action-token.service.ts`) back `POST /auth/verify-email`, `POST /auth/resend-verification`, `POST /auth/forgot-password` (CWE-204 non-enumerating), and `POST /auth/reset-password` (atomic single-use consumption, `tokenVersion` increment, full `UserSession` revocation, and cookie clearing). When `REQUIRE_EMAIL_VERIFICATION` is `true` (default in `production`), unverified users can still sign in and join organizations via invite link, while creating new organizations (`POST /organizations`) and sending invite emails require `User.emailVerifiedAt`.
- **Self-Service DSAR (`apps/api/src/auth/account-dsar.service.ts`):** Rate-limited `GET /auth/me/export` returns `Cache-Control: no-store` JSON portability data (explicit Prisma `select` excluding `password` hashes, `avatarObjectKey`, and `UserActionToken`) and logs `ACCOUNT_DATA_EXPORTED`. Password-verified `DELETE /auth/me` locks the user row `FOR UPDATE`, blocks deletion while owning active organizations (`409 ACCOUNT_DELETE_ACTIVE_ORG_OWNER`), requires explicit `purgeSoftDeletedOrganizations: true` when owning only soft-deleted organizations (`409 ACCOUNT_DELETE_TRASH_ORG_CONFIRM_REQUIRED`), purges `onDelete: Restrict` tables with a zero-PII `PlatformAuditLog` (`ORG_PERMANENTLY_DELETED`), anonymizes `InviteLinkUsage.userEmailSnapshot` to `"[deleted-user]"`, queues user avatar cleanup on `ORPHAN_CLEANUP_QUEUE`, revokes sessions, and clears auth cookies.
- **Permanent Trash Erasure & Retention Policy RBAC:** Both manual immediate permanent deletion (`DELETE /trash/:entityType/:id` in `apps/api/src/trash/trash-purge.service.ts`) and updating `Organization.rejectedApplicationRetentionDays` (`7..365`, cannot be disabled) are restricted strictly to `Organization.ownerId` or `Role.ADMIN` (even if another role holds `org:update` or `*:delete` overrides). S3 dereferencing runs inside tenant/system RLS context and fails closed if reference scans error so shared files are never removed prematurely.
- **Frontend Silent Refresh Queue:** Axios interceptors ([apps/web/src/lib/api/client.ts](../../apps/web/src/lib/api/client.ts)) queue concurrent `401` failures behind a single `POST /auth/refresh` exchange before replaying or logging out cleanly.
- **SSE Authentication (`GET /events/sse`):** Accepts HttpOnly `haihire_token` cookie or `Authorization: Bearer <jwt>` header (no query string tokens) via `EventsService.subscribeWithToken`, rejecting invalid streams with `APP_ERROR_CODES.SSE_UNAUTHORIZED`.

---

## 2. Multi-Tenant Data Isolation

- **Global Request Boundary (`TenantGuard`):** [apps/api/src/common/guards/tenant.guard.ts](../../apps/api/src/common/guards/tenant.guard.ts) inspects `req.query.organizationId`, `req.body.organizationId`, and `req.params.organizationId` (rejecting conflicting or non-string inputs), validates active membership, and synchronizes `req.user.organizationId`, `req.user.role`, `req.user.isOwner`, and `req.user.organization` before `RolesGuard` executes, throwing `AppForbiddenException(ORG_FORBIDDEN_ACTION)` on unauthorized cross-tenant targets.
- **Service-Layer `organizationId` Scoping:** All **tenant-scoped backend modules** (`applications`, `candidates`, `jobs`, `interviews`, `sourcing`, `activities`, `organizations`, `webhook-settings`, `ai`, `email`, `notifications`, `trash`) enforce `organizationId` filtering in Prisma `where` clauses or parent relation verification.
- **Automated Static Gate (`pnpm lint:tenant-scope`):** [scripts/check-tenant-scoping.ts](../../scripts/check-tenant-scoping.ts) performs TypeScript AST analysis across all non-test files (controllers, services, processors, utilities) in all tenant-scoped modules (run `pnpm lint:tenant-scope` for live file and query counts), resolving local filter bindings, excluding `select`/`orderBy` projections, requiring `.organizationId` verification on parent/post guards, and isolating boundaries per method.

---

## 3. Dynamic Owner & 5-Role / 43-Permission RBAC

Definitions live in [packages/shared/src/permissions.ts](../../packages/shared/src/permissions.ts) and resolve dynamically via [apps/api/src/auth/permission-resolver.service.ts](../../apps/api/src/auth/permission-resolver.service.ts) and [apps/api/src/auth/roles.guard.ts](../../apps/api/src/auth/roles.guard.ts):

### 5 Roles

- `ADMIN` (full organizational access; immutable in `OrganizationRolePermission`)
- `RECRUITER` (requisitions, candidates, applications, documents, sourcing, email send)
- `HIRING_MANAGER` (pipeline stage moves, interviews, scorecards, read-only sourcing/candidates)
- `INTERVIEWER` (scoped access to own interviews via `interview:view_own`, assigned applications + candidate CV/details via `application:view_assigned`, scorecard submission, and resume downloads)
- `MEMBER` (organization & job baseline read-only view: `org:view`, `job:view`)

### Resolution Precedence

1. **Dynamic Owner Bypass (`Organization.ownerId`):** If `user.isOwner` or `user.organization?.ownerId === user.id`, `RolesGuard` grants full privileges unconditionally; ownership transfers atomically via `POST /organizations/my/transfer-ownership`.
2. **`ADMIN` Immutability:** `ADMIN` always resolves `true` for all `43` permissions (`ORG_ADMIN_PERMISSIONS_IMMUTABLE` blocks overrides).
3. **Per-Org Overrides (`OrganizationRolePermission`):** `PermissionResolverService` resolves role permissions using a 2-tier cache: L1 in-memory LRU (`60s` TTL) and L2 Valkey/Redis cache (`300s` TTL). When an admin updates or resets permissions (`POST /organizations/my/roles/permissions`), Redis pub/sub invalidation (`haihire:permissions:invalidate`) purges L1 and L2 caches instantly across all horizontal API replicas before falling back to `PERMISSIONS` defaults in `@haihire/shared`.
4. **Scoped Read Access & `candidate:view` PII Masking:** `application:view` and `interview:view` grant org-wide read access, whereas `application:view_assigned` and `interview:view_own` restrict queries, single-record endpoints, downloads, notes, activities, notifications, and sidebar nav-counts to records assigned to `user.id` (rejecting unassigned IDs with `403`). Callers accessing assigned applications via `application:view_assigned` receive unmasked candidate contact details and CV for those assigned applications; callers accessing org-wide `job:view` or `application:view` without `candidate:view` have candidate PII redacted to `"[Masked]"`.
5. **PostgreSQL RLS & Cross-Org Invites:** All tenant-scoped tables (see [Project Metrics](../PROJECT_METRICS.md), including `organization_member` and `platform_audit_log`) enforce PostgreSQL Row-Level Security (`FORCE ROW LEVEL SECURITY` under `haihire_rls_user`). Cross-organization invite acceptance (`OrganizationsInvitesService.join` / `joinByToken`) enters `withSystemRlsBypass` so authenticated users belonging to Org A can resolve and accept pending `InviteLink` tokens issued by Org B cleanly, and initial organization creation scopes its transaction via `withTenantRls(organizationId)`.

### 43 Permissions Inventory

- **Organization (`8`):** `org:view`, `org:update`, `org:delete`, `org:manage_members`, `org:manage_roles`, `org:manage_billing`, `org:transfer_ownership`, `org:view_audit_log`
- **Jobs (`4`):** `job:view`, `job:create`, `job:update`, `job:delete`
- **Candidates (`7`):** `candidate:view`, `candidate:create`, `candidate:update`, `candidate:delete`, `candidate:document_upload`, `candidate:document_download`, `candidate:document_delete`
- **Applications (`9`):** `application:view`, `application:view_assigned`, `application:create`, `application:update`, `application:update_stage`, `application:delete`, `application:document_upload`, `application:document_download`, `application:document_delete`
- **Interviews (`6`):** `interview:view`, `interview:view_own`, `interview:create`, `interview:update`, `interview:delete`, `interview:scorecard_submit`
- **Sourcing (`4`):** `sourcing:view`, `sourcing:create`, `sourcing:update`, `sourcing:delete`
- **Email (`4`):** `email:view`, `email:send`, `email:manage_templates`, `email:manage_settings`
- **Settings (`1`):** `settings:manage_integrations`

---

## 4. Infrastructure, Cryptography & Edge Controls

- **HTTP Hardening & Distributed Rate Limiting (`apps/api/src/main.ts`):** `ThrottlerModule` backed by `ThrottlerStorageRedisService` (`100` req / `60s` window) enforces distributed rate limiting across horizontal API replicas via atomic Redis operations (`haihire:throttler:*`), with automatic in-memory fallback during Redis degradation. Strict comma-separated CORS (`FRONTEND_URL`, `credentials: true`), CSP (`default-src 'self'; frame-ancestors 'none'`), `nosniff`, `DENY` framing, and production HTTPS redirect (exempting health/metrics probes and loopback).
- **Secrets at Rest:** Tenant SMTP passwords and Resend/SendGrid keys in `EmailSetting`, AI provider keys in `OrganizationAiConnection` (`encryptedApiKey`), and webhook tokens in `OrganizationWebhookSetting` are encrypted using AES-256-GCM derived from `ENCRYPTION_SECRET` (minimum `32` chars enforced on startup).
- **Private Storage (`MinIO`):** `haihire-resumes` bucket enforces private access with `tenants/<orgId>/...` path isolation, magic-byte upload checks, sanitized filenames, and authenticated download streaming.
- **Anti-Bot & Pilot Anti-Abuse Guardrails:** Cloudflare Turnstile (`apps/api/src/common/captcha.service.ts`) activates automatically when `TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY` are configured; public config serves at runtime via `GET /auth/public-config`, and server-side verification protects `POST /auth/register`, `POST /auth/forgot-password`, and public `POST /applications/apply` (exempting only authenticated members of the target job's organization). Configurable caps (`apps/api/src/common/abuse-guard.service.ts`, `0` = unlimited) enforce `MAX_OWNED_ORGS_PER_USER` (`3`, enforced on create, restore, and ownership transfer under a user-row lock), `MAX_ORG_STORAGE_MB` (`500`, pilot preflight check backed by a 60s cached S3 usage scan), and `MAX_INVITE_EMAILS_PER_ORG_PER_DAY` (`30`, failing closed on Redis outage).
- **Metrics & SSRF Protection:** `GET /metrics` checks `METRICS_TOKEN` via `crypto.timingSafeEqual` (returning `404` in production if unset); outbound webhook and custom SMTP destinations block private/loopback DNS targets against SSRF.
