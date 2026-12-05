---
name: haihire-testing-qa
description: Guides Vitest 5 (apps/api node + apps/web jsdom), Prisma composer mocks, RTL tests, Playwright E2E specs, test quality rules, and AST test:diff gates in HaiHire. Use when writing unit/integration/E2E specs, mocking Prisma/HTTP/Axios, or debugging test failures.
---

# HaiHire Testing & QA Skill (Vitest 5 & Playwright)

Verified baselines in `apps/api/vitest.config.ts`, `apps/web/vitest.config.mts`, `playwright.config.ts`, and `package.json`:
- **Backend (`pnpm test:api`, coverage `lines 83 / functions 82 / branches 66 / statements 83`):** Runs `vitest` 5 in `node` with **`fileParallelism: false`** and `globalSetup: ["./src/test/vitest-global-setup.ts"]`, matching `apps/api/{src,test,scripts}/**/*.{spec,test,e2e-spec}.ts`, `monitoring/**/*.spec.ts`, `scripts/**/*.spec.ts`, and `packages/shared/src/**/*.spec.ts`.
- **Frontend (`pnpm test:web`, coverage `lines 65 / functions 56 / branches 59 / statements 65`):** Runs `apps/web/src/**/*.{spec,test}.{ts,tsx}` in `jsdom` (`pool: "vmThreads"`, `globals: true`, `testTimeout: 10000`, `setupFiles: ["./src/test/setup.ts"]`).
- **E2E (`pnpm test:e2e`):** `@playwright/test` (`apps/web/tests/e2e/`, Chromium) against `http://localhost:8080`.

---

## 1. Execution Discipline & Test Isolation

- **Run Vitest Sequentially on Windows:** Never invoke multiple Vitest suites concurrently across workspaces/terminals; run targeted files together (`pnpm --filter web test file1 file2`) or run API then Web sequentially to avoid memory pressure and DB lock contention.
- **Test DB Auto-Rewriting (`vitest-global-setup.ts`, `test-db.ts`):** `resolveTestDatabaseUrl()` maps non-test DB names to `*_test_db` (`isSafeTestDatabaseName`), applies Prisma migrations, and truncates tables cleanly via `cleanDatabase(prisma)`. Targeted non-integration unit specs skip unreachable Postgres automatically (`VITEST_SKIP_DB_BOOTSTRAP=true` escape hatch).
- **Web TypeScript Exclusion Warning:** `apps/web/tsconfig.json` excludes `**/*.spec.ts`, `**/*.spec.tsx`, and `src/test/**/*`, whereas `apps/api/tsconfig.json` typechecks `src/**/*.spec.ts`. Always verify Web test fixtures strictly match runtime interfaces (`ScheduledInterviewInfo`, etc.).

---

## 2. Backend Vitest, Composer Mock & Integration Helpers

- **`createMockPrismaService` (`apps/api/src/test/helpers/prisma-composer-mock.ts`):** Supports canonical `find*`, `create*`, `upsert`, `update*`, `updateManyAndReturn`, `delete*`, `count`, `groupBy`, composite unique keys (`organizationId_userId`), `18`-model nested relation filters (`some`/`every`/`none`/`is`/`isNot`), nested `orderBy` (`nulls`), atomic `increment`/`decrement`, `17` unique constraints throwing `P2002`/`P2025`, interactive `$transaction` snapshots + rollback, `withTenantRls`/`withSystemRlsBypass` nesting guards, and `MockPrismaOptions.rawSql` (defaults `false` unless testing `$queryRaw` locks explicitly).
- **Helpers (`apps/api/src/test/helpers/`):**
  - `service-factories.ts`: instantiates multi-sub-service facades cleanly without Nest DI container overhead.
  - `test-app.ts` (`createTestApp()` + cookie-jar `TestAgent`), `test-fixtures.ts` (real-DB seeders), `mock-ai-http.ts` (`installMockAiHttp`), and `mock-webhook-request.ts` (`mockWebhookRequest`), plus `apps/api/src/test/integration/tier{1..4}*.spec.ts`.

---

## 3. Frontend RTL Setup & Discrimination Rules

- **`apps/web/src/test/setup.ts`:** Automatically loads `@testing-library/jest-dom`, registers `vi`/`en` dictionaries, **globally mocks `@/i18n`** (`useI18n` & `useTranslation` using Vietnamese `viLocale` via `createTestTranslate`), and runs `cleanup()` + `vi.clearAllMocks()` in `afterEach`. Only add custom `vi.mock("@/i18n", ...)` when testing key-level or locale-switching behavior; hoist shared mock variables with `vi.hoisted(...)`.
- **Accessible Role Queries:** Assert ARIA roles/states (`getByRole`, `aria-invalid`, `aria-required`, `aria-describedby`). Query `<CustomSelect>` triggers via **`getByRole("combobox", ...)`** (not `"button"`). Never use `waitForTimeout` or non-retrying checks.
- **Test Discrimination Quality:**
  - Isolate cross-tenant checks from same-org author checks (test cross-org access using `mockAdminUser` or matching `authorId` so author rejection cannot mask a missing tenant check).
  - In permission-branch specs, click controls and assert the **exact target payload/arguments** (`toHaveBeenLastCalledWith(...)`) rather than only counting elements so inverted branches fail immediately.

---

## 4. Playwright E2E & AST Anti-Regression Gate (`pnpm test:diff`)

- **Playwright Fixtures & Page Objects (`apps/web/tests/e2e/`):** Reuse `fixtures/auth-fixtures.ts` (`adminPage`, `memberPage`, `betaTenant`, `betaAdminPage`, cookie fixtures), `fixtures/seed-helpers.ts` (`createIsolatedTenant`, `loginWithCookies`), and Page Objects (`LoginPage`, `KanbanPipelinePage`, `PublicCareerPage`). Use web-first assertions (`await expect(locator).toBeVisible()`) and CI config (`workers: 1`, `retries: 2`, `timeout: 300s` CI / `60s` local, `reuseExistingServer: true`).
- **AST `test:diff` Gate (`scripts/check-test-count.ts`):** Uses TypeScript AST comparison across `it`/`test` (including `.each`/modifiers while ignoring runtime `test.skip(cond)`) resolving base ref (`CLI -> TEST_DIFF_BASE -> merge-base -> HEAD~1`). Never delete or skip assertions to turn CI green; `netNew < 0` fails CI unless `ALLOW_TEST_DELETION=true`.
