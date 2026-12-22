import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "node:crypto";
import * as fs from "node:fs";
import { pipeline } from "node:stream/promises";

const MAGIC_HEADER = Buffer.from("HHBK", "ascii");
const FORMAT_VERSION = 0x01;
const IV_LENGTH = 12;
const AUTH_TAG_LENGTH = 16;
const HEADER_LENGTH = MAGIC_HEADER.length + 1 + IV_LENGTH; // 17 bytes
const MIN_ENCRYPTED_SIZE = HEADER_LENGTH + AUTH_TAG_LENGTH; // 33 bytes
const KEY_LENGTH = 32;

/**
 * Parses a 32-byte AES-256-GCM key encoded as 64-character hex or base64/base64url.
 * Fails closed on weak passphrases or invalid byte lengths.
 */
export function parseBackupEncryptionKey(rawKey: string): Buffer {
  const trimmed = rawKey.trim();
  if (!trimmed) {
    throw new Error("BACKUP_ENCRYPTION_KEY is empty.");
  }

  if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
    return Buffer.from(trimmed, "hex");
  }

  if (/^[A-Za-z0-9+/=_-]+$/.test(trimmed)) {
    const normalized = trimmed.replace(/-/g, "+").replace(/_/g, "/");
    const decoded = Buffer.from(normalized, "base64");
    if (decoded.length === KEY_LENGTH) {
      return decoded;
    }
  }

  throw new Error(
    "Invalid BACKUP_ENCRYPTION_KEY. Expected a 64-character hex string or base64 string decoding to exactly 32 bytes (generate with: openssl rand -hex 32).",
  );
}

/**
 * Computes a streaming lowercase hex SHA-256 digest of a file on disk.
 */
export async function computeFileSha256(filePath: string): Promise<string> {
  const hash = createHash("sha256");
  const stream = fs.createReadStream(filePath);
  for await (const chunk of stream) {
    hash.update(chunk as Buffer);
  }
  return hash.digest("hex");
}

/**
 * Encrypts a file using streaming AES-256-GCM with atomic rename on completion.
 * Binary layout: "HHBK" (4B) | version=0x01 (1B) | iv (12B) | ciphertext | authTag (16B).
 */
export async function encryptFileAes256Gcm(
  inputPath: string,
  outputPath: string,
  key: Buffer,
): Promise<void> {
  if (key.length !== KEY_LENGTH) {
    throw new Error(
      `Invalid encryption key length: expected ${KEY_LENGTH} bytes, got ${key.length}.`,
    );
  }

  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const header = Buffer.concat([
    MAGIC_HEADER,
    Buffer.from([FORMAT_VERSION]),
    iv,
  ]);

  const tmpPath = `${outputPath}.tmp`;
  const readStream = fs.createReadStream(inputPath);
  const writeStream = fs.createWriteStream(tmpPath);

  try {
    await new Promise<void>((resolve, reject) => {
      writeStream.once("error", reject);
      writeStream.write(header, (err) => {
        if (err) reject(err);
        else resolve();
      });
    });

    await pipeline(readStream, cipher, writeStream, { end: false });

    const authTag = cipher.getAuthTag();
    await new Promise<void>((resolve, reject) => {
      writeStream.once("error", reject);
      writeStream.end(authTag, () => resolve());
    });

    fs.renameSync(tmpPath, outputPath);
  } catch (err) {
    writeStream.destroy();
    fs.rmSync(tmpPath, { force: true });
    throw err;
  }
}

/**
 * Decrypts a file produced by {@link encryptFileAes256Gcm}, verifying the GCM auth tag
 * before atomically committing the plaintext output file.
 */
export async function decryptFileAes256Gcm(
  inputPath: string,
  outputPath: string,
  key: Buffer,
): Promise<void> {
  if (key.length !== KEY_LENGTH) {
    throw new Error(
      `Invalid decryption key length: expected ${KEY_LENGTH} bytes, got ${key.length}.`,
    );
  }

  const stat = fs.statSync(inputPath);
  if (stat.size < MIN_ENCRYPTED_SIZE) {
    throw new Error(
      `Encrypted backup file is truncated (${stat.size} bytes; minimum ${MIN_ENCRYPTED_SIZE} bytes).`,
    );
  }

  const fd = fs.openSync(inputPath, "r");
  const header = Buffer.alloc(HEADER_LENGTH);
  const authTag = Buffer.alloc(AUTH_TAG_LENGTH);
  try {
    fs.readSync(fd, header, 0, HEADER_LENGTH, 0);
    fs.readSync(fd, authTag, 0, AUTH_TAG_LENGTH, stat.size - AUTH_TAG_LENGTH);
  } finally {
    fs.closeSync(fd);
  }

  if (!header.subarray(0, MAGIC_HEADER.length).equals(MAGIC_HEADER)) {
    throw new Error("Invalid backup encryption header magic (expected HHBK).");
  }
  const version = header[MAGIC_HEADER.length];
  if (version !== FORMAT_VERSION) {
    throw new Error(
      `Unsupported backup encryption format version: ${String(version)}.`,
    );
  }

  const iv = header.subarray(MAGIC_HEADER.length + 1, HEADER_LENGTH);
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(authTag);

  const tmpPath = `${outputPath}.tmp`;
  const writeStream = fs.createWriteStream(tmpPath);
  const ciphertextEnd = stat.size - AUTH_TAG_LENGTH - 1;

  try {
    if (ciphertextEnd < HEADER_LENGTH) {
      // Empty plaintext payload: finalizeGCM verifies the tag against empty ciphertext
      const finalChunk = decipher.final();
      await new Promise<void>((resolve, reject) => {
        writeStream.once("error", reject);
        writeStream.end(finalChunk, () => resolve());
      });
    } else {
      const readStream = fs.createReadStream(inputPath, {
        start: HEADER_LENGTH,
        end: ciphertextEnd,
      });
      await pipeline(readStream, decipher, writeStream);
    }

    fs.renameSync(tmpPath, outputPath);
  } catch (err) {
    writeStream.destroy();
    fs.rmSync(tmpPath, { force: true });
    throw err;
  }
}
