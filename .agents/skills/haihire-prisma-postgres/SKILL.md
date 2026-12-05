---
name: haihire-prisma-postgres
description: Enforces Prisma 7 with createSerializedPgAdapter, PROXIED_PRISMA_DELEGATES, AsyncLocalStorage transactions, 30-table PostgreSQL FORCE RLS, CI tenant-scoping rules, row locking (FOR UPDATE/SHARE/SKIP LOCKED), atomic writes, 6 partial unique indexes, soft-delete integrity, and Vietnamese unaccent search in apps/api. Use when editing schema.prisma, PrismaService, repositories, or DB queries.
---

# HaiHire Prisma 7, PostgreSQL, RLS & Concurrency Skill

Stack baselines verified in `apps/api/package.json`, `apps/api/prisma.config.ts`, and `apps/api/src/prisma/`:
- **Prisma**: `7` (`prisma`, `@prisma/client`, `@prisma/adapter-pg`, `pg`; exact lockstep pin in `apps/api/package.json`)
- **Schema (`apps/api/src/prisma/schema.prisma`)**: `34` models, `25` enums, `provider = "prisma-client-js"`, `datasource db { provider = "postgresql" }` (URL configured in `apps/api/prisma.config.ts`)

---

## 1. Driver Adapter, `PROXIED_PRISMA_DELEGATES` & Pool Initialization

- **Serialized Transaction Adapter (`apps/api/src/prisma/pg-serialized-adapter.ts`):** `PrismaService` wraps `PrismaPg` inside **`createSerializedPgAdapter(pool)`** to FIFO-serialize `queryRaw`/`executeRaw`/commit/rollback/savepoint operations per interactive transaction (preventing concurrent `pg.PoolClient` interleaving), with `pg.Pool` bounds (`max: 20`, `statement_timeout: 30000`, `idle_in_transaction_session_timeout: 60000`). `onModuleInit` runs `CREATE EXTENSION IF NOT EXISTS unaccent`.
- **Single Pool & Proxy Maintenance:** Never instantiate a standalone `PrismaClient` inside request handlers or services. When adding any model to `schema.prisma`, you **MUST** register its camelCase delegate name in `PROXIED_PRISMA_DELEGATES` (`apps/api/src/prisma/prisma.service.ts`, currently `34` models + `4` raw methods) or ALS transaction/RLS proxying will silently bypass it.
- **ESM Error Narrowing (`apps/api/src/common/prisma-error.util.ts`):** Always use `isPrismaErrorCode(err, "P2002")` / `isPrismaUniqueConstraintError(err)` rather than `err instanceof Prisma.PrismaClientKnownRequestError`.

---

## 2. ALS Transactions & PostgreSQL Row-Level Security (`30` Tables)

- **Transactions & RLS Helpers (`prisma.service.ts`):** Wrap multi-write workflows atomically in `runInTransaction(this.prisma, async (tx) => ...)` (`executeTx` / `prisma.transaction`), and scope background/public jobs with `runWithTenantRls` or `runWithSystemRlsBypass` (helpers degrade gracefully on unit-test mocks).
- **Strict RLS Nesting Guards:** All `30` tenant-scoped tables (of `34` models — only `Organization`, `User`, `UserSession`, and `UserSecurityLog` omit `organizationId`) enforce `ENABLE` + `FORCE ROW LEVEL SECURITY` under non-superuser `haihire_rls_user` (`app.current_tenant_id`, `app.bypass_rls`). Inside `PrismaService`:
  - `withTenantRls` throws if already inside a `bypassRls` tx or attempting to switch `tenantOrgId` mid-tx.
  - `withSystemRlsBypass` throws if called inside an active tenant-restricted tx.

*(See `haihire-observability-sre` for zero-downtime migration & mandatory RLS SQL checklists, and `haihire-performance` for composite index design & `pg.Pool` budgets.)*

---

## 3. Mandatory Multi-Tenant Query Isolation (`pnpm lint:tenant-scope`)

CI Gate 9 (`scripts/check-tenant-scoping.ts`) statically audits all non-test `.ts` files across the **12 tenant-scoped modules** (`applications`, `candidates`, `jobs`, `interviews`, `sourcing`, `activities`, `organizations`, `webhook-settings`, `ai`, `email`, `notifications`, `trash`). Every model query (`find*`, `update*`, `delete*`, `$queryRaw`, `$executeRaw`) MUST satisfy one of:
1. **Explicit `organizationId` / `targetOrgId` filter inside `where`** (selecting `organizationId` in `select`/`orderBy` does not pass).
2. **Model in `MODELS_WITHOUT_ORG_COLUMN`** (`Organization`, `User`, `UserSession`, `UserSecurityLog` in `scripts/tenant-scoping.config.ts`) paired with relational/caller membership checks.
3. **Parent ownership guard in the SAME enclosing method** checking `.organizationId` cleanly (guards never leak across methods).
4. **Whitelisted `SAFE_QUERY_PATTERNS`** (`findBySlug`, `healthCheck`, `recordClick`, `findAllPlatform`, invite `token` resolution, `userId` membership lookup, `withSystemRlsBypass` sweeps).

---

## 4. Row Locking, Atomic Writes, Partial Indexes & Soft Delete

- **In-Transaction Row Locks (Mock-Guarded):** Guard raw locks with `if (typeof (tx as { $queryRaw?: unknown }).$queryRaw === "function")` so composer-mock unit tests work alongside real Postgres:
  - `FOR UPDATE` on serialized mutations (e.g., `ai-settings` connection quota, `jobs` default stage seeding, `interviews` application lock, `organizations-invites` token row).
  - `FOR SHARE` on parent active checks (`job`, `organization`, `candidate`, `pipeline_stage` in `applications-saga`, `interviews-schedule`, `organizations-invites`, `trash`).
  - `FOR UPDATE SKIP LOCKED` in `OutboxRelayProcessor`; Redis `SET PX 5000 NX` + Lua release lock in `sourcing-lock.service.ts`.
- **Atomic Conditional Writes & Concurrency:** Use `updateManyAndReturn` (note notes updates in `applications-notes.service.ts`) instead of `updateMany` + separate `findFirst`; use versioned conditional writes (`applications-stage.service.ts` `version: { increment: 1 }` -> `409 APPLICATION_STAGE_CONFLICT`).
- **6 Partial Unique Indexes:** Active uniqueness uses `WHERE "deletedAt" IS NULL` on `Organization(slug)`, `Candidate(organizationId, LOWER(email))`, `Application(candidateId, jobId)`, `TrackingLink(token)`, plus `EmailTemplate(organizationId, type) WHERE isSystem = true` and `PipelineStage(organizationId, jobId, category) WHERE isDefault = true AND jobId IS NOT NULL`. Map `P2002` races to domain `409` conflict codes.
- **6 Soft-Deletable Models & Search:** `Organization`, `Job`, `Candidate`, `Application`, `Interview`, `TrackingLink` (`deletedAt`/`deletedById`, `30`-day recovery). Always filter `deletedAt: null` on active reads/mutations across BOTH child and parent relations (e.g., `ACTIVE_APPLICATION_WHERE` requiring active `application`, `job`, and `candidate`), and match observed `deletedAt` + lock active parents on `TrashService` restore. Use `findMatchingCandidateIds` (`apps/api/src/common/person-search.util.ts`) for accent-insensitive PostgreSQL `unaccent` + Vietnamese `đ/Đ` `TRANSLATE` search.
