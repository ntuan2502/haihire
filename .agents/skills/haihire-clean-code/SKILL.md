---
name: haihire-clean-code
description: Enforces Clean Code, DRY, SOLID, modular decomposition (<500 LOC), fail-closed error handling, and cross-layer anti-regression invariants (D-018) across packages/shared, apps/api, and apps/web. Use when designing, implementing, reviewing, or refactoring any feature or shared module in HaiHire.
---

# HaiHire Clean Code, DRY & SOLID Skill

Authoritative design discipline governing code structure, reuse boundaries, and invariants across `@haihire/shared`, `apps/api`, and `apps/web` (see `docs/architecture/conventions.md` and `docs/decisions/DECISIONS.md`).

---

## 1. 3-Tier DRY & Single Source of Truth Hierarchy

Never duplicate types, validation rules, error tables, or UI primitives; place each abstraction at the lowest shared tier that covers all callers:

- **Tier 1 — Monorepo Contract Layer (`packages/shared/src/`):**
  - Centralize enums, `ROLE_LIST`/`PERMISSION_LIST`, `APP_ERROR_CODES`, `APP_EVENT_TYPES`, Zod schemas (`packages/shared/src/schemas/`), and pure domain formatters/normalizers (phone, salary, person-name, RFC-4180 CSV, slug, email interpolation, localization, timezones).
  - Never add parallel `class-validator` DTOs or duplicate FE regexes when an `@haihire/shared` Zod schema exists (`DtoPipe(Schema)` validates directly on backend routes).
- **Tier 2 — Cross-Module Backend Helpers (`apps/api/src/common/`):**
  - Reuse `document-storage.util.ts`, `document-ref.ts`, `upload-utils.ts`, `candidate-name.util.ts`, `authenticated-user.type.ts`, `pagination.util.ts`, `date.util.ts`, `tenant-membership.util.ts`, `prisma-error.util.ts`, `audit-diff.util.ts`, `person-search.util.ts`, `html-sanitizer.ts`, `network.util.ts`, and `EncryptionService`.
- **Tier 3 — Cross-Surface Frontend Primitives (`apps/web/src/components/shared/`, `apps/web/src/hooks/`):**
  - Reuse unified UI primitives (`AppButton`, `FormActionBar`, `FieldError`, `FileUploadDropzone`, `DataTableCard`, `CustomSelect`, `NotesStream`, overlays) and cross-surface layouts (`JobPublicDetailLayout`, `JobApplyFormView`, `ApplicationSectionCard`, `ApplicationDetailTabContent`, `CandidateFormLayout`, `CandidateDocumentsList`).

---

## 2. SOLID & Modular Decomposition (`<500 LOC`)

- **Single Responsibility & Module Size (`<500 LOC`):**
  - Decompose large NestJS domains using a thin **Facade + `services/` sub-services** (`query`, `schedule`, `scorecard`, `saga`, `core`, `members`, `invites`, `roles`, `audit-log`) wired cleanly in `apps/api/src/test/helpers/service-factories.ts`.
  - Split complex React pages and modals into dedicated state hooks (`use-*-form.ts`, `use-*-flow.ts`) plus focused fieldsets, drawers, and sidebars.
- **Open/Closed & Composition over Boolean Flags:**
  - Parameterize UI variations via `children`, render slots, and semantic `variant` / `tone` / `density` props (`default` vs `compact`) rather than adding mode booleans (`isSettings`, `isDrawer`, `isPreview`) that fork layout trees.
- **Dependency Inversion & Pure Domain Modules:**
  - Keep domain validators, formatters, and state transitions pure and free of DOM/framework globals so Vitest unit specs test business logic directly without heavy runtime scaffolding.

---

## 3. Clean Code, Error Discipline & Nullable Mutations

- **Strict Types:** `@typescript-eslint/no-explicit-any` is `"error"`; model external payloads as `unknown` and narrow with `@haihire/shared` Zod schemas or explicit type guards.
- **Fail-Closed Error Handling:** Never silently swallow DB or lookup errors inside write/restore paths (`resolveOrgNameDisplayOrder(..., { throwOnError: true })` in `TrashService.restoreItem`). Surface submission failures to the user rather than dropping them cleanly.
- **Explicit Nullable Clearing (`PATCH`/`PUT`):** Distinguish `undefined` (field omitted/unchanged) from `""` or `null` (clear existing value). On edit forms, send trimmed `""` (not `undefined`) for cleared optional strings and normalize with `dto.field.trim() || null` in backend update services (`interviews-schedule.service.ts`).
- **Readability & Hygiene:** Favor shallow nesting and early returns, extract shared helpers instead of copy-pasting blocks, keep comments focused on *why* (invariants/trade-offs), and never leave dead code or parallel wrappers behind after a refactor.

---

## 4. Cross-Layer Anti-Regression Invariants (`D-018`)

Preserve these verified contracts (full rationale in `docs/decisions/DECISIONS.md`):
- Email subjects use CR/LF-stripped `interpolateEmailSubject`, while HTML bodies use `interpolateEmail` (`packages/shared/src/email-templates.ts`).
- Sourcing attribution uses hostname boundaries in `resolveChannelFromDomain` (never `.includes()`, keep `joinhandshake.com` alongside `handshake.com`).
- Scorecard payloads reject permissive `z.record(...)` (`submitScorecardSchema` in `packages/shared/src/schemas/interview.schema.ts`).
- `PrismaService` ALS transaction proxy forwards all models in `PROXIED_PRISMA_DELEGATES`; `setActiveLocalization` guards `typeof window === "undefined"`; `CustomSelect` labels target `${id}-trigger`.
