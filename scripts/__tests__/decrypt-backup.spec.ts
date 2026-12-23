import { randomBytes } from "node:crypto";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { parseFlagValue, runDecryptCli } from "../decrypt-backup.ts";
import { encryptFileAes256Gcm } from "../lib/backup-crypto.ts";

describe("decrypt-backup CLI", () => {
  const tempDirs: string[] = [];

  function makeTempDir(): string {
    const dir = mkdtempSync(join(tmpdir(), "haihire-decrypt-cli-test-"));
    tempDirs.push(dir);
    return dir;
  }

  afterEach(() => {
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop();
      if (dir) rmSync(dir, { recursive: true, force: true });
    }
  });

  it("rejects recognized flags passed where an operand value is required", () => {
    expect(() =>
      parseFlagValue(["--output", "--input=archive.enc"], "--output"),
    ).toThrow(/Missing value for --output/);
    expect(() =>
      parseFlagValue(["--input", "--output", "out.dump"], "--input"),
    ).toThrow(/Missing value for --input/);
    expect(() => parseFlagValue(["--output="], "--output")).toThrow(
      /Missing value for --output/,
    );
  });

  it("allows valid filenames starting with a hyphen", () => {
    expect(parseFlagValue(["--input", "-archive.enc"], "--input")).toBe(
      "-archive.enc",
    );
    expect(parseFlagValue(["--output", "-restored.dump"], "--output")).toBe(
      "-restored.dump",
    );
  });

  it("decrypts an encrypted backup end-to-end and fails closed without key", async () => {
    const dir = makeTempDir();
    const key = randomBytes(32);
    const plainIn = join(dir, "db.dump");
    const encPath = join(dir, "db.dump.enc");
    const plainOut = join(dir, "db.restored.dump");

    writeFileSync(plainIn, Buffer.from("verified-postgres-dump"));
    await encryptFileAes256Gcm(plainIn, encPath, key);

    await expect(
      runDecryptCli([`--input=${encPath}`, `--output=${plainOut}`], dir, {}),
    ).rejects.toThrow(/BACKUP_ENCRYPTION_KEY/);
    expect(existsSync(plainOut)).toBe(false);

    await runDecryptCli(["--input", encPath, "--output", plainOut], dir, {
      BACKUP_ENCRYPTION_KEY: key.toString("hex"),
    });
    expect(readFileSync(plainOut).toString("utf-8")).toBe(
      "verified-postgres-dump",
    );
  });
});
