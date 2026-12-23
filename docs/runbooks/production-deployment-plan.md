# Production Deployment Plan

> Step-by-step release, Docker Compose topology, verification, and rollback procedures for HaiHire production.
>
> **3-Tier Deployment Model:** **Dev** runs `pnpm dev` behind Dev Caddy ([docker-compose.yml](../../docker-compose.yml) on `:8080`); **Local Staging** builds production Docker images locally ([docker-compose.staging.yml](../../docker-compose.staging.yml) + [deploy/deploy-staging.sh](../../deploy/deploy-staging.sh) on `:8081`); **Production** pulls immutable GHCR images ([cd-release.yml](../../.github/workflows/cd-release.yml)) onto the VPS behind Host Nginx ([deploy/nginx/host-edge.conf](../../deploy/nginx/host-edge.conf)) -> Caddy (`127.0.0.1:8080`).

---

## 1. Production Stack Topology (`docker-compose.prod.yml`)

| Service       | Container Name             | Image / Baseline                                                           | Port / Network                             | Healthcheck                                    |
| :------------ | :------------------------- | :------------------------------------------------------------------------- | :----------------------------------------- | :--------------------------------------------- |
| `postgres`    | `haihire-prod-postgres`    | `postgres:19.0-alpine`                                                     | `haihire-prod-network` (internal `5432`)   | `pg_isready`                                   |
| `redis`       | `haihire-prod-redis`       | `valkey/valkey:9.2.1-alpine` (`noeviction`, AOF `everysec`, `384mb` limit) | `haihire-prod-network` (internal `6379`)   | `valkey-cli ping`                              |
| `minio`       | `haihire-prod-minio`       | `pgsty/silo:RELEASE.2026-11-12T00-00-00Z`                                  | `haihire-prod-network` (internal `9000`)   | `curl -sf /minio/health/live`                  |
| `migrate`     | `haihire-prod-migrate`     | `ghcr.io/<owner>/haihire-api:<IMAGE_TAG>`                                  | `haihire-prod-network` (one-shot init)     | Exits `0` (`service_completed_successfully`)   |
| `api`         | `haihire-prod-api`         | `ghcr.io/<owner>/haihire-api:<IMAGE_TAG>`                                  | `haihire-prod-network` (internal `3001`)   | HTTP `GET /health` (starts after `migrate`)    |
| `web`         | `haihire-prod-web`         | `ghcr.io/<owner>/haihire-web:<IMAGE_TAG>`                                  | `haihire-prod-network` (internal `3000`)   | HTTP `GET /` (starts after healthy `api`)      |
| `gateway`     | `haihire-prod-gateway`     | `caddy:2.11.9-alpine` (`deploy/caddy/Caddyfile`, `128MB` limit)            | `127.0.0.1:${GATEWAY_PORT:-8080}:80`       | HTTP `GET /gateway-health` (Host Nginx target) |
| `pushgateway` | `haihire-prod-pushgateway` | `prom/pushgateway:v1.11.5`                                                 | `127.0.0.1:${PUSHGATEWAY_PORT:-9091}:9091` | HTTP `/-/healthy`                              |

Persistent named volumes in [docker-compose.prod.yml](../../docker-compose.prod.yml): `haihire_prod_postgres_data`, `haihire_prod_redis_data`, `haihire_prod_minio_data`.

---

## 2. Pre-Deployment Checklist

1. **CI Release Readiness:** Confirm GitHub Actions CI ([ci-main.yml](../../.github/workflows/ci-main.yml)) and CD ([cd-release.yml](../../.github/workflows/cd-release.yml)) completed cleanly with images published to GHCR and zero blocking Trivy findings.
2. **Release Tag Alignment:** Confirm target `IMAGE_TAG` (e.g., `v1.0.0`) matches the immutable Git tag and version in [CHANGELOG.md](../../CHANGELOG.md).
3. **Environment Configuration:** Verify `.env.production` follows [`.env.production.example`](../../.env.production.example), has `chmod 600` permissions, sets `SEED_DEMO_ON_BOOT=false`, `NEXT_PUBLIC_ENABLE_DEMO_LOGIN=false`, strong `JWT_SECRET`, `ENCRYPTION_SECRET`, `METRICS_TOKEN` (>= 32 chars), a non-`SIMULATED` `SYSTEM_EMAIL_PROVIDER`, `PUSHGATEWAY_URL=http://127.0.0.1:9091` (adjusted for `PUSHGATEWAY_PORT`) when alerting on backup health, and optional off-site backup (`BACKUP_S3_*`, `BACKUP_ENCRYPTION_KEY`) and error-tracking (`SENTRY_DSN`, `SENTRY_WEB_DSN`) settings.
4. **Render Validation:**

```bash
pnpm docker:prod:config > /dev/null
```

5. **Mandatory Pre-Deploy Backup:** Take a consistent backup of PostgreSQL and MinIO prior to applying schema changes or swapping images (see [Backup and Restore Runbook](backup-and-restore.md)):

```bash
pnpm db:backup
```

---

## 3. Deployment Execution

### Step 1: Pull Target Release Images

Update `IMAGE_TAG` in `.env.production`, then pull signed images from GHCR:

```bash
docker compose --env-file .env.production -f docker-compose.prod.yml pull api web gateway
```

