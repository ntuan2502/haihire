# HaiHire Platform Roadmap

Post-restructure roadmap tracking operational excellence, legal compliance, product completeness, commercial readiness, and scalability milestones built on the verified `v0.1.0` baseline.

---

## 1. Completed Baseline (`v0.1.0` + Hardening)

- Multi-tenant NestJS 12 ESM backend and Next.js 16 App Router UI (`src/proxy.ts`, Shadcn `new-york`, Tailwind CSS v4 `oklch`).
- Prisma `7` Stable GA + `@prisma/adapter-pg` with `AsyncLocalStorage` transactions and PostgreSQL `FORCE ROW LEVEL SECURITY`.
- Closed cross-tenant IDOR vectors (`interviews`, `sourcing`), hardened per-method AST tenant gate auditing, fixed document storage compensation, and tightened demo seed ordering.
- Aligned `.agents/skills/` (modular HaiHire skills — see [Project Metrics](../PROJECT_METRICS.md)) and automated SSOT documentation sync (`pnpm lint:doc-sync`, `pnpm lint:doc-links`).

---

## 2. Near-Term Engineering Focus

| Area                              | Planned Deliverable                                                                                                                                                                                | Operational Goal                                                                                      |
| :-------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------- |
| **Database Schema Lifecycle**     | Maintain sequential SQL/Prisma migration workflow with mandatory `FORCE ROW LEVEL SECURITY` grants/policies                                                                                        | Zero-downtime schema rollouts in staging/prod                                                         |
| **Orphan Cleanup Scheduling**     | BullMQ `daily-minio-orphan-sweep` (`0 4 * * *`) registered inside `OrphanCleanupProcessor` + CLI runner ([scripts/cleanup-orphan-minio.ts](../../scripts/cleanup-orphan-minio.ts)) _(Implemented)_ | Automated daily MinIO grace-period sweeps + Pushgateway heartbeat (`HaiHireOrphanCleanupCronMissing`) |
| **30-Day Trash & Legal Purge**    | Scheduled BullMQ permanent purge worker & OWNER/ADMIN manual Trash erasure _(Implemented)_                                                                                                         | Satisfy both operational storage hygiene and mandatory post-rejection data deletion rules             |
| **UI Visual Rhythm & FHD Polish** | Unify spacing, table alignment, and laptop 125% scaling height ergonomics across `apps/web` dashboard routes                                                                                       | Consistent visual hierarchy from `375px` mobile to `1920x1080` desktop                                |
| **Container Release Automation**  | Tagged `vX.Y.Z` builds via `.github/workflows/cd-release.yml` with Trivy SARIF archiving and live smoke drills                                                                                     | Repeatable zero-regression production releases                                                        |

---

## 3. Strategic Product, Compliance & Operational Roadmap

### 3.1 Legal Compliance & Data Governance (Verified as of December 2026)

