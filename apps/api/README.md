# HaiHire Backend API (`apps/api`)

Multi-tenant NestJS 12 REST & SSE backend bundled as a standalone ESM artifact (`dist/server.mjs`) via `esbuild`.

---

## Stack Summary

_(Dependency specifications live in [package.json](package.json) and [pnpm-workspace.yaml](../../pnpm-workspace.yaml); exact resolved versions are locked in [pnpm-lock.yaml](../../pnpm-lock.yaml).)_

- **Framework:** NestJS `12` (`@nestjs/platform-express`, `"type": "module"`)
- **Database:** PostgreSQL 19 + Prisma `7` (`@prisma/adapter-pg` + `pg.Pool`) in [src/prisma/schema.prisma](src/prisma/schema.prisma) (see [Project Metrics](../../docs/PROJECT_METRICS.md) for live model/enum/RLS counts)
- **Cache & Queues:** Valkey 9 (`ioredis`) + `@nestjs/bullmq` (`bullmq`) for `email-queue`/`email-dlq-queue`, `orphan-cleanup-queue`/`orphan-cleanup-dlq`, `ai-scoring-queue`/`ai-scoring-dlq-queue`, `audit-log-retention-queue`/`audit-log-retention-dlq`, and `outbox-relay-queue`/`outbox-relay-dlq`
- **Object Storage:** Silo (`pgsty/silo`, MinIO-compatible S3 via `@aws-sdk/client-s3`) with private bucket `haihire-resumes` and `tenants/<orgId>/` object key isolation
- **Validation & Security:** `DtoPipe` (`class-validator` + `@haihire/shared` Zod), `GlobalExceptionFilter`, `ThrottlerGuard`, `JwtAuthGuard`, `RolesGuard`, `TenantGuard`, constant-time `METRICS_TOKEN` check (`GET /metrics`), and encrypted per-org email/webhook secrets (`ENCRYPTION_SECRET`)

---

## Modules & Surface

`AppModule` ([src/app.module.ts](src/app.module.ts)) wires core domain and infrastructure modules (`Prisma`, `Redis`, `Minio`, `Auth`, `Events`, `Organizations`, `Jobs`, `Applications`, `Candidates`, `Interviews`, `Activities`, `Email`, `Sourcing`, `Notifications`, `WebhookSettings`, `Ai`, `Trash`, `Metrics`) alongside `AppController` (see [Project Metrics](../../docs/PROJECT_METRICS.md) for live module, controller, and endpoint counts). See [API Overview](../../docs/api/overview.md) and [Data Model](../../docs/architecture/data-model.md).

---

## Scripts

Run from repository root using `pnpm --filter api <script>` (or from `apps/api/`):

```bash
pnpm --filter api dev          # Start watch server via tsx (PORT from root .env, default 3001)
pnpm --filter api build        # Bundle ESM production artifact -> dist/server.mjs
pnpm --filter api start        # Run bundled node dist/server.mjs
pnpm --filter api lint         # Run ESLint
pnpm --filter api typecheck    # Run tsc --noEmit
pnpm --filter api test         # Run Vitest suite (backend + scripts/__tests__ + monitoring)
pnpm --filter api db:generate  # Generate Prisma client
pnpm --filter api db:update    # Push schema.prisma changes to database
pnpm --filter api db:verify    # Validate schema.prisma via prisma.config.ts
pnpm --filter api db:seed      # Seed demo/development data
```

> **Prisma 7 Note:** Datasource URL configuration lives in [prisma.config.ts](prisma.config.ts), not inside `schema.prisma`.
