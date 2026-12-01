---
name: haihire-devops-release
description: Governs HaiHire pnpm 12 monorepo tooling, Turborepo pipelines, Node 26 Docker standalone images, 19 CI architecture gates, documentation sync, and GitHub Actions release workflows. Use when editing CI workflows, Dockerfiles, root scripts, env vars, or docs in HaiHire.
---

# HaiHire DevOps, CI Gates & Release Engineering Skill

Stack baselines verified in `package.json`, `pnpm-workspace.yaml`, `scripts/check-all.ts`, and `.github/workflows/`:
- **Package Manager**: `pnpm@12.18.0` with workspace catalog (`typescript@^6.0.3`, `vitest@5.1.1`, `@vitest/coverage-v8@5.1.1`, `eslint@^10.15.0`, `prettier@^3.10.1`, `zod@^4.6.7`, `@types/node@^26.6.7`, `tsx@^4.23.15`), `allowBuilds`, and `minimumReleaseAge: 1440`
- **Build Orchestrator**: `turbo@^2.11.13`, `node:26-alpine` containers (`apps/api/Dockerfile`, `apps/web/Dockerfile`), `pgsty/silo` S3 storage (`curl -sf /minio/health/live` probe, host-side `docker cp` gzip backup)
- **Verification**: `pnpm check:all` (`scripts/check-all.ts` defining **19 CI gates**: 16 fast architecture gates, `test`, `build`, and opt-in `--e2e`; `18` checks run by default without `--e2e`)
- **Workflows**: `.github/workflows/{ci-dev,ci-main,cd-release,e2e-weekly,security-weekly}.yml` + `.github/actions/{setup-workspace,setup-e2e}`

---

## 1. Mandatory 19 CI Architecture Gates (`pnpm check:all`)

