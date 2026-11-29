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
import { bumpVersion } from "../bump-version.ts";

describe("bump-version", () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    for (const dir of tempDirs.splice(0)) {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  function setupTempMonorepo(version: string) {
    const root = mkdtempSync(join(tmpdir(), "haihire-bump-"));
    tempDirs.push(root);
    mkdirSync(join(root, "apps", "api"), { recursive: true });
    mkdirSync(join(root, "apps", "web"), { recursive: true });
    mkdirSync(join(root, "packages", "shared"), { recursive: true });

    for (const rel of [
      "package.json",
      "apps/api/package.json",
      "apps/web/package.json",
      "packages/shared/package.json",
    ]) {
      writeFileSync(
        join(root, rel),
        JSON.stringify({ name: rel, version }, null, 2),
      );
    }
    return root;
  }

  it("computes patch, minor, major, and explicit semver bumps without writing in dryRun", () => {
    const root = setupTempMonorepo("1.4.2");

    expect(bumpVersion("patch", { dryRun: true, rootDir: root })).toBe("1.4.3");
    expect(bumpVersion("minor", { dryRun: true, rootDir: root })).toBe("1.5.0");
    expect(bumpVersion("major", { dryRun: true, rootDir: root })).toBe("2.0.0");
    expect(bumpVersion("3.1.4", { dryRun: true, rootDir: root })).toBe("3.1.4");

    const unchanged = JSON.parse(
      readFileSync(join(root, "package.json"), "utf-8"),
    );
    expect(unchanged.version).toBe("1.4.2");
  });

  it("updates all package manifests cleanly when dryRun is false and rejects invalid bumps", () => {
    const root = setupTempMonorepo("0.2.9");

    const next = bumpVersion("minor", { dryRun: false, rootDir: root });
    expect(next).toBe("0.3.0");

    const apiPkg = JSON.parse(
      readFileSync(join(root, "apps", "api", "package.json"), "utf-8"),
    );
    expect(apiPkg.version).toBe("0.3.0");

    expect(() =>
      bumpVersion("not-a-semver", { dryRun: true, rootDir: root }),
    ).toThrow("Invalid bump argument");
  });
});
