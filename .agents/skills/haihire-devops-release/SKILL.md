---
name: haihire-devops-release
description: Governs HaiHire pnpm 12 catalog and security overrides, Turborepo pipelines, Husky/commitlint hooks, 20 CI architecture gates, Node 26 Dockerfiles, 3-tier Caddy/Nginx routing, production backups, version bumping, and GitHub Actions release workflows. Use when editing CI workflows, Dockerfiles, scripts, env vars, or docs in HaiHire.
---

# HaiHire DevOps, CI Gates, Git Hooks & Release Skill

Stack baselines verified in `package.json`, `pnpm-workspace.yaml`, `turbo.json`, `scripts/check-all.ts`, and `.github/`:
- **Monorepo Tooling:** `pnpm` `12`, Node `26`, `turbo`, `typescript` `6` (exact pins live in `package.json` and `pnpm-workspace.yaml`)
- **`pnpm-workspace.yaml`:** `8` `catalog:` shared tools, `13` security/compat `overrides`, `6` `allowBuilds` packages (`esbuild`, `msgpackr-extract`, `unrs-resolver`, `workerd`, `prisma`, `@prisma/engines`), and `minimumReleaseAge: 1440` (24h quarantine; `.npmrc` defers `allowBuilds` to `pnpm-workspace.yaml`)
- **Turborepo (`turbo.json`):** Declares `globalEnv: ["NODE_ENV"]`, caches `.next/**` (`!.next/cache/**`) & `dist/**`, passes explicit DB/port/`NEXT_PUBLIC_*` env vars cleanly

---

## 1. Comprehensive 20 CI Architecture Gates (`pnpm check:all`)

