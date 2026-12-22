import * as fs from "node:fs";
import * as path from "node:path";
import { loadEnvFileIfExists } from "./backup-production.ts";
import {
  decryptFileAes256Gcm,
  parseBackupEncryptionKey,
} from "./lib/backup-crypto.ts";

function parseFlagValue(argv: string[], flag: string): string | undefined {
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg.startsWith(`${flag}=`)) {
      return arg.slice(flag.length + 1).trim();
    }
    if (arg === flag && i + 1 < argv.length) {
      return argv[i + 1].trim();
    }
  }
  return undefined;
}

export async function runDecryptCli(
  argv: string[] = process.argv.slice(2),
  cwd: string = process.cwd(),
  targetEnv: Record<string, string | undefined> = process.env,
): Promise<void> {
  const inputArg = parseFlagValue(argv, "--input");
  const outputArg = parseFlagValue(argv, "--output");

  if (!inputArg || !outputArg) {
    throw new Error(
      "Usage: pnpm db:backup:decrypt -- --input=<encrypted-file> --output=<plaintext-file>",
    );
  }

  if (!targetEnv.BACKUP_ENCRYPTION_KEY?.trim()) {
    const prodEnvPath = path.resolve(cwd, ".env.production");
    if (fs.existsSync(prodEnvPath)) {
      loadEnvFileIfExists(prodEnvPath, targetEnv);
    } else if (targetEnv.NODE_ENV !== "production") {
      loadEnvFileIfExists(path.resolve(cwd, ".env"), targetEnv);
    }
  }

  const rawKey = targetEnv.BACKUP_ENCRYPTION_KEY;
  if (!rawKey?.trim()) {
    throw new Error(
      "BACKUP_ENCRYPTION_KEY is required to decrypt backup archives.",
    );
  }

  const key = parseBackupEncryptionKey(rawKey);
  const inputPath = path.resolve(cwd, inputArg);
  const outputPath = path.resolve(cwd, outputArg);

  if (!fs.existsSync(inputPath)) {
    throw new Error(`Encrypted backup file not found: ${inputPath}`);
  }

  await decryptFileAes256Gcm(inputPath, outputPath, key);
  const outStat = fs.statSync(outputPath);
  console.log(
    `[Backup:Decrypt] Decrypted archive written to ${outputPath} (${(outStat.size / 1024).toFixed(2)} KB)`,
  );
}

const entryPath = process.argv[1]?.replace(/\\/g, "/");
if (entryPath?.endsWith("decrypt-backup.ts")) {
  runDecryptCli().catch((err: unknown) => {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`[Backup:Decrypt ERROR] ${msg}`);
    process.exit(1);
  });
}
