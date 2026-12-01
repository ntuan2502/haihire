import { afterEach, describe, expect, it } from "vitest";
import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  collectRepoStats,
  detectPreReleasePackages,
  generateStatsMarkdown,
  runStatsCli,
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

  it("writes docs/PROJECT_METRICS.md relative to discovered explicit root", () => {
    const root = mkdtempSync(join(tmpdir(), "haihire-stats-write-"));
    tempDirs.push(root);
    mkdirSync(join(root, "apps", "api", "src", "prisma"), { recursive: true });
    mkdirSync(join(root, "apps", "web", "tests", "e2e"), { recursive: true });
    mkdirSync(join(root, "scripts"), { recursive: true });
    mkdirSync(join(root, "docs"), { recursive: true });

    writeFileSync(
      join(root, "apps", "api", "src", "prisma", "schema.prisma"),
      "model Job {}\n",
    );
    writeFileSync(
      join(root, "apps", "api", "src", "app.module.ts"),
      "export class AppModule {\n  imports: [\n    JobsModule,\n  ],\n}\n",
    );
    writeFileSync(
      join(root, "scripts", "check-all.ts"),
      'name: "CI Gate 1: Test"\n',
    );
    writeFileSync(join(root, ".env.example"), "PORT=3001\n");
    writeFileSync(
      join(root, "docs", "PROJECT_METRICS.md"),
      "# Metrics\n<!-- STATS:START -->\nold\n<!-- STATS:END -->\n",
    );

    const prevArgv = process.argv;
    process.argv = ["node", "generate-docs-stats.ts", "--write"];
    try {
      runStatsCli(root);
    } finally {
      process.argv = prevArgv;
    }

    const updated = readFileSync(
      join(root, "docs", "PROJECT_METRICS.md"),
      "utf-8",
    );
    expect(updated).toContain("| Prisma models | 1 |");
    expect(updated).not.toContain("\nold\n");
  });
});
