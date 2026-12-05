---
name: haihire-frontend-data-i18n
description: Manages TanStack Query v5 orgId-scoped caches, onError invalidation, Axios URL Gatekeeper and 401 refresh queues, SSE real-time cache invalidation, URL table params, API error mapping, and 2-tier i18n in apps/web. Use when writing API clients, query hooks, real-time sync, error handling, or localized copy in HaiHire.
---

# HaiHire Frontend Data Fetching, Real-Time & i18n Skill

Stack baselines verified in `apps/web/package.json` and `apps/web/src/` (exact dependency versions pinned in `apps/web/package.json`):
- **Server State**: `@tanstack/react-query` v5 (`QueryProvider`: `staleTime: 2m`, `refetchOnWindowFocus: false`, `retry: 1`)
- **HTTP Client**: `axios` (`apps/web/src/lib/api/client.ts`)
- **Real-Time Sync**: SSE (`apps/api/src/events/`) + `useAuthSse` (`apps/web/src/context/use-auth-sse.ts`) + `createRealtimeInvalidator` (`apps/web/src/lib/realtime-sync.ts`)
- **Toasts**: Always import `{ toast } from "@/lib/toast"` (never import `sonner` directly)
- **Localization**: Dynamic SSR/on-demand 2-way `I18nProvider` (`apps/web/src/i18n/`) + `LocalizationProvider` (`apps/web/src/components/providers/localization-provider.tsx`)

---

## 1. TanStack Query v5 & Multi-Tenant Cache Isolation

- **Object-Only Signatures & Centralized `queryKeys` (`apps/web/src/hooks/query-keys.ts`):**
  - Every tenant-scoped key MUST include `{ orgId: orgId ?? null }` from generic-to-specific so prefix invalidation (`["applications"]`, `["candidates"]`) and tenant isolation stay deterministic.
- **`keepPreviousDataForSameOrg(orgId)` (Mandatory):** Always pass `placeholderData: keepPreviousDataForSameOrg(orgId)` instead of TanStack's bare `keepPreviousData` on paginated/list queries so switching organizations never flashes another tenant's previous rows.
- **`clearTenantQueries(queryClient)`:** Called on org switch/removal/deletion to wipe tenant-scoped caches while preserving user-global (`organization/my-all`, `organization/deleted`, `auth/sessions`, `auth/security-logs`) and public (`jobs/public-all-published`) entries.
- **Dual `onSuccess` + `onError` Invalidation (`apps/web/src/hooks/mutation-onerror.spec.ts`):** Core mutation hooks must invalidate affected query prefixes in both `onSuccess` (await/return promises when transitions depend on fresh data) and `onError` (recovering cleanly after `409` conflicts or partial failures).
- **Hook Organization:** Core recruitment/org/email/activity/notification hooks are re-exported from `apps/web/src/hooks/use-queries.ts`; feature-specific hooks live in `use-ai-setting-queries.ts` (uses `useSafeQueryClient`), `use-sourcing-queries.ts`, `use-trash-queries.ts`, `use-webhook-setting-queries.ts`, and `use-account-security.ts`.
- **URL Table Params (`apps/web/src/hooks/use-table-params.ts`):** Uses shallow `window.history.replaceState` in the browser (with `router.replace` inside `startTransition` only as SSR fallback) plus `popstate` sync so search typing keeps 0ms responsiveness without triggering RSC refetches; pair with `usePersistedColumns`.

---

## 2. Axios Client, 401 Refresh & Private Document Proxy (`src/lib/api/client.ts`)

- **Routing & URL Gatekeeper:** Browser requests hit relative `/api` (proxied by Caddy to `apps/api`) unless an external non-localhost `NEXT_PUBLIC_API_URL` is set; SSR hits `env.INTERNAL_API_URL`. The request interceptor rejects URLs containing `[object` or `%5Bobject`.
- **401 Silent Refresh Queue:** Eligible `401` responses serialize behind a single empty-body `POST /auth/refresh` (`withCredentials: true`). Preserve user sessions on transient `5xx`, `429`, or network failures; dispatch `"haihire:auth-expired"` only on terminal auth rejection (and `"haihire:auth-refreshed"` on success).
- **Private Storage & Asset URLs:** Never expose raw `/haihire-resumes/` bucket URLs. Fetch/download private documents via `buildDocumentDownloadPath()`, `fetchAuthenticatedDocumentPreview()` (`responseType: "blob"` + `normalizeBlobAxiosError`), and `downloadAuthenticatedFile()`. Resolve logos/avatars SSR-safely with `resolveOrganizationLogoUrl` / `resolveUserAvatarUrl` (`getBrowserApiBaseUrl`).

---

## 3. SSE Real-Time Lifecycle (`src/context/use-auth-sse.ts`)

- Connects `EventSource` (`${sseBaseUrl}/events/sse`, `withCredentials: true`) consuming 20 `APP_EVENT_TYPES` (`packages/shared/src/events.ts`), batching query invalidations over `100ms` via `createRealtimeInvalidator(queryClient, 100)`.
- Clears tenant caches (`clearTenantQueries`) and refreshes auth state on `MEMBER_ROLE_UPDATED` / `MEMBER_REMOVED` / `PERMISSIONS_CHANGED` / `ORG_UPDATED` / `USER_PREFERENCES_CHANGED`.
- Runs a **13-minute proactive token refresh**, **2-second debounced error refresh**, **300ms reconnect catch-up invalidation**, and **5-second-throttled focus/visibility wakeup refresh**.

---

## 4. API Error Mapping & 2-Tier Localization (`pnpm lint:i18n`, `pnpm lint:error-i18n`)

- **Structured Error Mapping (`apps/web/src/lib/api-error.ts`):** Use `getApiErrorMessage(error, t)` and `mapApiFieldErrors` / `getApiFieldErrors` / `getApiErrorCode` (handles backend `fieldErrors`, `VALIDATION_ERROR` arrays, `78` `APP_ERROR_CODES` `t("errors.<CODE>")`, status fallbacks, transport/timeout codes, and strips oversized/HTML proxy error bodies).
- **Zero-FOUC 2-Tier i18n:** `apps/web/src/app/layout.tsx` resolves locale from cookies/`Accept-Language`/`/auth/me` and dynamically imports only the active dictionary (`en` or `vi`). Shared primitives (`FormModal`, `StatusState`, `LoadingSpinner`, etc.) use `useOptionalI18n()` (`apps/web/src/i18n/optional.ts`) with automatic `BRAND_CONFIG` interpolation so they work even outside `I18nProvider`.
- **Strict Parity & SSR Runtime Guard:** Keep `apps/web/src/i18n/types.ts` (`TranslationSchema`), `locales/en.ts`, and `locales/vi.ts` 100% symmetrical with zero hardcoded JSX strings. `setActiveLocalization` in `apps/web/src/lib/localization-runtime.ts` MUST remain a no-op when `typeof window === "undefined"` so SSR requests never leak tenant locale/timezone/currency (`date-time-formatters.ts`, `candidate-formatters.ts`) across users.
