# HaiHire Platform — AI Coding Agent Operating Guide (`AGENTS.md`)

> Authoritative operating contract for AI coding agents and contributors working in the **HaiHire** enterprise ATS monorepo (`apps/api`, `apps/web`, `packages/shared`).

---

See [Project Metrics](docs/PROJECT_METRICS.md) for the source-derived inventory.

---

## 1. Mandatory Reading Order & Skills

All AI agents working in this repository MUST read and follow:

1. **Architecture & Coding Rules:**
   - [Engineering Conventions](docs/architecture/conventions.md) — TypeScript discipline, centralized Zod env validation, `DtoPipe` coverage, 2-way i18n, multi-tenant `organizationId` scoping, Next.js 16 `src/proxy.ts` rules, and Shadcn `new-york` UI standards.
   - [Architectural Decisions](docs/decisions/DECISIONS.md) — Decisions `D-001` through `D-018` (including Prisma `7` Stable GA + `@prisma/adapter-pg`).
2. **HaiHire Specialized Agent Skills (`.agents/skills/`):**
   - [haihire-clean-code](.agents/skills/haihire-clean-code/SKILL.md) — 3-tier DRY reuse, SOLID & `<500 LOC` decomposition, fail-closed error discipline, nullable clearing, and `D-018` invariants.
   - [haihire-nextjs-react](.agents/skills/haihire-nextjs-react/SKILL.md) — Next.js `16` (`src/proxy.ts`), React `19`, Tailwind CSS `v4` (`oklch` + `@container`), vanilla `shadcn` (`new-york`), mandatory `AppButton`, shared primitives, Tiptap v3, and `pdfjs-dist`.
   - [haihire-forms-a11y](.agents/skills/haihire-forms-a11y/SKILL.md) — Controlled forms, `@haihire/shared` Zod validation, `useFormErrors`, `initialSnapshot` refetch safety, stale error handling, CSV/XLSX imports, and WCAG/ARIA A11y.
   - [haihire-frontend-data-i18n](.agents/skills/haihire-frontend-data-i18n/SKILL.md) — TanStack Query `v5` (`orgId` keys, `keepPreviousDataForSameOrg`, `onError` invalidation), Axios 401 queue, SSE lifecycle, `useOptionalI18n`, 2-tier vi/en i18n.
   - [haihire-nestjs-backend](.agents/skills/haihire-nestjs-backend/SKILL.md) — NestJS `12` ESM (`esbuild`), explicit `@Inject`, `DtoPipe`, facade + sub-services, BullMQ queues/DLQs + schedulers, Outbox Relay, Silo/MinIO storage.
   - [haihire-security-rbac](.agents/skills/haihire-security-rbac/SKILL.md) — 3-cookie JWT + `UserSession.sid`, strict guard order, owner-scoped 5-role granular RBAC, CWE-204/CWE-525 hardening, 3-surface SSRF defense, AES-256-GCM encryption, magic-byte uploads.
   - [haihire-prisma-postgres](.agents/skills/haihire-prisma-postgres/SKILL.md) — Prisma `7` (`createSerializedPgAdapter`), `PROXIED_PRISMA_DELEGATES`, PostgreSQL `FORCE RLS`, `lint:tenant-scope`, row locks, partial unique indexes, soft-delete integrity.
   - [haihire-ai-engineering](.agents/skills/haihire-ai-engineering/SKILL.md) — LLM prompt-injection delimiters, native JSON + Zod validation, `AiGatewayService` routing/circuit breakers, PDF vs `unpdf`, SSRF pinning, and offline `mock-ai-http`.
   - [haihire-domain-workflows](.agents/skills/haihire-domain-workflows/SKILL.md) — Application stage state machine & optimistic `version`, apply saga + S3 compensation, interview locks, 30-day parent-child trash recovery, org ownership transfer, and sourcing locks.
   - [haihire-performance](.agents/skills/haihire-performance/SKILL.md) — Dynamic `import()` code splitting, TanStack Query & debounce timings, Kanban optimism, N+1 batching, composite/`pg_trgm` indexes, `pg.Pool` limits, and L1/L2 Valkey caching.
   - [haihire-observability-sre](.agents/skills/haihire-observability-sre/SKILL.md) — Correlation IDs & zero-PII HTTP logging, Prometheus cardinality + alert rules, SRE runbooks, and zero-downtime Prisma + RLS migration checklists.
   - [haihire-testing-qa](.agents/skills/haihire-testing-qa/SKILL.md) — Vitest `5` (API `node` + Web `jsdom` global `@/i18n`), full `createMockPrismaService`, sequential Windows execution, Playwright E2E fixtures, AST `pnpm test:diff`.
   - [haihire-devops-release](.agents/skills/haihire-devops-release/SKILL.md) — `pnpm` `12` catalog/overrides, Turborepo, Husky/commitlint hooks, CI gates (`pnpm check:all`), Node 26 Dockerfiles, 3-tier Caddy/Nginx, backups, GitHub Workflows.

---

## 2. Verified Platform Architecture Snapshot

_(See [Project Metrics](docs/PROJECT_METRICS.md) for live model, endpoint, error code, RLS, CI gate, and skill counts.)_