- **Vietnam Personal Data Protection Law No. `91/2025/QH15` & Decree `356/2025/ND-CP`** _(in effect since `2026-01-01`, formally replacing Decree `13/2023/ND-CP`)_:
  - **Phase 1 — Consent, Terms Tracking & Public AI Transparency _(Implemented)_:**
    - Published bilingual `/privacy` and `/terms` portals linked across footer, registration, and public careers apply flows.
    - Required explicit opt-in privacy consent (default unchecked) plus separate optional **Talent Pool retention opt-in** on public apply forms (`/careers/:orgSlug/:jobSlug`), persisting `privacyConsentAcceptedAt`, `privacyConsentVersion`, and `talentPoolConsent` on `Application` alongside registration `termsAcceptedAt`/`termsVersion`/`privacyVersion` audit fields on `User`.
    - Exposed an internal-rubric-safe `aiAssistedScreening` boolean on public job details derived from the `APPLICATION_SCORING` feature gate (covering automatic, manual, and batch AI screening) to display an **EU AI Act Article 26(11)** Annex III recruitment decision-assistance notice without exposing `scoringConfig`.
  - **Phase 2 — Mandatory Deletion When Not Hired & Expired Trash Purge (`[L-05]` — Implemented):**
    - Implemented `Organization.rejectedApplicationRetentionDays` (`7..365`, default `30`, OWNER/ADMIN only, cannot be disabled) and the daily BullMQ permanent purge worker (`permanent-purge-queue` / `permanent-purge-dlq`, `30 3 * * *`) in [apps/api/src/trash/trash-purge.service.ts](../../apps/api/src/trash/trash-purge.service.ts) and [apps/api/src/trash/permanent-purge.processor.ts](../../apps/api/src/trash/permanent-purge.processor.ts) with fail-closed S3/MinIO object dereferencing via `ORPHAN_CLEANUP_QUEUE`:
    - **Rejected-applicant purge (Law `91/2025/QH15` Article 25(1)):** Scopes each purge unit per `REJECTED` `application` lacking explicit Talent Pool opt-in agreement (`COALESCE(rejectedAt, updatedAt) < cutoff`) — deleting linked `interview` and `activity_log` records, redacting `email_log` PII to `"[REDACTED]"`, deleting the `application`, pruning the parent `candidate` ONLY when zero applications remain, and retaining shared resume files and `CandidateDocument` / MinIO objects while any remaining reference exists — never deleting parent `job`, `tracking_link`, or `organization` records.
    - **Expired 30-day Trash purge & manual erasure:** Applies full cascading permanent deletion (`interview` -> `application` -> `tracking_link` -> `candidate` -> `job` -> `organization`, writing a zero-PII `PlatformAuditLog` and deleting tenant S3 prefixes for expired organizations) plus an OWNER/ADMIN-scoped `DELETE /trash/:entityType/:id` action in `/settings/trash` with irreversible confirmation modal.
  - **Phase 3 — Self-Service Data Subject Rights (DSAR) in `/account` _(Implemented)_:**
    - Implemented rate-limited `GET /auth/me/export` personal data portability (`Cache-Control: no-store` JSON export covering profile, workspace memberships, sessions, security logs, and notification preferences while excluding password hashes, `avatarObjectKey`, and `UserActionToken`).
    - Implemented password-verified `DELETE /auth/me` account deletion guarded against active `Organization` ownership (`409 ACCOUNT_DELETE_ACTIVE_ORG_OWNER`), requiring explicit confirmation for soft-deleted owned organizations (`409 ACCOUNT_DELETE_TRASH_ORG_CONFIRM_REQUIRED`), anonymizing `InviteLinkUsage.userEmailSnapshot` to `"[deleted-user]"`, preserving other workspaces' `OrganizationAuditLog` rows via `SetNull` while clearing `actorNameSnapshot`/`actorEmailSnapshot` (and preserving `ActivityLog` rows, which have no `User` FK), queuing avatar object cleanup via `ORPHAN_CLEANUP_QUEUE`, revoking `UserSession` tokens, and clearing auth cookies.
  - **Sensitive HR Data & Cross-Border AI Safeguards:** Enforce heightened access/encryption controls for sensitive HR categories expanded under Decree `356/2025/ND-CP` (citizen ID/CCCD copies, bank/financial details), surface cross-border transfer disclosures, support optional pre-LLM PII redaction, and prioritize self-hosted/in-region `OPENAI_COMPATIBLE` gateways when sending CVs to external AI providers (`OPENAI`, `ANTHROPIC`, `GEMINI`, `OPENROUTER`).
