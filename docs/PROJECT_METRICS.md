# HaiHire Platform Metrics

This inventory is generated from the Prisma schema, API controllers, AppModule, Playwright spec files, CI gate definitions, dependency manifests, and the local environment template. Playwright test declarations are counted statically. Use the output of `pnpm test` and `pnpm test:e2e` for execution results.

<!-- STATS:START -->

| Metric                                           |                  Count |
| ------------------------------------------------ | ---------------------: |
| Prisma models                                    |                     34 |
| Prisma enums                                     |                     25 |
| Project modules registered directly in AppModule |                     18 |
| Backend controllers                              |                     15 |
| API endpoints                                    | 149 (148 REST + 1 SSE) |
| Playwright spec files                            |                     14 |
| Playwright test declarations                     |                     74 |
| CI gates defined in check-all                    |                     19 |
| Keys in the local environment template           |                     24 |
| Pre-release dependency declarations              |                      0 |

<!-- STATS:END -->

Run `pnpm docs:stats:write` to regenerate the table. The `pnpm lint:doc-sync` gate checks it against the source inventory.
