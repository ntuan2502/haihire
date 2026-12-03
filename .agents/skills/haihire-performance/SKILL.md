---
name: haihire-performance
description: Guides HaiHire frontend bundle code splitting, TanStack Query caching, debounce timings, Kanban/pagination bounds, backend N+1 batching, PostgreSQL indexing, connection pool limits, and L1/L2 Valkey caching. Use when optimizing slow queries, UI rendering, bundles, or Redis scans across apps/web and apps/api.
---

# HaiHire Performance Engineering & Caching Skill

Authoritative configurations verified in `apps/web/next.config.ts`, `apps/web/src/components/providers/query-provider.tsx`, `apps/api/src/prisma/prisma.service.ts`, and `apps/api/src/prisma/schema.prisma`.

---

## 1. Frontend Bundle Splitting & Heavy Client Modules

- **Dynamic `import()` for Heavy Libraries:** Keep initial route bundles lean by lazy-loading heavy browser modules only when triggered:
  - PDF canvas viewer (`pdfjs-dist`): `apps/web/src/components/shared/pdf-canvas-viewer.tsx`.
  - Candidate CSV/XLSX parser & writer (`read-excel-file/browser`, `write-excel-file/browser`): `apps/web/src/lib/candidate-import-file.ts`.
  - Locale dictionary chunks (`en`/`vi`): `apps/web/src/app/layout.tsx` and `apps/web/src/i18n/optional.ts` (avoid shipping unused full locale objects into SSR client islands).
- **Standalone Build Output:** `apps/web/next.config.ts` preserves `output: "standalone"` paired with `sync-pdf-worker.mjs` static worker copy. Keep heavyweight utility imports out of shared barrel files when only a single lazy view needs them.

---

## 2. TanStack Query, Debounce Timings, Kanban & Pagination

- **Default Query Cache (`apps/web/src/components/providers/query-provider.tsx`):** Defaults to `staleTime: 2 * 60 * 1000` (`2` min), `refetchOnWindowFocus: false`, and `retry: 1`. Always scope keys by `orgId` (`apps/web/src/hooks/query-keys.ts`) and preserve cross-pagination smoothness via `keepPreviousDataForSameOrg`.
- **Standard Debounce & Sync Timings:**
  - `SearchInput` / `useTableParams`: `250ms` typing debounce, `0ms` immediate reset when clearing input, and shallow `history.replaceState` for URL filters without router thrash.
  - Candidate email duplicate check: `400ms` debounce.
  - Real-time SSE (`apps/web/src/lib/realtime-sync.ts`): `100ms` event invalidation batch window (`createRealtimeInvalidator`) and `300ms` reconnect catch-up debounce.
- **Kanban Optimistic Ergonomics:** Group column cards inside `useMemo`, use native HTML5 drag-and-drop without heavy wrapper runtimes, and apply immediate `queryClient.setQueriesData` optimistic moves on stage drop with snapshot rollback on mutation error.
- **Bounded Lists & Pickers:** Respect shared limits (`DEFAULT_PAGE_SIZE = 20`, max `100`, `JOB_PICKER_PAGE_LIMIT = 100`). Never introduce unbounded `limit=9999` fetches in modals or dropdowns.

---

## 3. Backend N+1 Elimination & Bounded Batches

- **Batch Queries Over Loops:** Never run Prisma queries (`findFirst`/`findUnique`/`count`) inside `for`/`map` loops or `Promise.all(rows.map(...))` over result rows (`Promise.all` per row still executes N queries and can saturate the `20`-connection pool). Replace with batched `findMany({ where: { id: { in: ids } } })` + `Map` lookup, Prisma `include`/joins, or `groupBy` aggregations (reserve `Promise.all` only for a small fixed set of independent top-level queries).
- **No External I/O Inside DB Transactions:** Never hold `PrismaService.transaction()` / `runInTransaction()` connections open while streaming Silo/MinIO files, sending SMTP/Resend emails, calling outbound webhooks, or waiting on LLM HTTP responses.
- **Bounded Processing Caps:**
  - Transactional Outbox relay: claims max `50` `OutboxEvent` rows per tick (`FOR UPDATE SKIP LOCKED`).
  - Candidate bulk import: client chunks capped at `150` rows / `64KB` UTF-8 per request.
  - Batch AI scoring: capped at `MAX_BATCH_AI_SCORE_LIMIT = 20` per request.
  - Organization audit CSV export: capped at `1000` rows per export.

---

## 4. PostgreSQL Indexing, Search & Connection Pool Limits

- **Composite Tenant-Leading Indexes (`apps/api/src/prisma/schema.prisma`):** Lead hot-path list indexes with `[organizationId, deletedAt, ...]` (e.g., `Job`, `Candidate`, `Application`, `Notification`). Drop redundant left-prefix `@@index([organizationId])` when already covered by unique/composite keys starting with `organizationId`.
- **Substring & Accent-Insensitive Search:** Use `candidate_email_trgm_idx` (`pg_trgm` GIN index on `candidate.email`) for fast substring matching and `findMatchingCandidateIds` (`apps/api/src/common/person-search.util.ts`) for indexed/PostgreSQL `unaccent` + Vietnamese `TRANSLATE(..., 'đĐ', 'dd')` queries.
- **Pool & Statement Budgets (`apps/api/src/prisma/prisma.service.ts`):** `pg.Pool` is bounded at `max: 20` connections, `statement_timeout: 30000` (`30s`), and `idle_in_transaction_session_timeout: 60000` (`60s`). Never instantiate extra `PrismaClient`/`pg.Pool` instances per module or request.

---

## 5. L1/L2 Caching & Non-Blocking Redis Iteration

- **2-Tier Permission Cache (`PermissionResolverService`):** Resolves per-org role overrides through L1 in-memory LRU (`60s` TTL) backed by L2 Valkey/Redis (`300s` TTL) and broadcasts invalidation via Redis Pub/Sub (`haihire:permissions:invalidate`) across API replicas.
- **`SCAN` Only — Never `KEYS *`:** Any Redis prefix cleanup or inspection MUST iterate incrementally via `SCAN` (`COUNT 100`) — never execute blocking `KEYS` or `FLUSHALL` on the shared Valkey instance handling BullMQ and throttler locks.
