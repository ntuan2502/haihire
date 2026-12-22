import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  checkPathExistence,
  extractRepoPathsFromLine,
} from "../check-doc-sync.ts";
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

  it("collectRepoStats counts all 23 CI gates including 9b, 9c, 9d, 15b, and 15c", () => {
    const stats = collectRepoStats();
    expect(stats.ciGatesCount).toBe(23);
    expect(stats.modules).toBe(18);
    expect(stats.controllers).toBe(15);
    expect(stats.restRoutes + stats.sseRoutes).toBe(163);
  });

  it("validates literal Next.js [id] filenames on disk instead of exempting them", () => {
    const root = mkdtempSync(join(tmpdir(), "haihire-docsync-"));
    try {
      mkdirSync(join(root, "apps/web/src/app/(workspace)/jobs/[id]"), {
        recursive: true,
      });
      mkdirSync(join(root, "docs"), { recursive: true });
      writeFileSync(
        join(root, "apps/web/src/app/(workspace)/jobs/[id]/page.tsx"),
        "export default function Page() { return null; }\n",
      );
      writeFileSync(
        join(root, "docs/guide.md"),
        [
          "- Real: `apps/web/src/app/(workspace)/jobs/[id]/page.tsx`",
          "- Missing: `apps/web/src/app/(workspace)/jobs/[id]/missing.tsx`",
        ].join("\n"),
      );

      const res = checkPathExistence(root);
      expect(res.passed).toBe(false);
      expect(res.details).toHaveLength(1);
      expect(res.details[0]).toContain("missing.tsx");
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
