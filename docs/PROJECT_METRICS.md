# HaiHire Platform Metrics

This inventory is generated from the Prisma schema, SQL migrations & RLS policies, API controllers, AppModule, tenant-scoping config, shared contracts, Playwright spec files, CI gate definitions, Prometheus alert rules, agent skills, dependency manifests, and the local environment template. Playwright test declarations are counted statically. Use the output of `pnpm test` and `pnpm test:e2e` for execution results.

<!-- STATS:START -->

| Metric                                           |                  Count |
| ------------------------------------------------ | ---------------------: |
| Prisma models                                    |                     35 |
| Prisma enums                                     |                     26 |
| Prisma SQL migrations                            |                     30 |
| PostgreSQL FORCE RLS tables                      |                     30 |
| Project modules registered directly in AppModule |                     18 |
| Tenant-scoped backend modules                    |                     12 |
| Backend controllers                              |                     15 |
| API endpoints                                    | 163 (162 REST + 1 SSE) |
| Shared APP_ERROR_CODES                           |                     89 |
| RBAC permissions                                 |                     43 |
| SSE AppEventTypes                                |                     20 |
| Playwright spec files                            |                     22 |
| Playwright test declarations                     |                    100 |
| CI gates defined in check-all                    |                     23 |
| Prometheus alert rules                           |                     22 |
| Keys in the local environment template           |                     24 |
| HaiHire agent skills                             |                     13 |
| Pre-release dependency declarations              |                      0 |

<!-- STATS:END -->

Run `pnpm docs:stats:write` to regenerate the table. The `pnpm lint:doc-sync` gate checks it against the source inventory.
