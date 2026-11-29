import { afterEach, describe, expect, it } from "vitest";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  collectRepoStats,
  detectPreReleasePackages,
  generateStatsMarkdown,
  statsBlockPattern,
} from "../generate-docs-stats.ts";

describe("generate-docs-stats", () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    for (const dir of tempDirs.splice(0)) {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("collects positive live metrics and generates matching markdown stats block", () => {
    const stats = collectRepoStats();
    expect(stats.models).toBeGreaterThanOrEqual(20);
    expect(stats.enums).toBeGreaterThanOrEqual(10);
    expect(stats.e2eFiles).toBeGreaterThanOrEqual(10);
    expect(stats.e2eTests).toBeGreaterThanOrEqual(50);

    const md = generateStatsMarkdown(stats);
    expect(statsBlockPattern.test(md)).toBe(true);
    expect(md).toContain(`| Playwright spec files | ${stats.e2eFiles} |`);
    expect(md).toContain(
      `| Playwright test declarations | ${stats.e2eTests} |`,
    );
  });

  it("detects pre-release package declarations from manifests and pnpm-workspace.yaml", () => {
    const root = mkdtempSync(join(tmpdir(), "haihire-stats-"));
    tempDirs.push(root);
    mkdirSync(join(root, "apps", "api"), { recursive: true });
    writeFileSync(
      join(root, "package.json"),
      JSON.stringify({ dependencies: { foo: "^1.0.0-rc.1", bar: "^2.0.0" } }),
    );
    writeFileSync(
      join(root, "pnpm-workspace.yaml"),
      'catalog:\n  baz: "3.0.0-beta.2"\n',
    );

    expect(detectPreReleasePackages(root)).toEqual([
      "baz@3.0.0-beta.2",
      "foo@^1.0.0-rc.1",
    ]);
  });
});
