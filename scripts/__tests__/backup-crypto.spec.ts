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
import {
  computeFileSha256,
  decryptFileAes256Gcm,
  encryptFileAes256Gcm,
  parseBackupEncryptionKey,
} from "../lib/backup-crypto.ts";

describe("backup-crypto", () => {
  const tempDirs: string[] = [];

  function makeTempDir(): string {
    const dir = mkdtempSync(join(tmpdir(), "haihire-backup-crypto-test-"));
    tempDirs.push(dir);
    return dir;
  }

  afterEach(() => {
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop();
      if (dir) rmSync(dir, { recursive: true, force: true });
    }
  });

  it("parses valid 64-char hex and 32-byte base64/base64url keys", () => {
    const raw = randomBytes(32);
    expect(parseBackupEncryptionKey(raw.toString("hex"))).toEqual(raw);
    expect(parseBackupEncryptionKey(raw.toString("base64"))).toEqual(raw);
    expect(parseBackupEncryptionKey(raw.toString("base64url"))).toEqual(raw);
  });

  it("rejects empty, short, or passphrase keys", () => {
    expect(() => parseBackupEncryptionKey("")).toThrow(/empty/);
    expect(() => parseBackupEncryptionKey("my-weak-password")).toThrow(
      /Invalid BACKUP_ENCRYPTION_KEY/,
    );
    expect(() => parseBackupEncryptionKey("ab".repeat(16))).toThrow(
      /Invalid BACKUP_ENCRYPTION_KEY/,
    );
  });

  it("encrypts and decrypts payloads round-trip preserving exact bytes and SHA-256", async () => {
    const dir = makeTempDir();
    const key = randomBytes(32);
    const input = join(dir, "db.dump");
    const encrypted = join(dir, "db.dump.enc");
    const decrypted = join(dir, "db.restored.dump");

    // Multi-chunk binary payload (>128KB)
    const payload = randomBytes(160 * 1024 + 13);
    writeFileSync(input, payload);

    await encryptFileAes256Gcm(input, encrypted, key);
    expect(existsSync(encrypted)).toBe(true);
    expect(readFileSync(encrypted).subarray(0, 4).toString("ascii")).toBe(
      "HHBK",
    );
    expect(readFileSync(encrypted)).not.toEqual(payload);

    await decryptFileAes256Gcm(encrypted, decrypted, key);
    expect(readFileSync(decrypted)).toEqual(payload);
    expect(await computeFileSha256(decrypted)).toBe(
      await computeFileSha256(input),
    );
  });

  it("supports empty file encryption and decryption round-trip", async () => {
    const dir = makeTempDir();
    const key = randomBytes(32);
    const input = join(dir, "empty.bin");
    const encrypted = join(dir, "empty.bin.enc");
    const decrypted = join(dir, "empty.restored.bin");

    writeFileSync(input, Buffer.alloc(0));
    await encryptFileAes256Gcm(input, encrypted, key);
    expect(readFileSync(encrypted).length).toBe(33);

    await decryptFileAes256Gcm(encrypted, decrypted, key);
    expect(readFileSync(decrypted).length).toBe(0);
  });

  it("fails closed and removes temp output when key is wrong, ciphertext is tampered, or file is truncated", async () => {
    const dir = makeTempDir();
    const key = randomBytes(32);
    const wrongKey = randomBytes(32);
    const input = join(dir, "secret.dump");
    const encrypted = join(dir, "secret.dump.enc");
    const out = join(dir, "secret.restored.dump");

    writeFileSync(input, Buffer.from("candidate-resume-payload"));
    await encryptFileAes256Gcm(input, encrypted, key);

    await expect(
      decryptFileAes256Gcm(encrypted, out, wrongKey),
    ).rejects.toThrow();
    expect(existsSync(out)).toBe(false);
    expect(existsSync(`${out}.tmp`)).toBe(false);

    const tampered = Buffer.from(readFileSync(encrypted));
    tampered[20] ^= 0xff;
    const tamperedPath = join(dir, "tampered.enc");
    writeFileSync(tamperedPath, tampered);
    await expect(
      decryptFileAes256Gcm(tamperedPath, out, key),
    ).rejects.toThrow();
    expect(existsSync(out)).toBe(false);

    const truncatedPath = join(dir, "truncated.enc");
    writeFileSync(truncatedPath, Buffer.from("HHBK"));
    await expect(decryptFileAes256Gcm(truncatedPath, out, key)).rejects.toThrow(
      /truncated/,
    );
    expect(existsSync(out)).toBe(false);
  });
});
