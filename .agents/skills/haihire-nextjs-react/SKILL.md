---
name: haihire-nextjs-react
description: Builds and reviews Next.js 16 App Router pages, React 19 UI components, Tailwind CSS v4 tokens, shadcn new-york primitives, shared components, container-query layouts, rich text, and PDF viewers in apps/web. Use when creating routes, editing proxy.ts, styling with CSS variables, or working with AppButton, modals, tables, or layouts in HaiHire.
---

# HaiHire Next.js 16, React 19, Tailwind v4 & Shared UI Skill

Stack baselines verified in `apps/web/package.json` and `apps/web/components.json` (exact dependency versions pinned in `apps/web/package.json`):
- **Next.js**: `16` (`output: "standalone"`, Turbopack App Router, `src/proxy.ts` exporting `proxy`)
- **React**: `19` (`react`, `react-dom`, `eslint-config-next` with React Compiler checks)
- **UI Primitives**: `shadcn` v4 (`style: "new-york"`, `radix-ui`, `lucide-react`, `class-variance-authority`, `cn`)
- **Styling & Media**: `tailwindcss` v4 (`oklch(...)` CSS-first tokens), `tw-animate-css`, `next-themes`, `recharts`, `@tiptap/*` v3, `pdfjs-dist`, `@dnd-kit/*`

*(See `haihire-forms-a11y` for controlled forms/validation/A11y and `haihire-frontend-data-i18n` for TanStack Query/Axios/SSE/i18n.)*

---

## 1. Next.js 16 Routing, Proxy & React 19 Discipline

- **Proxy Boundary (`pnpm lint:nextjs-conventions`):** Never create `middleware.ts` or `src/middleware.ts`; Next.js 16 uses `apps/web/src/proxy.ts` exporting `proxy(request: NextRequest)` paired with `apps/web/src/proxy.spec.ts`. API/SSE proxying lives in `deploy/caddy/Caddyfile`, not Next.js `rewrites()`.
- **RSC Boundaries & Theme Hydration:** Keep landing, auth shells, root `layout.tsx`, and careers directories as Server Components without browser globals. `ThemeProvider` (`apps/web/src/components/providers/theme-provider.tsx`) injects `THEME_INIT_SCRIPT` via `useServerInsertedHTML` and suppresses `next-themes`'s client script (`scriptProps={{ type: "text/plain" }}`) for React 19 safety.
- **React Compiler & ESLint (`apps/web/eslint.config.mjs`):** `react-hooks/refs` is active — never read or mutate `ref.current` during render; update refs inside `useEffect` or handlers. Avoid mirroring props into `useState` via `useEffect`.

---

## 2. Tailwind CSS v4 & Vanilla Shadcn `new-york` Rules

- **CSS-First Theme (`apps/web/src/app/globals.css`):** Never add `tailwind.config.js/ts`. Define semantic `:root`/`.dark` `oklch(...)` variables mapped through `@theme inline`. Global overlay blur (`backdrop-filter`), elevated popup `z-index: 60`, and disabled button cursor rules live in `globals.css`.
- **Keep `apps/web/src/components/ui/` Strictly Vanilla Upstream:** The `20` stock primitives (`badge`, `breadcrumb`, `button`, `card`, `chart`, `checkbox`, `collapsible`, `dialog`, `dropdown-menu`, `input`, `popover`, `separator`, `sheet`, `sidebar`, `skeleton`, `sonner`, `switch`, `table`, `textarea`, `tooltip`) must stay untouched for safe `shadcn add --overwrite`. Use `radix-ui` (`asChild`/`Slot.Root`) + `cn` from `"cn"` — never `@base-ui/react`, legacy `@radix-ui/*`, raw `createPortal(..., document.body)`, or manual `mousedown` dismiss listeners. Use vanilla `<Checkbox>` (`@/components/ui/checkbox`) for multi-select/consent/form checkboxes and `<ToggleSwitch>` (`@/components/shared`) for settings on/off toggles.
- **Mandatory `AppButton` Wrapper:** ESLint (`no-restricted-imports`) **forbids importing `@/components/ui/button` anywhere** outside `apps/web/src/components/shared/app-button.tsx`. Always use `<AppButton>` / `appButtonVariants` (`icon` defaults left, `pending`, `tone: "emerald" | "amber"`, `href` Next `<Link>`, sizes `xs/default/lg/icon/icon-xs/icon-lg`). Follow the 3-tier size rule (`default` 32px `h-8` / `icon` `size-8` for page/detail/drawer/card headers, footers, forms, uploads, filter resets, table/list row actions, and retries; `xs` 28px `h-7` / `icon-xs` `size-6` for high-density micro-actions like `NotesStream` & rich-text toolbars; `lg` 40px `h-10` / `icon-lg` `size-10` for Hero/Auth/Careers CTAs only), match `MobileOverflowMenu` `size` to sibling buttons, and never add ad-hoc `h-*` overrides except `h-auto min-h-8 py-1.5` for wrapping `sm:flex-1` drawer buttons.

---

## 3. Shared Primitives, Overlays & Cross-Surface Layouts (`src/components/shared/`)

