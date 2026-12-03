# QA & Automated Test Matrix

HaiHire verifies application correctness across **unit**, **integration**, **static architecture**, and **browser end-to-end** layers.

---

## 1. Unit & Integration Suites (`Vitest 5.1.1`)

| Workspace Command | Included Test Roots                                                                                  |                         Verified Scope                         | Coverage Thresholds (`L / F / B / S`) |
| :---------------- | :--------------------------------------------------------------------------------------------------- | :------------------------------------------------------------: | :------------------------------------ |
| `pnpm test:api`   | `apps/api/src`, `apps/api/test`, `scripts/__tests__`, `monitoring/prometheus`, `packages/shared/src` | Unit & integration suite (run `pnpm test:api` for live counts) | `83%` / `82%` / `66%` / `83%`         |
| `pnpm test:web`   | `apps/web/src` (RTL + `jsdom` on `vmThreads`)                                                        |  Component & hook suite (run `pnpm test:web` for live counts)  | `65%` / `56%` / `59%` / `65%`         |
| `pnpm test`       | Both workspaces via Turborepo                                                                        |                   Unit and integration tests                   | Enforced via `pnpm test:coverage`     |

### Key Backend Test Harnesses

- **Prisma Composer Mock ([apps/api/src/test/helpers/prisma-composer-mock.ts](../../apps/api/src/test/helpers/prisma-composer-mock.ts)):** Mirrors relational queries, `deletedAt: null` equality semantics, `$transaction`, `select`, ordering, and pagination.
- **Cross-Tenant Isolation Integration Spec (`apps/api/test/e2e/cross-tenant-isolation.e2e-spec.ts`):** Verifies org boundary separation across service layers.
- **CI Script Specs (`scripts/__tests__/`):** Covers tenant-scoping AST static analysis (`Test 1..14`), `DtoPipe` & API contract AST audits, doc-sync & Prometheus rules, GitHub Action pins (including Docker & SHA tags), env parity, smoke/load helpers, backup env fallback, permission auditing, orphan cleanup metrics, email provider guardrails, and Next.js 16 conventions.

---

## 2. Playwright E2E Suite (`apps/web/tests/e2e/`)

See [Project Metrics](../PROJECT_METRICS.md) for current spec file and test declaration counts. Configured in [playwright.config.ts](../../playwright.config.ts) (`baseURL`: `http://localhost:8080`, Chromium Desktop, `trace: "on-first-retry"`, `retries: 2` on CI, `workers: 1` on CI):

| Spec File                                                                                           | Covered End-to-End Flow                                            |
| :-------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------- |
| [ai-settings.spec.ts](../../apps/web/tests/e2e/ai-settings.spec.ts)                                 | AI provider connections, feature routing & scoring policy settings |
| [apply-form.spec.ts](../../apps/web/tests/e2e/apply-form.spec.ts)                                   | Public candidate job application & resume upload submission        |
| [candidate-duplicate.spec.ts](../../apps/web/tests/e2e/candidate-duplicate.spec.ts)                 | Candidate duplicate email detection and recovery workflows         |
| [careers-job-closed.spec.ts](../../apps/web/tests/e2e/careers-job-closed.spec.ts)                   | Closed requisition handling on public careers portal               |
| [careers-page.spec.ts](../../apps/web/tests/e2e/careers-page.spec.ts)                               | Branded public careers listing & job detail rendering              |
| [email-templates.spec.ts](../../apps/web/tests/e2e/email-templates.spec.ts)                         | Organization email template CRUD & flow bindings                   |
| [kanban-drag-drop.spec.ts](../../apps/web/tests/e2e/kanban-drag-drop.spec.ts)                       | Pipeline Kanban drag-and-drop stage transition persistence         |
| [login-flow.spec.ts](../../apps/web/tests/e2e/login-flow.spec.ts)                                   | Sign-in, cookie session persistence, proxy protection, logout      |
| [notifications-center.spec.ts](../../apps/web/tests/e2e/notifications-center.spec.ts)               | In-app notification inbox, read/unread & preference controls       |
| [ownership-transfer.spec.ts](../../apps/web/tests/e2e/ownership-transfer.spec.ts)                   | Dynamic organization ownership transfer & privilege update         |
| [roles-and-invitations.spec.ts](../../apps/web/tests/e2e/roles-and-invitations.spec.ts)             | Dynamic RBAC role permission overrides & member invite links       |
| [tenant-security.spec.ts](../../apps/web/tests/e2e/tenant-security.spec.ts)                         | Browser cross-tenant access denial and workspace isolation         |
| [theme-toggle.spec.ts](../../apps/web/tests/e2e/theme-toggle.spec.ts)                               | Light/dark theme switching (`oklch` `.dark` class persistence)     |
| [tier1-feature-coverage.spec.ts](../../apps/web/tests/e2e/tier1-feature-coverage.spec.ts)           | Core feature E2E suite across dashboard and workspaces             |
| [tier2-boundary-corners.spec.ts](../../apps/web/tests/e2e/tier2-boundary-corners.spec.ts)           | Edge cases, authorization guards, and form validation              |
| [tier3-pairwise-combinations.spec.ts](../../apps/web/tests/e2e/tier3-pairwise-combinations.spec.ts) | Cross-feature pairwise workflows and state transitions             |
| [tier4-recruitment-lifecycle.spec.ts](../../apps/web/tests/e2e/tier4-recruitment-lifecycle.spec.ts) | End-to-end hiring lifecycle from job publish to hire               |
| [trash-recovery.spec.ts](../../apps/web/tests/e2e/trash-recovery.spec.ts)                           | 30-day soft-delete Trash listing and parent-child restoration      |
| [webhook-settings.spec.ts](../../apps/web/tests/e2e/webhook-settings.spec.ts)                       | Webhook provider configuration & test alert dispatch               |

---

## 3. Anti-Regression & Static Gates

- `pnpm test:diff`: Compares test declarations between `HEAD~1` and `HEAD` ([scripts/check-test-count.ts](../../scripts/check-test-count.ts)) and fails if `netNew < 0` unless `ALLOW_TEST_DELETION=true`.
- `pnpm check:all`: Runs all CI architecture, lint, typecheck, test, build, and optional `--e2e` gates (see [Project Metrics](../PROJECT_METRICS.md); `pnpm check:all:fast` skips heavy build/test steps when iterating quickly on static docs and lint gates).
