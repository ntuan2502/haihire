---
name: haihire-observability-sre
description: Governs HaiHire correlation ID tracing, zero-PII HTTP/audit logging, Prometheus metrics and 20 alert rules, SRE incident runbooks, and zero-downtime Prisma migration + PostgreSQL RLS SQL checklists. Use when editing MetricsService, logging/correlation middleware, alert rules, runbooks, or Prisma SQL migrations.
---

# HaiHire Observability, SRE & Safe Migrations Skill

Authoritative sources: `apps/api/src/common/middleware/correlation-id.middleware.ts`, `apps/api/src/metrics/metrics.service.ts`, `monitoring/prometheus/alert-rules.yml`, `docs/runbooks/`, and `apps/api/src/prisma/migrations/`.

---

## 1. Correlation Tracing & Zero-PII Structured Logs

- **Request Context Propagation (`correlation-id.middleware.ts`):** `CorrelationIdMiddleware` reads or generates `x-request-id` (UUID), sets response header `X-Request-ID`, extracts client IP (`x-forwarded-for` first hop / `req.ip`) and user-agent, and runs downstream handlers inside `correlationStorage` (`AsyncLocalStorage`).
- **Correlation Logger & Log Sanitization:** `CorrelationLogger` (`apps/api/src/common/logger.service.ts`) attaches `[requestId]` to structured logs. HTTP access logging uses `sanitizeLogPath` to redact invite/join tokens and normalize dynamic UUID/ID segments into `/:id` (zero raw emails/tokens in logs), suppressing `<400` probe noise on `/health` and `/metrics`.

---

## 2. Prometheus Metrics & 20 Alert Rules

- **Cardinality & Timeout Protection (`apps/api/src/metrics/metrics.service.ts`):**
  - Enforces `MAX_CARDINALITY = 500` on route metric labels (excess distinct routes collapse to `"OTHER"`).
  - Probes all **5** BullMQ queue/DLQ pairs (`bullmq_queue_depth`, `bullmq_dlq_size`) under `QUEUE_FETCH_TIMEOUT_MS = 2500`, reporting `-1` when Valkey/Redis is unreachable so `HaiHireBullMqRedisDown` fires cleanly.
  - Tracks `haihire_service_health`, `haihire_redis_*`, `haihire_db_pool_active_connections`, and Pushgateway batch heartbeats (`9091` for backup and orphan MinIO cleanup scripts).
- **Authenticated Scrape Endpoint (`GET /metrics`):** Returns `404` when `METRICS_TOKEN` is unset in `production` and verifies `Authorization: Bearer <token>` via SHA-256 + `crypto.timingSafeEqual` (CWE-208 mitigation). Caddy explicitly returns `403` on public `/metrics*` requests.
- **Alert Rules (`monitoring/prometheus/alert-rules.yml`):** Defines **`20`** alert rules labeled `team: sre`. Validate every edit with `pnpm lint:prometheus-rules` and `monitoring/prometheus/alert-rules.spec.ts` (and keep `docs/runbooks/alerts.md` synchronized).

---

## 3. SRE Runbook Index (`docs/runbooks/`)

Consult the authoritative runbook before executing manual recovery or deployment commands:
- **Alert Triage Matrix:** `docs/runbooks/alerts.md` (`20` rule SOPs + initial `/health` -> `correlationId` triage).
- **DLQ & Outbox Replay:** `docs/runbooks/dlq-recovery.md` (`email-dlq-queue`, `orphan-cleanup-dlq`, `ai-scoring-dlq-queue`, `outbox-relay-dlq`; use a `5`-minute overlapping lookback window for outbox event replay).
- **Backup & Restore Drills:** `docs/runbooks/backup-and-restore.md` (`scripts/backup-production.ts`, `.backup.lock` contention safety, `7`-day retention, restore drill verification).
- **Valkey / Redis Recovery:** `docs/runbooks/redis-recovery.md` (`--maxmemory-policy noeviction` — **NEVER run `FLUSHALL`**, which destroys active BullMQ job queues).
- **Orphan MinIO Cleanup:** `docs/runbooks/orphan-cleanup.md` (always run `--dry-run` before live sweeps via `dist/cleanup-orphan-minio.mjs`).
- **Zero-Downtime Production Deploy:** `docs/runbooks/production-deployment-plan.md` (pause API writers before `SHARE ROW EXCLUSIVE` table locks; verify rollout with `scripts/smoke-and-load-test.ts` targeting `p95 < 500ms`).

---

## 4. Zero-Downtime Prisma Migration & Mandatory RLS SQL Checklist

*(Complements `haihire-prisma-postgres` whenever a schema change adds tables, indexes, or data backfills under `apps/api/src/prisma/migrations/`.)*

When creating a migration or new tenant-scoped model:
1. **Snake-Case Mapping:** Add `@@map("snake_case_name")` in `apps/api/src/prisma/schema.prisma`, and update schema table-count expectations in `apps/api/test/migrations-table-rename.spec.ts` if adding models.
2. **Non-Superuser Grants:** Grant privileges to `"haihire_rls_user"` (`GRANT SELECT, INSERT, UPDATE, DELETE ON "new_table" TO "haihire_rls_user";`).
3. **Mandatory `ENABLE` + `FORCE ROW LEVEL SECURITY`:** For every new tenant-owned table (`organizationId` column), add idempotent policy SQL matching the `30` existing RLS tables:
   ```sql
   ALTER TABLE "new_table" ENABLE ROW LEVEL SECURITY;
   ALTER TABLE "new_table" FORCE ROW LEVEL SECURITY;
   DROP POLICY IF EXISTS tenant_isolation_policy ON "new_table";
   CREATE POLICY tenant_isolation_policy ON "new_table"
     USING (
       current_setting('app.bypass_rls', true) = 'on'
       OR "organizationId" = NULLIF(current_setting('app.current_tenant_id', true), '')
     )
     WITH CHECK (
       current_setting('app.bypass_rls', true) = 'on'
       OR "organizationId" = NULLIF(current_setting('app.current_tenant_id', true), '')
     );
   ```
4. **RLS-Safe Multi-Tenant Backfills:** Any `DO $$` block reading/updating across multiple tenants during migration MUST execute `PERFORM set_config('app.bypass_rls', 'on', true);` first.
5. **Prisma Delegate & AST Registration:** Register the camelCase delegate in `PROXIED_PRISMA_DELEGATES` (`apps/api/src/prisma/prisma.service.ts`) and ensure `scripts/tenant-scoping.config.ts` covers any new tenant-scoped module.
6. **Lock-Safe Rollout & Uniqueness:** Prefer expand-and-contract steps for column drops/renames, deduplicate conflicting rows before creating partial unique indexes, and drain/stop `api` writers during maintenance windows if `SHARE ROW EXCLUSIVE` locks are required.