`scripts/check-all.ts` defines **20 default gates** (`--fast` runs fast gates, `--e2e`/`--with-e2e` includes Playwright, `--no-build` skips build):
1. `lint:env-sync`: `.env*` active & commented-optional parity, 3 `docker-compose*.yml` coverage, local port/URL coherence, 2-way `process.env` scan.
2. `lint:i18n`: TS AST 2-way `types.ts` / `vi.ts` / `en.ts` parity, zero hardcoded JSX strings/attributes, zero English leaks in `vi.ts`.
3. `lint`: Turborepo ESLint (`api`, `web` including `no-restricted-imports` on `@/components/ui/button`).
4. `typecheck`: `tsc --noEmit` across workspaces.
5. `lint:dtopipe`: TS AST enforcement of `DtoPipe(...)` on 100% of `@Body(...)` & `@Query(...)` params.
6. `lint:error-i18n`: Every `APP_ERROR_CODES` key localized in `vi.errors` & `en.errors`.
7. `lint:api-contract`: TS AST controller routes <-> `13/13` `apps/web/src/lib/api/` modules, rejects dynamic route paths, `0` error-JSON leaks or `alert()`.
8. `lint:prometheus-rules`: `monitoring/prometheus/alert-rules.yml` YAML/PromQL/severity/SRE team validation.
9. `lint:tenant-scope`: TS AST multi-tenant audit across all `12` tenant-scoped backend modules (`scripts/tenant-scoping.config.ts`).
9b. `lint:permissions`: TS AST controller check for `@RequirePermission`/`@RequireAnyPermission` literals and strict guard ordering (`JwtAuthGuard` -> `TenantGuard`/`ActiveTenantGuard` -> `RolesGuard`).
9c. `lint:rbac-scope`: TS AST check enforcing centralized `resolveWorkspaceReadScope`, two-tier view permission hooks (`useAnyPermissionState`/`useHasAnyPermission`), and unconditional `enabled` query gating across `(workspace)` routes.
10. `lint:doc-links`: Relative link check across `docs/` (excluding `archive/`), root `.md`, and package `README.md` (no `file://`, `\`, or dead targets).
11. `lint:doc-sync`: Verifies code paths referenced in docs exist, env vars match `.env.example`, `docs/PROJECT_METRICS.md` matches live stats, and any pre-release deps are documented in `docs/decisions/DECISIONS.md`.
12. `check:prod-email-provider`: Blocks `SYSTEM_EMAIL_PROVIDER=SIMULATED` in runtime prod env AND `.env.production.example` / `.env.staging.example`.
13. `test:diff`: TS AST test-count anti-regression check (`scripts/check-test-count.ts`).
14. `lint:nextjs-conventions`: Forbids `middleware.ts`, requires `apps/web/src/proxy.ts` exporting `proxy`, AND requires `apps/web/src/proxy.spec.ts`.
15. `lint:github-action-versions`: `yaml` AST audit across `.github/workflows/*.{yml,yaml}` and `.github/actions/*/action.{yml,yaml}` enforcing `13` minimum versions (including `# vX` tags on 40-char SHAs).
16. `test:coverage`: Runs **`pnpm test:coverage`** sequentially (`api` + `web` Vitest coverage thresholds enforced — NOT bare `pnpm test`).
17. `build`: `@haihire/shared`, `apps/api` (`dist/server.mjs` & `dist/cleanup-orphan-minio.mjs`), `apps/web` (`sync-pdf-worker.mjs` + `.next/standalone`).
18. `test:e2e`: Opt-in Playwright Chromium suite (`apps/web/tests/e2e/`).

*(Every script in `scripts/` maintains a paired spec in `scripts/__tests__/*.spec.ts`.)*

---

## 2. Git Hooks, Commitlint & Versioning Scripts

- **`.husky/` Hooks:**
  - `pre-commit`: runs `lint-staged` (`.lintstagedrc.json` -> `prettier --write` on JS/TS/JSON/MD/YAML/CSS).
  - `commit-msg`: `commitlint.config.ts` enforces `@commitlint/config-conventional` (`feat|fix|refactor|chore|docs|style|test|perf|ci|build|revert`), **strict lowercase subjects**, and no trailing period.
  - `pre-push`: runs `pnpm lint` and `pnpm typecheck`.
- **Versioning & Backups:** `scripts/bump-version.ts` (`pnpm version:bump --tag`) + `sync-version.ts` keep the 4 workspace `package.json` versions synced with clean-tree & immutable tag guards; `scripts/backup-production.ts` (`pnpm db:backup`) performs Postgres dumps + host-side `docker cp ... | gzip` Silo backups, retention pruning (`7`d), and restore drills *(see `haihire-observability-sre` for metrics, 20 Prometheus alert rules, incident runbooks, and zero-downtime migration checklists)*.

---

## 3. Docker, Gateway & GitHub Actions Pipelines

- **Pinned Infra Images:** `postgres:19.0-alpine` (mounted `/var/lib/postgresql`), `valkey/valkey:9.2.1-alpine` (`--maxmemory-policy noeviction --appendonly yes` for BullMQ safety), `pgsty/silo:RELEASE.2026-11-12T00-00-00Z` (`user: "0:0"`), `caddy:2.11.9-alpine`, `prom/pushgateway:v1.11.5`.
- **Lean Node 26 Dockerfiles & 3-Tier Gateway:**
  - `apps/api/Dockerfile` bundles `dist/server.mjs` + `dist/cleanup-orphan-minio.mjs` (inlining `@haihire/shared`), copies generated `.prisma` into runtime `node_modules`, and excludes raw `.ts` source. `apps/web/Dockerfile` runs standalone `node server.js`.
  - Staging/prod Compose derive `DATABASE_URL` cleanly from `POSTGRES_*` (`DATABASE_URL: ""`). `deploy/caddy/Caddyfile` (`max_size 128MB`, `flush_interval -1` SSE, `403` on `/metrics*`) serves Dev (`:8080`), Staging (`:8081` + `deploy/deploy-staging.sh`), and Prod (behind `deploy/nginx/host-edge.conf` -> `127.0.0.1:8080`).
- **GitHub Workflows:** `ci-dev.yml` uses `dorny/paths-filter`, runs `check:all:fast`, coverage tests, docs verification, and a `docker-dry-run` smoke check verifying `PrismaClient` ESM import inside the built API container; `cd-release.yml` runs two-step candidate promotion (`sha-<short>` -> Trivy `CRITICAL` gate + SARIF -> `docker buildx imagetools create` -> `${TAG}` + GitHub Release); `.github/dependabot.yml` manages weekly npm and monthly Actions/Docker Compose updates with release cooldowns and framework grouping.
- **Docs & Windows Discipline:** Never commit transient reports under root or `docs/reports/`, and never hardcode volatile inventory counts in overview READMEs/portals (`docs/PROJECT_METRICS.md` is the SSOT via `pnpm docs:stats:write`). Verify `pnpm lint:doc-links` & `pnpm lint:doc-sync` after doc edits. Avoid `&&` in Windows PowerShell (`$ErrorActionPreference = "Stop"` with newlines, or check `$LASTEXITCODE`).
