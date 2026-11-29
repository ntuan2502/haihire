import { describe, expect, it } from "vitest";
import { extractRepoPathsFromLine } from "../check-doc-sync.ts";
import { collectRepoStats } from "../generate-docs-stats.ts";

describe("check-doc-sync and docs stats helpers", () => {
  it("extracts Next.js route group and dynamic segment paths without truncating parentheses", () => {
    expect(
      extractRepoPathsFromLine(
        "- **Shared Layout (`apps/web/src/app/(workspace)/layout.tsx`):** Root layout",
      ),
    ).toEqual(["apps/web/src/app/(workspace)/layout.tsx"]);

    expect(
      extractRepoPathsFromLine(
        "- Link: [Workspace Layout](apps/web/src/app/(workspace)/layout.tsx) and [Job Page](apps/web/src/app/careers/[orgSlug]/[jobSlug]/page.tsx)",
      ),
    ).toEqual([
      "apps/web/src/app/(workspace)/layout.tsx",
      "apps/web/src/app/careers/[orgSlug]/[jobSlug]/page.tsx",
    ]);
  });

  it("collectRepoStats counts all 19 CI gates including 9b", () => {
    const stats = collectRepoStats();
    expect(stats.ciGatesCount).toBe(19);
    expect(stats.modules).toBe(18);
    expect(stats.controllers).toBe(15);
    expect(stats.restRoutes + stats.sseRoutes).toBe(149);
  });
});
