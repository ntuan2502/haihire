---
name: haihire-prisma-postgres
description: Enforces Prisma 7.10.1 with @prisma/adapter-pg, AsyncLocalStorage transactions, PostgreSQL schema and row-level security rules, soft-delete filters, and multi-tenant organizationId query isolation. Use when editing schema.prisma, PrismaService, repositories, or service database queries in apps/api.
---

# HaiHire Prisma 7, PostgreSQL & Tenant Isolation Skill

Stack baselines verified in `apps/api/package.json`, `apps/api/prisma.config.ts`, and `apps/api/src/prisma/`:
- **Prisma**: `7.10.1` (`prisma`, `@prisma/client`, `@prisma/adapter-pg`) with `pg@^8.23.1` (`pg.Pool`)
- **Config (`apps/api/prisma.config.ts`)**: `defineConfig({ schema: "src/prisma/schema.prisma", datasource: { url: env("DATABASE_URL") } })`
- **Schema (`apps/api/src/prisma/schema.prisma`)**: `provider = "prisma-client-js"` (`datasource db { provider = "postgresql" }` without inline `url`)

---

## 1. Prisma 7 Driver Adapter Initialization

Per Prisma 7 official architecture:
- `schema.prisma` declares `datasource db { provider = "postgresql" }` without `url = env(...)`; CLI tools read `DATABASE_URL` from `apps/api/prisma.config.ts` (which loads root `.env`).
- Runtime `PrismaService` (`apps/api/src/prisma/prisma.service.ts`) instantiates a `pg.Pool` (`env.DATABASE_URL`), wraps it in `new PrismaPg(pool)`, and passes `{ adapter }` into `super({ adapter })`.
- Never instantiate a second standalone `PrismaClient` inside request handlers or services; inject `PrismaService` to share the single connection pool.
- Note on schema updates: production schema updates use `apps/api/src/prisma/schema.prisma` (`pnpm --filter api db:update` / `db:generate`).

---

## 2. `AsyncLocalStorage` Transaction Propagation

- Use `runInTransaction(this.prisma, async (tx) => ...)` (or `this.prisma.transaction(...)` / `executeTx`) whenever multiple writes must be atomic (e.g., application creation saga, org creation + membership creation, demo auto-seed ordering, ownership transfer).
- `PrismaService` stores the active interactive transaction client inside `AsyncLocalStorage` and exposes `this.tx` cleanly across `PrismaPg.$transaction`.
- **Organization ownership and membership:** Create the owner user before referencing its ID from the organization. Represent workspace membership through `OrganizationMember` and use the existing organization services to create related rows atomically.

---

## 3. Mandatory Multi-Tenant Query Isolation (`pnpm lint:tenant-scope`)

For authenticated HTTP requests, `TenantRlsInterceptor` propagates the tenant context into Prisma, and `PrismaService` wraps itself in an `AsyncLocalStorage` `Proxy` forwarding all Prisma model delegates (`34` models) and raw queries to `als.getStore()` inside `runInTransaction`. Keep explicit tenant filters in service queries and use the existing Prisma context helpers.

CI Gate 9 (`scripts/check-tenant-scoping.ts`) uses TypeScript AST static analysis to audit every Prisma query across all non-test `.ts` files (controllers, services, processors, utilities) in the **12 tenant-scoped modules** (`applications`, `candidates`, `jobs`, `interviews`, `sourcing`, `activities`, `organizations`, `webhook-settings`, `ai`, `email`, `notifications`, `trash`):
- Every query against a tenant-owned model (including `$queryRaw` / `$executeRaw`) MUST satisfy one of four verified rules:
  1. **Explicit `organizationId` / `targetOrgId` filter inside query arguments** (or local initializer variables such as `filteredWhere` / `identity` within the same enclosing method; `select` and `orderBy` projections are excluded so selecting `organizationId` without filtering in `where` fails the gate).
  2. **Model in `MODELS_WITHOUT_ORG_COLUMN`** (`Organization`, `User`, `UserSession`, `UserSecurityLog` — defined in `scripts/tenant-scoping.config.ts`). `Application`, `Interview`, and `TrackingClick` all carry `organizationId` directly and enforce both direct tenant filters/checks and parent ownership verification.
  3. **Parent ownership guard in the SAME enclosing method** (`entity.organizationId !== ...`, `entity.organizationId === ...`, `AppForbiddenException` whose condition verifies `.organizationId`, or prior parent ownership lookup referencing `organizationId`/`tenantOrgId`). Unrelated `throw new AppForbiddenException(...)` calls never exempt subsequent queries, and guards never leak across methods.
  4. **Explicitly whitelisted safe public pattern** in `SAFE_QUERY_PATTERNS` (`findBySlug`, `healthCheck`, `recordClick`, `findAllPlatform`, `where: { token ... }` / `WHERE "token" =` invite resolution, `where: { userId ... }` default membership lookup, and system retention sweeps guarded by `withSystemRlsBypass`).
- Never suppress cross-tenant warnings by copying unrelated guards into methods; enforce true relational `organizationId` filtering on `findMany`, `findFirst`, `update`, `updateMany`, and `deleteMany`, especially in enrichment queries (e.g., `candidate.findMany` and `job.findMany` inside `InterviewsQueryService`).

---

## 4. Soft Delete (`deletedAt` / `deletedById`) & Unique Constraint Rules

- **6 Soft-Deletable Models:** `Organization`, `Job`, `Candidate`, `Application`, `Interview`, and `TrackingLink` carry `deletedAt DateTime?` and `deletedById String?` with 30-day self-service recovery (`/settings/trash`, `TrashModule`, and `OrganizationsCoreService.restoreOrg`).
- Always filter `deletedAt: null` on active reads, counts, search lists, public job listings, public `/careers` pages (`organization: { deletedAt: null }`), auth/session org checks, and application sagas (`job.findFirst({ where: { id: dto.jobId, deletedAt: null } })`, `candidate.findFirst({ where: { id: candidateId, deletedAt: null } })`).
- **Atomic Conditional Restore & Partial Unique Indexes:** Active uniqueness uses PostgreSQL partial unique indexes (`WHERE "deletedAt" IS NULL`) on `Organization(slug)`, `Candidate(organizationId, email)`, `Application(jobId, candidateId)`, and `TrackingLink(token)` so soft-deleted history remains immutable and re-application creates a fresh active record. Conditional restore writes must match the observed `deletedAt` timestamp inside the transaction (plus `FOR SHARE` when syncing parent `PipelineStage.category` on `Application` restore) to guard against stale-snapshot races.
- For non-deleted lookups by relation (`Interview` -> `Application` -> `Job` / `Candidate` / notes), verify both the child and parent `deletedAt: null` / stage rules consistently before allowing mutations or restore.
