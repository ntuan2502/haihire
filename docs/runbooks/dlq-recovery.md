# BullMQ Dead-Letter Queue (DLQ) Recovery Runbook

HaiHire isolates permanent worker failures into dedicated BullMQ Dead-Letter Queues so transactional email bugs or transient MinIO outages never cause silent data loss.

---

## 1. DLQ Inventory

| Primary Queue               | Dead-Letter Queue (`DLQ`) | Producer / Consumer                                                                                                              |
| :-------------------------- | :------------------------ | :------------------------------------------------------------------------------------------------------------------------------- |
| `email-queue`               | `email-dlq-queue`         | [apps/api/src/email/email.processor.ts](../../apps/api/src/email/email.processor.ts)                                             |
| `orphan-cleanup-queue`      | `orphan-cleanup-dlq`      | [apps/api/src/applications/orphan-cleanup.processor.ts](../../apps/api/src/applications/orphan-cleanup.processor.ts)             |
| `ai-scoring-queue`          | `ai-scoring-dlq-queue`    | [apps/api/src/ai/ai-scoring.processor.ts](../../apps/api/src/ai/ai-scoring.processor.ts)                                         |
| `audit-log-retention-queue` | `audit-log-retention-dlq` | [apps/api/src/organizations/audit-log-retention.processor.ts](../../apps/api/src/organizations/audit-log-retention.processor.ts) |
| `outbox-relay-queue`        | `outbox-relay-dlq`        | [apps/api/src/events/outbox-relay.processor.ts](../../apps/api/src/events/outbox-relay.processor.ts)                             |

---

## 2. Triggered Alerts

- `HaiHireBullMqDlqGrowing`: `bullmq_queue_depth{queue="orphan-cleanup-dlq",state="waiting"} > 10` for `5m` (`warning`)
- `HaiHireBullMqDlqCritical`: `bullmq_queue_depth{queue="orphan-cleanup-dlq",state="waiting"} > 100` for `2m` (`critical`)
- `BullMQDLQNotEmpty` / `BullMQDLQGrowing`: generic DLQ depth > `0` or growing over `15m`

---

## 3. Triage & Inspection

1. **Check Backing Services First:**
   - For `orphan-cleanup-dlq`: inspect `haihire-minio` connectivity, credentials (`MINIO_ACCESS_KEY`/`MINIO_SECRET_KEY`), and disk saturation.
   - For `email-dlq-queue`: inspect SMTP/Resend/SendGrid provider status, API key validity (`ENCRYPTION_SECRET` decryption), and recent `EmailLog` records (`status = FAILED`).
   - For `outbox-relay-dlq`: inspect webhook endpoints / SSE Redis pub-sub health (`haihire-redis`) and PostgreSQL `outbox_event` rows where `status = 'FAILED'`.
2. **Inspect Queued Payloads in Valkey (`haihire-redis`):**

```bash
docker exec -it haihire-prod-redis valkey-cli LLEN bull:orphan-cleanup-dlq:wait
docker exec -it haihire-prod-redis valkey-cli LLEN bull:email-dlq-queue:wait
docker exec -it haihire-prod-redis valkey-cli LLEN bull:outbox-relay-dlq:wait
```

---

## 4. Safe Replay Procedure

1. Resolve the underlying root cause (network route, MinIO outage, invalid API key) and confirm `GET /health` reports all services healthy.
2. Execute a controlled Node/BullMQ replay script inside the maintenance shell to inspect failed job data (`originalJobId`, `data`, `failedReason`), re-enqueue valid payloads back to `email-queue` or `orphan-cleanup-queue`, and remove replayed DLQ entries only after downstream completion succeeds.
3. For stale orphan files in `orphan-cleanup-dlq`, optionally run [Orphan MinIO Cleanup](orphan-cleanup.md) in dry-run mode afterward to confirm storage hygiene.

### Outbox Event Recovery (`outbox-relay-dlq`)

Because the relay processor only polls PostgreSQL `outbox_event` rows with `status = 'PENDING'`, enqueueing another `outbox-relay-queue` sweep alone will not reprocess an event that has already been marked `FAILED`. Follow these targeted steps:

1. **Inspect the DLQ job & matching PostgreSQL row:** Read the DLQ payload (`outboxEventId`, `organizationId`, `eventType`, `error`) and verify the exact `outbox_event` record before mutating state:

```sql
SELECT id, "organizationId", "eventType", "aggregateType", "aggregateId", status, attempts, "lastError", "nextAttemptAt", "createdAt"
FROM "outbox_event"
WHERE id = '<event-uuid>'
  AND "organizationId" = '<org-uuid>';
```

2. **Reset only the verified event to `PENDING`:** Confirm the downstream webhook/subscriber failure is resolved, then reset ONLY that `id` + `"organizationId"` + `'FAILED'` row so the next relay sweep can pick it up safely:

```sql
UPDATE "outbox_event"
SET status = 'PENDING',
    attempts = 0,
    "nextAttemptAt" = NOW(),
    "lastError" = NULL
WHERE id = '<event-uuid>'
  AND "organizationId" = '<org-uuid>'
  AND status = 'FAILED';
```

3. **Confirm delivery before removing the DLQ entry:** Wait for or trigger the relay sweep, verify `"outbox_event"` reaches `status = 'PROCESSED'` (`"processedAt" IS NOT NULL`), and remove the corresponding job from `outbox-relay-dlq` **only after** delivery is confirmed.

#### Consumer Catch-Up / Replay for `PROCESSED` Events (Best-Effort Pub/Sub)

`haihire:outbox` uses best-effort Redis/Valkey Pub/Sub fan-out: if Redis is healthy while a downstream subscriber is offline, `PUBLISH` succeeds with `0` receivers and the relay transitions the row to `PROCESSED`. Because concurrent relay sweeps (`FOR UPDATE SKIP LOCKED` with a 60-second lease) can commit `processedAt` slightly out of timestamp order, catch-up consumers must query an **overlapping lookback window** (subtracting at least 5 minutes from the last watermark / disconnect timestamp) and **deduplicate idempotently by `id`** before advancing their checkpoint:

```sql
SELECT id, "organizationId", "eventType", "aggregateType", "aggregateId", payload, "processedAt", "createdAt"
FROM "outbox_event"
WHERE "organizationId" = '<org-uuid>'
  AND status = 'PROCESSED'
  AND "processedAt" >= ('<disconnect-timestamp>'::timestamptz - INTERVAL '5 minutes')
ORDER BY "processedAt" ASC, id ASC;
```

To force re-broadcast over `haihire:outbox` after a subscriber reconnects, scope a targeted `UPDATE` back to `status = 'PENDING'` for only the verified window (`"organizationId" = '<org-uuid>' AND status = 'PROCESSED' AND "processedAt" >= ('<disconnect-timestamp>'::timestamptz - INTERVAL '5 minutes')`) and ensure consumers deduplicate by `id`.
