# Backup and Restore Runbook

HaiHire persists authoritative relational state in **PostgreSQL 19.0** and uploaded candidate documents in **Silo (`pgsty/silo`, MinIO-compatible S3 bucket `haihire-resumes`)**. Automated backup orchestration lives in [scripts/backup-production.ts](../../scripts/backup-production.ts) and archives `/data/.` via host-side `docker cp` + `node:zlib` gzip streaming (avoiding in-container `tar` dependencies).

---

## 1. Automated Backup Script (`scripts/backup-production.ts`)

`backup-production.ts` reads `.env.production` first when present and falls back to root `.env` (in non-production mode) / process environment variables:

- `BACKUP_DIR` (default `./backups`)
- `BACKUP_RETENTION_DAYS` (default `7`)
- `POSTGRES_HOST` (`localhost`), `POSTGRES_PORT` (`5432`), `POSTGRES_USER`, `POSTGRES_DB`, `POSTGRES_CONTAINER` (`haihire-postgres` or `haihire-prod-postgres` when `.env.production` / `NODE_ENV=production`)
- `MINIO_CONTAINER` (`haihire-minio` or `haihire-prod-minio`), `PUSHGATEWAY_URL` (`http://127.0.0.1:9091` on host)

Concurrence safety uses a `.backup.lock` file inside `BACKUP_DIR` with automatic `30m` stale lock expiration.

```bash
pnpm db:backup
```

---

## 2. Manual PostgreSQL Backup & Restore Drill

### Dump (`pg_dump`)

```bash
docker exec -t haihire-prod-postgres pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --format=custom --file=/tmp/haihire.dump
docker cp haihire-prod-postgres:/tmp/haihire.dump ./backups/haihire-$(date +%Y%m%d).dump
```

### Restore Drill (`pg_restore` into Isolated Verification DB)

```bash
docker cp ./backups/haihire-latest.dump haihire-prod-postgres:/tmp/restore.dump
docker exec -t haihire-prod-postgres pg_restore -U "$POSTGRES_USER" -d "${POSTGRES_DB}_verify" --clean --if-exists /tmp/restore.dump
```

Never overwrite live production databases without first stopping API write traffic and validating table row counts in a staging/verification database.

---

## 3. Silo / MinIO Object Storage Backup

- `pnpm db:backup` produces `./backups/haihire-minio-<timestamp>.tar.gz` with entries relative to `/data`. Validate a specific archive with `tar -tzf ./backups/haihire-minio-<timestamp>.tar.gz | head` (or loop `for f in ./backups/haihire-minio-*.tar.gz; do tar -tzf "$f" >/dev/null; done`), and restore into a stopped container's `/data` volume with `docker cp -` or `tar -xzf <archive> -C <mount>` before starting `minio`.
- Synchronize the `haihire-resumes` bucket (`tenants/<orgId>/...` prefix structure) using `mc mirror` against off-site encrypted S3-compatible storage or snapshot the `minio_data` Docker volume during maintenance windows.
- After restoring Silo + PostgreSQL together, execute a dry-run of [Orphan MinIO Cleanup](orphan-cleanup.md) to confirm DB references and S3 keys match cleanly.