- **EU AI Act (Annex III Point 4 — Recruitment AI) & GDPR Article 22:**
  - **Active & Upcoming Notice Obligations:** Separate **EU AI Act Article 26(11)** deployer notification obligations for Annex III high-risk recruitment AI systems assisting decisions about natural persons (implemented via the public job application AI screening notice and Human-in-the-Loop UI disclaimers on `ApplicationAiEvaluation`) from **Article 50** transparency obligations (which apply to distinct cases such as direct AI interaction and synthetic content; a screening notice alone does not satisfy Article 50 if conversational or synthetic features are added later). Enforce GDPR Article 22 human-intervention safeguards by requiring meaningful human review of AI recommendations by a reviewer with the authority and competence to change the hiring outcome — in addition to keeping rejection strictly a human-initiated stage transition (AI evaluations do not automatically reject or transition applications) — and strictly forbid emotion- or behavioral-inference interview features (prohibited since February 2025).
  - **High-Risk AI Readiness (`2027-12-02` deadline under Regulation (EU) `2026/1744`):** Prepare exportable AI scoring audit trails, fairness/bias monitoring metadata, and technical documentation supporting deployer Fundamental Rights Impact Assessments (FRIA).

### 3.2 Product & ATS Workflow (Recruiter + Candidate)

- **Candidate Self-Service Status Portal:** Tokenized read-only application timeline and upcoming interview lookup links.
- **Calendar & Video Conferencing Sync:** RFC 5545 `.ics` calendar invites (`REQUEST`/`CANCEL`, `UID`, `SEQUENCE`) attached automatically on `Interview` schedule, reschedule, resend, and cancellation _(Implemented)_; optional OAuth adapters (Google Calendar, Microsoft Teams, Zoom) remain planned.
- **Offer Management & Internal Approval Loop:** Structured compensation approval workflow and Offer Letter PDF generation prior to `HIRED`.
- **HR Funnel & Sourcing ROI Analytics:** Time-to-Hire metrics, stage conversion/drop-off funnels, Offer Acceptance Rate, and conversion ROI segmented by `SourcingChannel`.
- **Inbound Email Reply Threading:** Reply-To / inbound webhook ingestion linking candidate email responses directly onto `ActivityLog` and candidate timelines.

### 3.3 Growth, SEO & SaaS Commercial Readiness

- **Google for Jobs SEO (`schema.org/JobPosting` JSON-LD):** Structured `JobPosting` JSON-LD, dynamic per-job OpenGraph metadata, and dynamic `sitemap.xml` / `robots.txt` on public careers portals _(Implemented)_.
- **Guided First-Session Onboarding Checklist:** Interactive 3–4 step activation checklist inside the workspace shell after organization creation (create first job -> configure AI/Email -> share branded Careers link).
- **SaaS Plan Packaging, Quotas & Usage Metering:** Operationalize the existing `org:manage_billing` RBAC capability with per-workspace plan limits and metering (`active jobs`, `member seats`, monthly AI scoring calls, S3 storage quotas).

### 3.4 Team Workflow, QA & End-User Enablement

- **GitHub PR & Issue Templates:** Add standardized `.github/PULL_REQUEST_TEMPLATE.md` and issue templates encoding RLS migration, PII/consent, localization, and responsive verification checklists.
- **Mobile Viewport (`390x844`) Playwright E2E & Visual Regression:** Expand Playwright suites beyond Desktop Chromium with responsive smoke and layout checks across public Careers, Apply, and workspace Kanban/table views.
- **Bilingual End-User Help Center (`vi` / `en`):** Role-tailored operational guides for recruiters, hiring managers, and interviewers accessible directly from the web UI.

### 3.5 Operational Excellence & Scale

- **Centralized Error Tracking & Distributed Tracing:** Conditional zero-PII Sentry / GlitchTip error capture integrated in `apps/api` and `apps/web` (`SENTRY_DSN` / `SENTRY_WEB_DSN`, correlated via `request_id` and `organization_id`) _(Implemented)_; OpenTelemetry distributed tracing remains optional for future scale.
- **Automated Off-site Encrypted Backups & Restore Drills:** S3-compatible off-site uploads (R2/S3/B2) with optional streaming AES-256-GCM encryption (`BACKUP_ENCRYPTION_KEY`), `systemd` timer templates (`02:30` daily), and Pushgateway failure alerts _(Implemented)_; automated monthly staging restore drills remain planned.
- **Streaming CSV / Structured Analytics Exports:** Async tenant-scoped BullMQ export jobs generating signed, expiring download links for large datasets.
