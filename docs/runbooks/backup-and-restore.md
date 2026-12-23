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

---

## 4. Off-site S3-Compatible Backup & Client-Side Encryption

When `BACKUP_S3_BUCKET` is set, [scripts/backup-production.ts](../../scripts/backup-production.ts) uploads the PostgreSQL custom archive (`.dump`), the Silo/MinIO archive (`.tar.gz`), and a zero-PII SHA-256 `manifest.json` (skipping the redundant plain `.sql` file) to `<BACKUP_S3_PREFIX>/<timestamp>/` via [scripts/lib/backup-offsite.ts](../../scripts/lib/backup-offsite.ts):

- Works with Cloudflare R2, AWS S3, Backblaze B2, and MinIO (`BACKUP_S3_ENDPOINT`, `BACKUP_S3_REGION`, `BACKUP_S3_ACCESS_KEY_ID`, `BACKUP_S3_SECRET_ACCESS_KEY`, `BACKUP_S3_PREFIX`, `BACKUP_S3_FORCE_PATH_STYLE`).
- **Environment isolation:** Always assign non-overlapping `BACKUP_S3_PREFIX` values per environment (e.g., `haihire-backups-prod` vs `haihire-backups-staging`) so retention pruning is strictly scoped to `<prefix>/<timestamp>/<artifact>` and never touches sibling or nested prefixes. Because shell-exported `POSTGRES_*`, `MINIO_*`, and `BACKUP_*` variables take precedence over `BACKUP_ENV_FILE`, clear conflicting variables when targeting staging:

```bash
env -i PATH="$PATH" HOME="$HOME" BACKUP_ENV_FILE=.env.staging pnpm db:backup
```

- **TLS & multipart safety:** `BACKUP_S3_ENDPOINT` requires `https://` by default (plain `http://` is rejected unless `BACKUP_S3_ALLOW_INSECURE_HTTP=true` **and** `BACKUP_ENCRYPTION_KEY` are both set for local/private testing). Archives larger than `64 MiB` automatically switch to streaming multipart upload (`16 MiB` parts) with best-effort abort on failure.
- **Retention independence:** Uses `BACKUP_S3_RETENTION_DAYS` (default `30`) independently from local `BACKUP_RETENTION_DAYS` (`7`). Local retention pruning always executes right after local verification, even if the off-site upload or remote prune fails.
- **Fail-closed alerting prerequisite:** Off-site upload or prune errors cause the script to exit `1` and push `haihire_backup_success 0` + `haihire_backup_offsite_success 0` to Pushgateway (triggering `HaiHireBackupOffsiteFailed`). Enable `PUSHGATEWAY_URL=http://127.0.0.1:9091` (adjusting port for `PUSHGATEWAY_PORT`) in `.env.production` so host backup runs report metrics, then verify with:

```bash
curl -fsS "http://127.0.0.1:${PUSHGATEWAY_PORT:-9091}/metrics" | grep haihire_backup_offsite_success
```

### Optional Client-Side AES-256-GCM Encryption

Set `BACKUP_ENCRYPTION_KEY` (generate with `openssl rand -hex 32` or a 32-byte base64 key) to stream-encrypt off-site `.dump.enc` and `.tar.gz.enc` artifacts before upload via [scripts/lib/backup-crypto.ts](../../scripts/lib/backup-crypto.ts). Keep a copy of `BACKUP_ENCRYPTION_KEY` in a separate password manager/KMS — encrypted archives cannot be restored without it.

```bash
# Decrypt an off-site archive prior to pg_restore / tar extraction
pnpm db:backup:decrypt -- --input=./backups/haihire-db-haihire_production-latest.dump.enc --output=./backups/restore.dump
```

---

## 5. Automated Daily Scheduling (VPS Host, UTC)

All automated schedules are pinned to **UTC**: backup at `02:30 UTC`, `permanent-purge` at `03:30 UTC`, and `orphan-cleanup` at `04:00 UTC`. Install the provided `systemd` templates ([haihire-backup.service](../../deploy/systemd/haihire-backup.service) and [haihire-backup.timer](../../deploy/systemd/haihire-backup.timer)):

```bash
sudo cp deploy/systemd/haihire-backup.service deploy/systemd/haihire-backup.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now haihire-backup.timer
systemctl list-timers haihire-backup.timer
journalctl -u haihire-backup.service -n 50 --no-pager
```

Fallback `crontab` entry (if `systemd` timers are unavailable):

```cron
CRON_TZ=UTC
30 2 * * * cd /opt/haihire && /usr/bin/env pnpm db:backup >> /var/log/haihire-backup.log 2>&1
```

> Note: `cleanup-orphan-minio` does **not** require a host cron or extra container; [OrphanCleanupProcessor](../../apps/api/src/applications/orphan-cleanup.processor.ts) registers `daily-minio-orphan-sweep` (`0 4 * * *`, `UTC`) inside `haihire-prod-api`.