| Layer                                    | Implemented Stack & Ground Truth                                                                                                                                                                                                                                   | Authoritative Source                                                     |
| :--------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------- |
| **Runtime & Monorepo**                   | Node `26`, `pnpm` `12`, Turborepo, TypeScript `6`                                                                                                                                                                                                                  | [package.json](package.json), [pnpm-workspace.yaml](pnpm-workspace.yaml) |
| **Shared Contracts (`@haihire/shared`)** | `5` Roles, granular `Permission` matrix, shared `APP_ERROR_CODES`, typed `AppEventType` SSE events, `SourcingChannel`s, Zod schemas                                                                                                                                | [packages/shared/src/index.ts](packages/shared/src/index.ts)             |
| **Backend (`apps/api`)**                 | NestJS `12` (Express ESM -> `dist/server.mjs`), `AppModule` + `CommonModule` + REST/SSE API, BullMQ (`email`, `orphan-cleanup`, `ai-scoring`, `audit-log-retention`, `outbox-relay` + DLQs), `pgsty/silo` (`@aws-sdk/client-s3`, `haihire-resumes` private bucket) | [docs/api/overview.md](docs/api/overview.md)                             |
| **Database (`PostgreSQL 19.0`)**         | Prisma `7` (`@prisma/adapter-pg` + `pg.Pool`), soft-delete models (`Organization`, `Job`, `Candidate`, `Application`, `Interview`, `TrackingLink`), `FORCE ROW LEVEL SECURITY` (`haihire_rls_user`)                                                                | [docs/architecture/data-model.md](docs/architecture/data-model.md)       |
| **Frontend (`apps/web`)**                | Next.js `16` (`output: "standalone"`, `src/proxy.ts`), React `19`, Tailwind CSS `v4` (`oklch`), Shadcn `new-york` (`radix-ui` + `cn`), TanStack Query `v5`                                                                                                         | [apps/web/README.md](apps/web/README.md)                                 |

---

## 3. Agent Rules & Conflict Hierarchy

- **Prohibited Artifacts:** Do NOT create transient investigation/milestone markdown reports in root or `docs/`. Keep `docs/` synchronized cleanly with code changes.
- **Documentation Verification:** Never use `file://` URLs, backslashes (`\`), or unverified file paths in markdown files; run `pnpm lint:doc-links` and `pnpm lint:doc-sync` after doc edits.
- **Single Source of Truth:** Do not duplicate schemas, error tables, env definitions, volatile minor/patch package versions (keep major stack versions only; exact pins live in `package.json` and `pnpm-workspace.yaml`), or volatile inventory counts (models, endpoints, modules, error codes, permissions, E2E specs, CI gates, test/query counts) in overview/portal docs (`README.md`, `CONTRIBUTING.md`, `AGENTS.md`, `docs/README.md`, `apps/*/README.md`). Link to [docs/PROJECT_METRICS.md](docs/PROJECT_METRICS.md) (`pnpm docs:stats:write`) for source-derived counts or reference CLI commands (`pnpm test`, `pnpm lint:tenant-scope`) for per-PR measurements.
- **Conflict Precedence:** Ground-truth source code and [Engineering Conventions](docs/architecture/conventions.md) + [Architectural Decisions](docs/decisions/DECISIONS.md) take precedence over secondary notes.

---

## 4. Documentation Index

| Area                        | Document                                                                                 |
| :-------------------------- | :--------------------------------------------------------------------------------------- |
| **Documentation Portal**    | [docs/README.md](docs/README.md)                                                         |
| **Platform Metrics**        | [docs/PROJECT_METRICS.md](docs/PROJECT_METRICS.md)                                       |
| **System Overview**         | [docs/architecture/system-overview.md](docs/architecture/system-overview.md)             |
| **Data Model**              | [docs/architecture/data-model.md](docs/architecture/data-model.md)                       |
| **Security & RBAC**         | [docs/architecture/security-rbac.md](docs/architecture/security-rbac.md)                 |
| **Conventions (SSOT)**      | [docs/architecture/conventions.md](docs/architecture/conventions.md)                     |
| **Architectural Decisions** | [docs/decisions/DECISIONS.md](docs/decisions/DECISIONS.md)                               |
| **REST & SSE API**          | [docs/api/overview.md](docs/api/overview.md)                                             |
| **Developer Onboarding**    | [docs/guides/onboarding.md](docs/guides/onboarding.md)                                   |
| **SRE & Ops Runbooks**      | [docs/runbooks/alerts.md](docs/runbooks/alerts.md)                                       |
| **Releases & Versioning**   | [CHANGELOG.md](CHANGELOG.md), [docs/runbooks/versioning.md](docs/runbooks/versioning.md) |

---

## 5. Key Verification Commands

```bash
# Mandatory CI architecture & build pipeline (default gates + optional --e2e; see docs/PROJECT_METRICS.md)
pnpm check:all

# Individual verification gates
pnpm lint:doc-links
pnpm lint:doc-sync
pnpm lint:tenant-scope
pnpm lint:dtopipe
pnpm lint:i18n
pnpm lint:error-i18n
pnpm lint:env-sync
pnpm lint:nextjs-conventions
pnpm lint:typography
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm docs:stats:write
```