- **Overlays & Dismiss Protection:** `ConfirmDestructiveModal` (pending lock + optional `confirmMatchText`; use `variant="danger"` red for all delete/remove/revoke/clear/leave/cancel-interview/sign-out/ownership-transfer/permanent-data-loss actions and `variant="warning"` amber strictly for reversible/non-destructive caution prompts), `FormModal` (`sm/md/lg/xl`, `submitVariant`, inline `error`, submit lock), `PreviewModal` (`lg/xl/full` + maximize), `DetailModal`, `SlideOver` (`Sheet`, `DETAIL_DRAWER_SIZES` `sm..2xl`), `DetailDrawerHeader`, `FilterDrawer`/`FilterPillGroup`, `ColumnPicker`, `CustomSelect` (`Popover`-backed searchable/grouped `role="combobox"`, `<label htmlFor="${id}-trigger">`), plus `overlay-primitives.tsx` (`createOverlayDismissGuard`, `OverlayCloseButton`).
- **Workspace List & Card Primitives:**
  - `<PageHeader>` (unified compact single-row header across all workspace routes — `font-bold` `<h1>` + optional badge left, right-aligned `responsiveIconOnly` actions right, without `icon`/`subtitle`/`bordered`), `<FilterTriggerButton>` + `<ActiveFilterChipsBar>`, `<DataTableCard>` + `<SortableTableHead>` (**Sentence-case** headers with `aria-sort` and `font-medium`/`font-semibold`), `<Pagination>` (`DEFAULT_PAGE_SIZE = 20`), `<MetricCard>` (`tabular-nums`), `<SegmentedTabs>`.
  - Inputs & feedback: `SearchInput` (debounce 250ms), `PasswordInput`, `ToggleSwitch`, `NotesStream`, `StatusState` (`403`/`404` `card`/`page`), `ErrorFallback`, unified full-page `<LoadingSpinner />` (`common.loading` — no ad-hoc page `animate-pulse` skeletons), `UserAvatar`, `OrganizationLogo`.
  - **Settings & Form Layout Contract & Typography Scale (`1A + 2A` — enforced by `pnpm lint:typography`, see `docs/architecture/conventions.md`):** Right-align all actions on both mobile and desktop (`justify-end`, `self-end`, `ml-auto`, natural widths — never `self-start` on CTA buttons, no `flex-col` + `self-start` on card header CTAs, wrap mobile icon clusters in `ml-auto shrink-0`). Use `responsiveIconOnly` on primary create CTAs and left utility footer buttons (`Test`, `Reset`, `Duplicate`) on mobile to preserve single-row footers. Lock typography at primitives: `PageHeader` `<h1>` `text-lg sm:text-2xl` / subtitle `text-sm`; `Input`/`PasswordInput`/`Textarea` `text-sm`; `CustomSelect` default `h-8 px-3 text-sm` (`size="sm"` for `h-7 px-2.5 text-xs`); `CustomSelectPopup` options & `DropdownMenuItem` `text-sm`; `AppButton` `default`/`lg` `text-sm` and `xs` `text-xs`; `Table` `text-sm` body / `text-xs` header. Use `wrap` on `DetailTabs` / `SegmentedTabs` where narrow viewports risk clipping, and use `useCardTableView` (`apps/web/src/hooks/use-below-lg.ts`) to switch dense tables to card views below `lg` (`<1024px`). Forbid `text-*` font-size overrides on `Input`/`PasswordInput`/`Textarea`/`CustomSelect` `triggerClassName` and forbid arbitrary `text-[9|10|11|13px]` classes (12px `text-xs` minimum floor; use `sm:flex-1` instead of `flex-1` inside `flex-col sm:flex-row`). Use `<CustomSelect>` for multi-option list filters instead of wrapping pill rows, `<ToggleSwitch>` for boolean switches, `<AppButton>` `icon={...}`, `<SettingsCard>` (`p-5 sm:p-6`, `xl:sticky xl:top-20`), `FormModal` `footerLeft`, and `SlideOver` `min-h-0` bodies.
- **Cross-Surface Reuse & Tailwind `@container` Queries:**
  - Public Careers & Wizard Preview share `JobPublicDetailLayout`, `JobApplyFormView` (`preview?: boolean`), and `DevicePreviewFrame` (clamped to the host viewport via `usePreviewDeviceCapability`) using Tailwind v4 `@container` / `@sm:` classes so simulated frames resize faithfully inside `WizardPreviewModal`.
  - Application Detail & Pipeline Drawer share `ApplicationSectionCard` (supports `collapsible` + `keepMounted`) and `ApplicationDetailTabContent`; Candidate Page & Drawer share `CandidateFormLayout`, `CandidateDocumentsList`, and `CandidateApplicationsList`.

---

## 4. Rich Text, PDF Viewer, Drag & Drop & TS Scope

- **Rich Text:** `RichTextEditor` (Tiptap v3 `StarterKit` + `Placeholder`, `immediatelyRender: false`, strips pasted inline `style`) + `RichTextContent` (`apps/web/src/lib/sanitize-rich-text.ts`, SSR-safe allowlist parser — do not use `dompurify`).
- **PDF & Document Preview:** `AuthenticatedDocumentViewer` (blob fetch + Object URL revocation, desktop `<iframe>` vs mobile/iPadOS `PdfCanvasViewer` via `pdfjs-dist` worker copied to `apps/web/public/pdf.worker.min.mjs` by `apps/web/scripts/sync-pdf-worker.mjs` on `dev`/`build`).
- **Drag & Drop:** `@dnd-kit/core` + `@dnd-kit/sortable` in `wizard-step-form.tsx` and `ai-route-target-pool.tsx`.
- **TSConfig Scope Note:** `apps/web/tsconfig.json` excludes `**/*.spec.ts`, `**/*.spec.tsx`, and `src/test/**/*` from `tsc --noEmit`.
