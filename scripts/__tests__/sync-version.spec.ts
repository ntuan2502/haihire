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
import { syncVersions } from "../sync-version.ts";

describe("sync-version", () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    for (const dir of tempDirs.splice(0)) {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  function setupTempMonorepo(rootVer: string, apiVer: string, webVer: string) {
    const root = mkdtempSync(join(tmpdir(), "haihire-syncver-"));
    tempDirs.push(root);
    mkdirSync(join(root, "apps", "api"), { recursive: true });
    mkdirSync(join(root, "apps", "web"), { recursive: true });
    mkdirSync(join(root, "packages", "shared"), { recursive: true });

    writeFileSync(
      join(root, "package.json"),
      JSON.stringify({ name: "root", version: rootVer }, null, 2),
    );
    writeFileSync(
      join(root, "apps", "api", "package.json"),
      JSON.stringify({ name: "api", version: apiVer }, null, 2),
    );
    writeFileSync(
      join(root, "apps", "web", "package.json"),
      JSON.stringify({ name: "web", version: webVer }, null, 2),
    );
    writeFileSync(
      join(root, "packages", "shared", "package.json"),
      JSON.stringify({ name: "shared", version: rootVer }, null, 2),
    );
    return root;
  }

  it("reports mismatched packages without mutating disk when dryRun is true", () => {
    const root = setupTempMonorepo("1.2.3", "1.2.0", "1.2.3");
    const res = syncVersions(undefined, true, root);

    expect(res.targetVersion).toBe("1.2.3");
    expect(res.updated).toHaveLength(1);
    expect(res.updated[0].label).toBe("Api");

    const apiOnDisk = JSON.parse(
      readFileSync(join(root, "apps", "api", "package.json"), "utf-8"),
    );
    expect(apiOnDisk.version).toBe("1.2.0");
  });

  it("writes explicit targetVersion across all workspace manifests when dryRun is false", () => {
    const root = setupTempMonorepo("1.2.3", "1.2.0", "1.2.1");
    const res = syncVersions("2.0.0", false, root);

    expect(res.targetVersion).toBe("2.0.0");
    expect(res.updated).toHaveLength(4);

    for (const rel of [
      "package.json",
      "apps/api/package.json",
      "apps/web/package.json",
      "packages/shared/package.json",
    ]) {
      const parsed = JSON.parse(readFileSync(join(root, rel), "utf-8"));
      expect(parsed.version).toBe("2.0.0");
    }
  });
});