> **PostgreSQL 17 -> 19 Major Cluster Cutover:** Existing `haihire_prod_postgres_data` volumes initialized on PostgreSQL 17 cannot be mounted directly into `postgres:19.0-alpine` (whose default `PGDATA` is `/var/lib/postgresql/19/docker` under `/var/lib/postgresql`). Fresh deployments initialize cleanly; when upgrading an existing PG 17 instance, take a full `pg_dump` (`pnpm db:backup`) before changing the image, stop the stack (`docker compose --env-file .env.production -f docker-compose.prod.yml down`), recreate `haihire_prod_postgres_data` (or run `pg_upgrade`), start `postgres` cleanly on `19.0-alpine`, restore the dump, and then run `migrate` and `api`.

### Step 2: Database Schema & Automatic Migrations (`migrate`)

`docker-compose.prod.yml` runs a one-shot `migrate` init service (`pnpm exec prisma migrate deploy`) automatically after `postgres` is healthy and before `api` starts (`depends_on: migrate: condition: service_completed_successfully`).

To inspect migration status manually or verify pending migrations before rolling out:

```bash
docker compose --env-file .env.production -f docker-compose.prod.yml run --rm migrate pnpm exec prisma migrate status
```

To re-run migrations manually if needed:

> **Drain Writers Before Table-Locking Migrations:** Stop the running `api` container (`docker compose --env-file .env.production -f docker-compose.prod.yml stop api`) before running `prisma migrate deploy` manually on live instances so migrations that acquire `SHARE ROW EXCLUSIVE` table locks (for example `20261129000000_wave2_unique_indexes_and_default_stages`) do not block in-flight requests, then bring `api` back up via Step 3 (`pnpm docker:prod:up`).

```bash
docker compose --env-file .env.production -f docker-compose.prod.yml run --rm migrate pnpm exec prisma migrate deploy
```

> **Note on Milestone 2 Database Redesign (`20261115000000_r2_database_redesign`):**
> This release includes a foundational schema migration decoupling `User` from single-tenant state (moving tenant memberships and roles exclusively to `OrganizationMember`), enforcing NOT NULL `organizationId` on child models (`Application`, `Interview`, `TrackingClick`), introducing partial unique indexes for soft-deleted models (`Candidate`, `TrackingLink`), and migrating string JSON to native `JsonB`. Always ensure the Step 2 pre-deploy PostgreSQL backup is taken before executing `prisma migrate deploy`.

### Step 3: Start / Recreate Stack

```bash
pnpm docker:prod:up
```

Verify all containers stabilize cleanly and report `healthy`:

```bash
docker compose --env-file .env.production -f docker-compose.prod.yml ps
```

---

## 4. Post-Deploy Verification (`scripts/smoke-and-load-test.ts`)

Run [scripts/smoke-and-load-test.ts](../../scripts/smoke-and-load-test.ts) against the target environment:

- **Staging / ephemeral mode** (when `REQUIRE_EMAIL_VERIFICATION=false` and Turnstile keys are unset): creates a synthetic `smoke_<timestamp>@prod.test` account (`acceptLegalTerms: true`) + organization, runs the flow, and deletes the temporary org in `finally`.
- **Production / pre-verified mode** (when `REQUIRE_EMAIL_VERIFICATION=true` and/or Cloudflare Turnstile are enabled): set `SMOKE_TEST_EMAIL` and `SMOKE_TEST_PASSWORD` for a pre-verified smoke account belonging to a dedicated workspace. The script logs in directly without bypassing auth/Turnstile, executes authenticated apply (`POST /applications/apply`), preserves the workspace, and deletes only the synthetic smoke job.

- Verifies `GET /health` returns HTTP `200` with `status: "ok"`.
- Verifies `/metrics` exposes `http_requests_total` when accessible.
- Verifies registration, organization creation, login, job creation, and subsequent flow endpoints.
- Executes a `500`-request / `50`-concurrency benchmark asserting `p95 < 500ms` and `0` failed requests.

Also confirm:

- Caddy gateway health returns `200 ok` (`http://127.0.0.1:${GATEWAY_PORT:-8080}/gateway-health`).
- Web SSR root loads cleanly through Caddy (`http://127.0.0.1:${GATEWAY_PORT:-8080}/`) and Host Nginx TLS domain (`FRONTEND_URL`).
- `GET /api/health` through Caddy returns `200`.
- Active Prometheus alert dashboard shows zero firing critical alerts ([Alerts Runbook](alerts.md)).
- Host backup timer (`deploy/systemd/haihire-backup.timer`) is enabled (`systemctl list-timers haihire-backup.timer`) and an initial `pnpm db:backup` run succeeded (confirming off-site upload and Pushgateway `haihire_backup_offsite_success` metric when configured; see [Backup and Restore Runbook](backup-and-restore.md)).

---

## 5. Rollback Procedure

### Application-Only Rollback (No Incompatible Schema Change)

1. Revert `IMAGE_TAG` in `.env.production` to the previous known-good release tag.
2. Recreate `api` and `web`:

```bash
pnpm docker:prod:up
```

### Full Rollback (After Destructive / Non-Backward-Compatible Migration)

1. Stop `api` and `web` (`docker compose --env-file .env.production -f docker-compose.prod.yml stop api web`).
2. Restore PostgreSQL and Silo / MinIO from the pre-deploy backup taken in Section 2 following [Backup and Restore Runbook](backup-and-restore.md) (including reverting Compose `postgres`/`minio` service definitions and pre-cutover volumes if rolling back an engine upgrade).
3. Set `IMAGE_TAG` back to the prior release tag and start the stack (`pnpm docker:prod:up`).

---

## 6. Related Documentation

- [CI/CD Runbook](ci-cd.md)
- [Environment Management Runbook](env-management.md)
- [Versioning Runbook](versioning.md)
- [Backup and Restore Runbook](backup-and-restore.md)
- [Redis Recovery Runbook](redis-recovery.md)
