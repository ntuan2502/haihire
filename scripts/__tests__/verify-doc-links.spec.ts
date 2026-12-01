import { afterEach, describe, expect, it } from "vitest";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { auditMarkdownLinks } from "../verify-doc-links.ts";

describe("verify-doc-links", () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    for (const dir of tempDirs.splice(0)) {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("passes with zero broken or non-portable links on the live repository", () => {
    const workspaceRoot = resolve(
      dirname(fileURLToPath(import.meta.url)),
      "../..",
    );
    const result = auditMarkdownLinks(workspaceRoot);
    expect(result.compliant).toBe(true);
    expect(result.violations).toEqual([]);
    expect(result.filesScanned).toBeGreaterThan(5);
  });

  it("rejects file:// URLs, Windows backslashes, and missing targets while ignoring fenced code blocks", () => {
    const root = mkdtempSync(join(tmpdir(), "haihire-doclinks-"));
    tempDirs.push(root);
    mkdirSync(join(root, "docs"), { recursive: true });
    writeFileSync(join(root, "docs", "existing.md"), "# Existing\n");
    writeFileSync(
      join(root, "docs", "guide.md"),
      [
        "# Guide",
        "[Valid](./existing.md#section)",
        "[Ext](https://example.com)",
        "[FileUrl](file:///c:/secret.md)",
        "[Backslash](docs\\existing.md)",
        "[Missing](./does-not-exist.md)",
        "```md",
        "[ExampleInFence](file:///ignored.md)",
        "```",
      ].join("\n"),
    );

    const result = auditMarkdownLinks(root);
    expect(result.compliant).toBe(false);
    expect(result.violations).toHaveLength(3);
    expect(result.violations.map((v) => v.linkText)).toEqual([
      "FileUrl",
      "Backslash",
      "Missing",
    ]);
  });
});
