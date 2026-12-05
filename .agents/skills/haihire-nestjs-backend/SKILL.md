---
name: haihire-nestjs-backend
description: Develops NestJS 12 ESM backend modules, facade/sub-service architecture, DtoPipe validation, common utilities, BullMQ queues and schedulers, transactional Outbox relay, AI Gateway, and Silo/MinIO storage in apps/api. Use when adding endpoints, DTOs, services, queues, AI features, or storage workflows in HaiHire.
---

# HaiHire NestJS 12 Backend, Queues, Outbox & AI Gateway Skill

Stack baselines verified in `apps/api/package.json` and `apps/api/src/app.module.ts` (exact dependency versions pinned in `apps/api/package.json`):
- **Framework**: NestJS `12` on `@nestjs/platform-express`, ESM (`"type": "module"`), bundled via `esbuild --platform=node --format=esm --packages=external` to `dist/server.mjs` and `dist/cleanup-orphan-minio.mjs`
- **Architecture**: `18` project modules in `AppModule` (`12` tenant-scoped domain modules, `AuthModule`, `5` infra modules) + `CommonModule` (`docs/PROJECT_METRICS.md` for live counts)
- **Validation**: `DtoPipe()` ONLY (`apps/api/src/common/dto-validation.pipe.ts`) supporting `class-validator` and `@haihire/shared` Zod schemas (`query-schemas.ts` `z.strictObject` + `emptyToUndefined`, `@IsCandidatePhone()`)
- **Queues & Media**: `@nestjs/bullmq` + `bullmq` (`ioredis`), `@aws-sdk/client-s3`, `nodemailer`, `unpdf`

*(See `haihire-security-rbac` for JWT/guards/RBAC/SSRF/CWE controls, `haihire-prisma-postgres` for Prisma 7/RLS/locking, `haihire-ai-engineering` for LLM prompt/routing/circuit-breaker rules, and `haihire-domain-workflows` for stage/saga/interview/trash state machines.)*

---

## 1. ESM `esbuild` Rules, Validation & Error Envelopes

- **Explicit `@Inject(Token)` Everywhere:** Annotate every constructor dependency with `@Inject(Token)` (and `@Optional() @Inject(Token)` when optional). `esbuild` strips TypeScript `design:paramtypes` metadata; see `createThrottlerReflectorProviders()` in `apps/api/src/common/providers/throttler-reflector.provider.ts`.
- **`DtoPipe` is the Sole Validation Mechanism (`pnpm lint:dtopipe`):** Neither `AppModule` nor `main.ts` registers global `APP_PIPE` or `useGlobalPipes()`. Every `@Body(...)` and `@Query(...)` MUST declare `DtoPipe(DtoOrZodSchema)` cleanly.
- **Structured Exceptions (`app-exception.ts` & `GlobalExceptionFilter`):** Throw typed `AppException` subclasses parameterized with `APP_ERROR_CODES` (`packages/shared/src/errors.ts`). `GlobalExceptionFilter` preserves `{ statusCode, code, message, params }`, formats `VALIDATION_ERROR` `fieldErrors`, duck-types `ThrottlerException` (`429 TOO_MANY_REQUESTS`), and masks unhandled `500` errors.
- **Fail-Fast Env (`apps/api/src/config/env.ts`):** Parse and validate all env vars via Zod on startup (`database-url.ts` derives `DATABASE_URL` from `POSTGRES_*`); register keys across `.env*` (`pnpm lint:env-sync`).

---

## 2. Facade Decomposition, Common Utilities & Import Chunking

- **Facade + `services/` Pattern:** Large domain modules (`applications`, `candidates`, `interviews`, `organizations`, `email`, `sourcing`) keep a thin controller-facing Facade service delegating to cohesive sub-services under `<module>/services/`.
- **Reusable Common Modules (`apps/api/src/common/`):** Reuse `CorrelationLogger` / `CorrelationIdMiddleware`, `createHttpsRedirectMiddleware`, `pagination.util.ts`, `date.util.ts` (`toTimestamp`/`toInstant`), `tenant-membership.util.ts`, `candidate-name.util.ts`, `doc-utils.ts` (`fixUtf8String`), `document-storage.util.ts`, `document-ref.ts`, `upload-utils.ts`, and `audit-diff.util.ts`.
- **Candidate Bulk Import (`apps/api/src/candidates/services/candidates-import.service.ts`):** Processes chunked requests bounded client-side at `150` rows / `64KB` UTF-8 (`@haihire/shared`), validates against per-field limits vs `4000`-char transport caps so bad cells fail per-row cleanly, and verifies duplicate-strategy RBAC (`candidate:view`, `candidate:update`, job access) with `deletedAt: null`.

---

## 3. BullMQ Queues, Schedulers & Transactional Outbox

All **5** queue/DLQ pairs expose `bullmq_queue_depth` and `bullmq_dlq_size` to `MetricsService`; **3** processors register BullMQ Job Schedulers via `upsertJobScheduler` in `onModuleInit` (skipped when `NODE_ENV === "test"`):
- `email-queue` / `email-dlq-queue` (`EmailProcessor`: sends via tenant `withTenantRls`, routes exhausted jobs to DLQ + webhook alerts).
- `orphan-cleanup-queue` / `orphan-cleanup-dlq` (`OrphanCleanupProcessor`: saga compensation deletions + `daily-minio-orphan-sweep` scheduler at `0 4 * * *` pushing Prometheus metrics to `PUSHGATEWAY_URL`; CLI script `dist/cleanup-orphan-minio.mjs`).
- `ai-scoring-queue` / `ai-scoring-dlq-queue` (`AiScoringProcessor`: `concurrency: 3`, `withTenantRls`, DLQ + webhook alerts).
- `audit-log-retention-queue` / `audit-log-retention-dlq` (`AuditLogRetentionProcessor`: `daily-audit-log-retention-sweep` at `0 3 * * *` pruning org audit logs plus expired sessions, security logs, notifications, and processed outbox events).
- `outbox-relay-queue` / `outbox-relay-dlq` (`OutboxRelayProcessor`: `outbox-relay-poll-sweep` every `5000ms` claiming `OutboxEvent` rows in batches of `50` with `FOR UPDATE SKIP LOCKED`, `60s` lease, `5` max attempts, exponential backoff up to `5m`, publishing to Redis channel **`haihire:outbox`** — distinct from SSE **`haihire:events`** — and routing terminal failures to DLQ).

---

## 4. AI Gateway & Private Silo/MinIO Storage

- **AI Module (`apps/api/src/ai/`):** Supports `5` providers (`OPENAI`, `ANTHROPIC`, `GEMINI`, `OPENROUTER`, `OPENAI_COMPATIBLE`) across `4` features (`APPLICATION_SCORING`, `SCREENING_QUESTIONS`, `SCORING_CRITERIA`, plus CV parsing) via `AiGatewayService` without external AI SDKs — see **`haihire-ai-engineering`** for full prompt-injection delimiter, routing/circuit-breaker, PDF/`unpdf`, and SSRF rules.
- **Silo / MinIO (`apps/api/src/minio/minio.service.ts` & `common/s3-client.ts`):** Private bucket `haihire-resumes` (`forcePathStyle: true`, `WHEN_REQUIRED` checksums). Scope keys under `tenants/${safeTenant}/...` and `users/${safeUserId}/...`, and stream exclusively through tenant/user-authorized download endpoints with `Cache-Control: no-store`.
