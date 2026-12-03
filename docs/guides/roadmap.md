# HaiHire Platform Roadmap

Post-restructure roadmap tracking operational excellence, release automation, and product scalability milestones built on the verified `v0.1.0` baseline.

---

## 1. Completed Baseline (`v0.1.0` + Hardening)

- Multi-tenant NestJS 12 ESM backend and Next.js 16 App Router UI (`src/proxy.ts`, Shadcn `new-york`, Tailwind CSS v4 `oklch`).
- Prisma `7.10.1` Stable GA + `@prisma/adapter-pg` with `AsyncLocalStorage` transactions.
- Closed cross-tenant IDOR vectors (`interviews`, `sourcing`), hardened per-method AST/regex tenant gate auditing (`267` queries), fixed document storage compensation, and tightened demo seed ordering.
- Aligned `.agents/skills/` (modular HaiHire skills — see [Project Metrics](../PROJECT_METRICS.md)) and rebuilt documentation from verified source code.

---

## 2. Near-Term Engineering Focus

| Area                              | Planned Deliverable                                                                                                                    | Operational Goal                                                                                                    |
| :-------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------ |
| **Database Schema Lifecycle**     | Adopt clean sequential SQL/Prisma migration workflow replacing ad-hoc schema push for production promotions                            | Zero-downtime schema rollouts in staging/prod                                                                       |
| **Orphan Cleanup Scheduling**     | Provision dedicated containerized cron/worker runner invoking [scripts/cleanup-orphan-minio.ts](../../scripts/cleanup-orphan-minio.ts) | Automated daily MinIO grace-period sweeps + Pushgateway heartbeat (`HaiHireOrphanCleanupCronMissing`)               |
| **30-Day Trash Auto-Purge**       | Introduce scheduled BullMQ purge processor after 30-day soft-delete expiration across PostgreSQL tables and associated MinIO objects   | Permanently prune expired soft-deleted tenant data beyond support-recovery window without breaking parent integrity |
| **UI Visual Rhythm & FHD Polish** | Unify spacing, table alignment, and laptop 125% scaling height ergonomics across `apps/web` dashboard routes                           | Consistent visual hierarchy from `375px` mobile to `1920x1080` desktop                                              |
| **Container Release Automation**  | Tagged `vX.Y.Z` builds via `.github/workflows/cd-release.yml` with Trivy SARIF archiving and live smoke drills                         | Repeatable zero-regression production releases                                                                      |

---

## 3. Backlog Candidates (Scoped Behind Product Priority)

- **30-Day Permanent Data & MinIO Purge (`[L-05]`):** Self-service Trash recovery in [apps/api/src/trash/trash.service.ts](../../apps/api/src/trash/trash.service.ts) intentionally preserves soft-deleted records and MinIO resumes/attachments past the 30-day recovery window (`403 RECOVERY_WINDOW_EXPIRED`) so tenant support can inspect or recover historical data until the dedicated batch-purge worker is rolled out. Planned implementation in a future milestone covers cascading deletion order (`interview` -> `application` -> `tracking_link` -> `candidate` -> `job` -> `organization`), tenant MinIO object dereferencing via [apps/api/src/common/orphan-cleanup.ts](../../apps/api/src/common/orphan-cleanup.ts), and `OrganizationAuditLog` archival boundaries.
- **Candidate Portal Self-Service & Status Links:** Tokenized read-only application timeline status lookup.
- **Calendar & Video Conferencing Sync:** Optional OAuth webhook adapters generating interview meeting links cleanly on `Interview` creation.
- **CSV / Structured Analytics Exports:** Streaming tenant-scoped export jobs routed through BullMQ with signed expiring download tokens.
