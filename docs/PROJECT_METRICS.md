# HaiHire Platform Metrics

This inventory is generated from the Prisma schema, SQL migrations & RLS policies, API controllers, AppModule, tenant-scoping config, shared contracts, Playwright spec files, CI gate definitions, Prometheus alert rules, agent skills, dependency manifests, and the local environment template. Playwright test declarations are counted statically. Use the output of `pnpm test` and `pnpm test:e2e` for execution results.

<!-- STATS:START -->

| Metric                                           |                  Count |
| ------------------------------------------------ | ---------------------: |
| Prisma models                                    |                     34 |
| Prisma enums                                     |                     25 |
| Prisma SQL migrations                            |                     27 |
| PostgreSQL FORCE RLS tables                      |                     30 |
| Project modules registered directly in AppModule |                     18 |
| Tenant-scoped backend modules                    |                     12 |
| Backend controllers                              |                     15 |
| API endpoints                                    | 153 (152 REST + 1 SSE) |
| Shared APP_ERROR_CODES                           |                     78 |
| RBAC permissions                                 |                     41 |
| SSE AppEventTypes                                |                     20 |
| Playwright spec files                            |                     19 |
| Playwright test declarations                     |                     89 |
| CI gates defined in check-all                    |                     20 |
| Prometheus alert rules                           |                     20 |
| Keys in the local environment template           |                     24 |
| HaiHire agent skills                             |                     13 |
| Pre-release dependency declarations              |                      0 |

<!-- STATS:END -->

Run `pnpm docs:stats:write` to regenerate the table. The `pnpm lint:doc-sync` gate checks it against the source inventory.