Never consider a non-trivial task complete until the applicable gates (and before release/PR merge, all gates in `scripts/check-all.ts`) pass:
1. `lint:env-sync`: 100% parity between `.env.example`, `.env.staging.example`, `.env.production.example`, `docker-compose*.yml`, `apps/api/src/config/env.ts`, and `apps/web/src/lib/env.ts`.
2. `lint:i18n`: 2-way `vi.ts` / `en.ts` dictionary parity + zero hardcoded JSX strings.
3. `lint`: ESLint across `api`, `web`, and `shared`.
4. `typecheck`: `tsc --noEmit` across workspaces.
5. `lint:dtopipe`: TypeScript AST enforcement guaranteeing 100% `DtoPipe(...)` validation coverage on backend `@Body(...)` and `@Query(...)` parameters.
6. `lint:error-i18n`: Every `APP_ERROR_CODES` key localized in both `en.ts` and `vi.ts`.
7. `lint:api-contract`: TypeScript AST endpoint discovery (`@Get`/`@Post`/`@Put`/`@Patch`/`@Delete`/`@Sse`), domain controller <-> `apps/web/src/lib/api/` parity (`13/13`), zero raw error leaks, and zero `alert()` calls.
8. `lint:prometheus-rules`: Monitoring & Prometheus alert rule schema audit.
9. `lint:tenant-scope`: TypeScript AST static tenant isolation audit across all 12 tenant-scoped backend modules (`0` unsafe queries).
9b. `lint:permissions`: Audits all `@RequirePermission` / controller routes for `JwtAuthGuard` & `RolesGuard` enforcement.
10. `lint:doc-links`: Markdown relative-link audit across `docs/`, `AGENTS.md`, `README.md`, `CONTRIBUTING.md`, `CHANGELOG.md`, and package `README.md` files (rejects `file://` links, `\`, and dead targets).
11. `lint:doc-sync`: Checks that all code-path references outside code blocks exist on disk, environment variables used by the code are declared in `.env.example`, and `docs/PROJECT_METRICS.md` matches the generated source inventory.
12. `check:prod-email-provider`: Rejects `SIMULATED` email provider in production configs.
13. `test:diff`: Fails if net test count shrinks (`netNew < 0`) unless `ALLOW_TEST_DELETION=true`.
14. `lint:nextjs-conventions`: Enforces Next.js 16 `src/proxy.ts` and forbids `middleware.ts`.
15. `lint:github-action-versions`: Enforces minimum pinned versions on GitHub Actions (`actions/*`, `dorny/paths-filter`, `docker/*`, `aquasecurity/trivy-action`, `github/codeql-action/upload-sarif`, `softprops/action-gh-release`, including SHA + `# vX` comments).
16. `test`: Complete API + Web Vitest suites (`pnpm test`).
17. `build`: Production build for `@haihire/shared`, `apps/api` (`dist/server.mjs`, `dist/cleanup-orphan-minio.mjs`), and `apps/web` (`.next/standalone`).
18. `test:e2e`: Playwright end-to-end suite (`apps/web/tests/e2e/`).

---

## 2. `pnpm` Catalog, Lockfile & Docker Standalone Discipline

- **Shared Dependency Versions:** Reference `catalog:` in workspace `package.json` for shared tools (`typescript`, `vitest`, `@vitest/coverage-v8`, `eslint`, `prettier`, `zod`, `@types/node`, `tsx`).
- **Release Age Quarantine & Build Approvals:** `pnpm-workspace.yaml` enforces `minimumReleaseAge: 1440` (24 hours) and `allowBuilds` allowlist (`.npmrc` no longer uses deprecated `only-built-dependencies`).
- **Lean Node 26 Dockerfiles & 3-Tier Gateway Model:**
  - `apps/api/Dockerfile` compiles bundled `dist/server.mjs` and `dist/cleanup-orphan-minio.mjs` (both inlining `@haihire/shared` via `esbuild --alias`), includes `prisma` runtime dependency for automated `migrate` init-containers, and copies only `apps/api/dist`, `apps/api/prisma.config.ts`, and `apps/api/src/prisma` into the runtime image (internal port `3001`, NO raw application `.ts` source files copied into `runner`).
  - Compose manifests (`docker-compose.staging.yml`, `docker-compose.prod.yml`) derive `DATABASE_URL` cleanly via `POSTGRES_HOST`/`POSTGRES_PORT`/`POSTGRES_USER`/`POSTGRES_PASSWORD`/`POSTGRES_DB` (`DATABASE_URL: ""`) so special characters in passwords are URL-encoded automatically via `encodeURIComponent`.
  - `apps/web/Dockerfile` builds `output: "standalone"` (`NEXT_PUBLIC_API_URL=""` same-origin via Caddy) and starts `node server.js` on internal port `3000`.
  - Unified Caddy App Gateway (`deploy/caddy/Caddyfile`, `caddy:2.11.9-alpine`, `max_size 128MB`, unbuffered `/events/*` & `/api/events/*` SSE streaming, 403 block on `/metrics*` & `/api/metrics*`): Dev host `pnpm dev` on `:8080` (`docker-compose.yml`), Local Docker Staging build on `:8081` (`docker-compose.staging.yml`), Production GHCR stack behind Host Nginx (`deploy/nginx/host-edge.conf`) on `127.0.0.1:8080` (`docker-compose.prod.yml`).
- **CI/CD Gatekeeper & Container Scanning:** `.github/workflows/cd-release.yml` runs a full `verify` job (`pnpm check:all`) with minimal per-job permissions before `publish-images`, scans with Trivy (`trivy-api-results.sarif` and `trivy-web-results.sarif`), and promotes verified tags.

---

## 3. Documentation & Stats Hygiene

- Never commit transient reports inside `docs/reports/` or unverified metrics.
- Whenever the source inventory changes, run `pnpm docs:stats:write` (`scripts/generate-docs-stats.ts`) and verify `pnpm lint:doc-links` and `pnpm lint:doc-sync` exit `0`.
- Remember Windows PowerShell compatibility: avoid chaining `&&` in terminal commands; execute sequential steps individually or use `;` with `$LASTEXITCODE` checks.
