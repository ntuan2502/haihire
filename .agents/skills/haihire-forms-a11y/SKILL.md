---
name: haihire-forms-a11y
description: Guides controlled React 19 forms, shared Zod validation, dirty/refetch safety, async submit and stale-error handling, CSV/XLSX import flows, and WCAG/ARIA accessibility across apps/web. Use when building or fixing forms, wizards, file uploads, validation, or accessibility in HaiHire.
---

# HaiHire Forms, Async Safety, Imports & Accessibility Skill

Standards derived from verified form, import, and CodeRabbit review patterns in `apps/web/src/` and `packages/shared/src/schemas/`.

---

## 1. Controlled Forms & Shared Validation Stack

- **Explicit Controlled State (No `react-hook-form` / `@tanstack/react-form`):** Manage inputs via React state validated against `@haihire/shared` Zod schemas (`registerSchema`, `createCandidateSchema`, etc.) before mutating.
- **Standard Form Hook & Primitives:**
  - `useFormErrors<TField>` (`apps/web/src/hooks/use-form-errors.ts`): tracks `fieldErrors` + `formError`, runs `applyValidationErrors`, maps backend `fieldErrors`/`codeToField` via `applyApiError` / `mapApiFieldErrors`, and scrolls/focuses the first invalid field (`focusFirstInvalidField`).
  - Render inline messages with `<FieldError id="..." message={...} />` (`role="alert"`), form footers with `<FormActionBar>` (`apps/web/src/components/shared/form-action-bar.tsx`: dirty hint on left, Cancel before primary action on right), and navigation guards via `useUnsavedChangesWarning(isDirty && !isSubmitting)`.
- **Domain Input Normalizers (`@haihire/shared`):**
  - **Phones:** Strip/validate consistently via `filterCandidatePhoneInput`, `canonicalizeCandidatePhone` (on blur), and `parseCandidatePhone`.
  - **Locale Numerics:** Use `formatNumericInputWithSeparators`, `formatNumberWithSeparators`, and `getLocaleDecimalSeparator(locale)`, resyncing formatted answers if the active locale changes mid-form.

---

## 2. Async State, Dirty Tracking & Race Condition Safety

- **Stable `initialSnapshot` on Edit Forms (`apps/web/src/app/(workspace)/candidates/[id]/edit/page.tsx`):**
  - Never compute `isDirty` against live TanStack Query data (`candidate`). Capture an explicit `initialSnapshot` on initial hydration.
  - On background refetch/SSE updates, resync fields + `initialSnapshot` silently **only when untouched**; if dirty, keep the user's draft intact so background refetches never trigger false-dirty states or overwrite newer server data.
- **Guard Stale In-Flight Server Field Errors:**
  - Snapshot `submittedValues` immediately before `mutateAsync`. In `catch`, apply returned `fieldErrors` only to fields whose current value still equals `submittedValues[field]`.
  - Always fall back to `setErrorMsg(getApiErrorMessage(...))` whenever `applyValidationErrors(matchingFieldErrors)` applies nothing — never leave a rejected submit without visible user feedback.
- **Partial AI-Fill Undo (`apps/web/src/app/(workspace)/candidates/new/use-create-candidate-form.ts`):**
  - Store both `previousFormSnapshot` and `appliedParsedSnapshot`; `handleUndoParse` restores a field only if its live value still equals `appliedParsedSnapshot[key]`, preserving manual edits made after parsing.
- **Nullable Field Clearing:** On update, send `""` (not `undefined`) when clearing optional text fields such as interview notes (`apps/web/src/components/interviews/use-schedule-interview-form.ts`).

---

## 3. File Uploads & CSV/XLSX Import Flows

- **Dropzone Pattern (`<FileUploadDropzone>`):** Use `apps/web/src/components/shared/file-upload-dropzone.tsx` (`sr-only peer` `<input type="file">`, `peer-focus-visible` ring, `min-h-40` anti-jump layout, `formatFileSize`).
- **Spreadsheet Import (`apps/web/src/lib/candidate-import-file.ts` & `packages/shared/src/schemas/candidate-import.schema.ts`):**
  - Lazy-load `read-excel-file/browser` and `write-excel-file/browser` (no `xlsx` or `papaparse`).
  - Explicitly reject legacy `.xls`, verify 4-byte ZIP `PK` magic bytes for `.xlsx`, guard against stale async file reads (`requestId` ref), and deduplicate file-picker extensions.
  - Bound API chunks by both row count (`CANDIDATE_IMPORT_CHUNK_SIZE = 150`) and UTF-8 byte budget (`CANDIDATE_IMPORT_CHUNK_MAX_BYTES = 64KB`) via `chunkCandidateImportRows`.
  - Keep transport limit (`TRANSPORT_MAX_CELL_LENGTH = 4000`) wider than domain field limits (`CANDIDATE_IMPORT_FIELD_LIMITS`) so oversized cells report per-row errors instead of failing the whole chunk; export CSV/XLSX templates with explicit `String` cell types to preserve leading zeros in phone numbers.

---

## 4. WCAG & ARIA Accessibility Checklist

- **Links vs Buttons:** Pure navigation controls MUST use `<AppButton href="...">` or Next `<Link>`, never `<AppButton onClick={() => router.push(...)}>`.
- **Required Semantics:** When visual `*` uses `aria-hidden="true"`, set `required` and `aria-required="true"` on inputs/textareas/radios. For `multiple_choice` checkbox groups, `<fieldset>` has an implicit `group` role that does not support `aria-required` — state the required rule in `<legend>` (localized, e.g., select at least one option) and validate on submit with bound error messaging, **never** setting `required` on every individual checkbox.
- **Error Binding Everywhere:** Always wire `aria-invalid={Boolean(error) || undefined}` and `aria-describedby={error ? errorId : undefined}` onto the interactive element — including hidden `<input type="file">` controls and `<CustomSelect>` triggers (`role="combobox"` + `aria-invalid`, external `<label htmlFor="${id}-trigger">`).
- **Preserving Drafts & Interactive Chrome:** Pass `keepMounted` (with `aria-expanded`) to collapsible `<ApplicationSectionCard>` sections that hold user composers (`ApplicationNotesStream`). Keep `scope="col"` / `aria-sort` on sortable table headers, `useKeyboardClick` on non-button interactive targets, `aria-hidden="true"` on decorative icons, and a single `<main id="main-content">` skip-link target.
