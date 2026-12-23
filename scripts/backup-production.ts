import { execFileSync, spawn } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { pipeline } from "node:stream/promises";
import { createGzip } from "node:zlib";
import {
  pruneOffsiteBackups,
  resolveOffsiteConfig,
  uploadBackupsOffsite,
  type OffsiteBackupConfig,
} from "./lib/backup-offsite.ts";

export interface BackupConfig {
  backupDir: string;
  retentionDays: number;
  dbHost: string;
  dbPort: string;
  dbUser: string;
  dbName: string;
  postgresContainer: string;
  minioContainer: string;
  restoreDrill: boolean;
  pushgatewayUrl?: string;
  offsite?: OffsiteBackupConfig;
}

export interface BackupResult {
  success: boolean;
  backupFile?: string;
  backupSqlFile?: string;
  minioBackupFile?: string;
  restoreDrillSuccess?: boolean;
  offsiteSuccess?: boolean;
  offsiteManifestKey?: string;
  error?: string;
}

/**
 * Loads KEY=VALUE pairs from an env file into `targetEnv` when not already set.
 */
export function loadEnvFileIfExists(
  filePath: string,
  targetEnv: Record<string, string | undefined> = process.env,
): void {
  if (!fs.existsSync(filePath)) return;
  const raw = fs.readFileSync(filePath, "utf-8");
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed
      .slice(eqIdx + 1)
      .trim()
      .replace(/^["']|["']$/g, "");
    if (key && targetEnv[key] === undefined) {
      targetEnv[key] = val;
    }
  }
}

/**
 * Resolves backup runtime settings, preferring `.env.production` in production
 * and falling back to `.env` in non-production environments when absent.
 */
export function resolveConfig(
  cwd: string = process.cwd(),
  targetEnv: Record<string, string | undefined> = process.env,
): BackupConfig {
  const explicitEnvFile = targetEnv.BACKUP_ENV_FILE?.trim();
  let isStaging = false;
  let isProd = targetEnv.NODE_ENV === "production";

  if (explicitEnvFile) {
    const resolvedEnvPath = path.resolve(cwd, explicitEnvFile);
    if (!fs.existsSync(resolvedEnvPath)) {
      throw new Error(
        `BACKUP_ENV_FILE '${explicitEnvFile}' not found at ${resolvedEnvPath}.`,
      );
    }
    loadEnvFileIfExists(resolvedEnvPath, targetEnv);
    const baseName = path.basename(resolvedEnvPath).toLowerCase();
    isStaging = baseName.includes("staging");
    isProd =
      !isStaging &&
      (targetEnv.NODE_ENV === "production" || baseName.includes("production"));
  } else {
    const prodEnvPath = path.resolve(cwd, ".env.production");
    const devEnvPath = path.resolve(cwd, ".env");

    const hasProdEnv = fs.existsSync(prodEnvPath);
    if (hasProdEnv) {
      loadEnvFileIfExists(prodEnvPath, targetEnv);
    } else if (targetEnv.NODE_ENV !== "production") {
      loadEnvFileIfExists(devEnvPath, targetEnv);
    }

    isProd = targetEnv.NODE_ENV === "production" || hasProdEnv;
  }

  const rawRetention = targetEnv.BACKUP_RETENTION_DAYS;
  const trimmedRetention =
    rawRetention !== undefined && rawRetention.trim() !== ""
      ? rawRetention.trim()
      : "7";
  if (!/^\d+$/.test(trimmedRetention)) {
    throw new Error(
      `Invalid BACKUP_RETENTION_DAYS '${rawRetention}'. Expected a positive integer.`,
    );
  }
  const retentionDays = Number.parseInt(trimmedRetention, 10);
  if (!Number.isSafeInteger(retentionDays) || retentionDays < 1) {
    throw new Error(
      `Invalid BACKUP_RETENTION_DAYS '${rawRetention}'. Expected a positive integer >= 1.`,
    );
  }

  const defaultDbUser = isStaging
    ? "haihire_staging"
    : isProd
      ? "haihire_prod"
      : "haihire_user";
  const defaultDbName = isStaging
    ? "haihire_staging"
    : isProd
      ? "haihire_production"
      : "haihire_db";
  const defaultPgContainer = isStaging
    ? "haihire-staging-postgres"
    : isProd
      ? "haihire-prod-postgres"
      : "haihire-postgres";
  const defaultMinioContainer = isStaging
    ? "haihire-staging-minio"
    : isProd
      ? "haihire-prod-minio"
      : "haihire-minio";

  return {
    backupDir: targetEnv.BACKUP_DIR || path.resolve(cwd, "backups"),
    retentionDays,
    dbHost: targetEnv.POSTGRES_HOST || "localhost",
    dbPort: targetEnv.POSTGRES_PORT || "5432",
    dbUser: targetEnv.POSTGRES_USER || defaultDbUser,
    dbName: targetEnv.POSTGRES_DB || defaultDbName,
    postgresContainer: targetEnv.POSTGRES_CONTAINER || defaultPgContainer,
    minioContainer: targetEnv.MINIO_CONTAINER || defaultMinioContainer,
    restoreDrill: targetEnv.BACKUP_RESTORE_DRILL !== "false",
    pushgatewayUrl: targetEnv.PUSHGATEWAY_URL?.replace(/\/$/, ""),
    offsite: resolveOffsiteConfig(targetEnv),
  };
}

function dockerExecFile(
  args: string[],
  options: {
    stdio?: "pipe" | "inherit";
    encoding?: "utf-8";
    input?: string;
  } = { stdio: "pipe" },
): string {
  const out = execFileSync("docker", args, options);
  return typeof out === "string" ? out : "";
}

/**
 * Streams `docker cp <container>:<sourceDir>/. -` through host-side gzip into `.tar.gz`,
 * preserving entries relative to `<sourceDir>` and avoiding any in-container `tar` dependency.
 */
export async function archiveContainerDirectoryToTarGz(
  containerName: string,
  sourceDir: string,
  targetArchivePath: string,
  spawnImpl: typeof spawn = spawn,
): Promise<void> {
  const normalizedSource = `${sourceDir.replace(/\/+$/, "") || "/"}/.`;
  const child = spawnImpl(
    "docker",
    ["cp", `${containerName}:${normalizedSource}`, "-"],
    {
      stdio: ["ignore", "pipe", "pipe"],
    },
  );

  if (!child.stdout) {
    throw new Error("docker cp did not expose a readable stdout stream.");
  }

  let stderrOutput = "";
  child.stderr?.on("data", (chunk: Buffer | string) => {
    stderrOutput += chunk.toString();
  });

  const writeStream = fs.createWriteStream(targetArchivePath);

  const exitPromise = new Promise<number | null>((resolve, reject) => {
    child.once("error", (err) => {
      child.stdout?.destroy(err);
      writeStream.destroy(err);
      reject(err);
    });
    child.once("close", (code) => resolve(code));
  });

  const [exitResult, pipelineResult] = await Promise.allSettled([
    exitPromise,
    pipeline(child.stdout, createGzip(), writeStream),
  ]);

  let failure: unknown;
  if (exitResult.status === "rejected") {
    failure = exitResult.reason;
  } else if (exitResult.value !== 0) {
    failure = new Error(
      `docker cp exited with code ${String(exitResult.value)}${stderrOutput.trim() ? `: ${stderrOutput.trim()}` : ""}`,
    );
  } else if (pipelineResult.status === "rejected") {
    failure = pipelineResult.reason;
  }

  if (failure !== undefined) {
    fs.rmSync(targetArchivePath, { force: true });
    throw failure;
  }
}

async function pushBackupMetrics(
  pushgatewayUrl: string | undefined,
  success: boolean,
  offsiteStatus: "success" | "failed" | "skipped" = "skipped",
): Promise<void> {
  if (!pushgatewayUrl) return;
  try {
    const nowSeconds = Math.floor(Date.now() / 1000);
    const lines = [
      "# HELP haihire_backup_success Whether the latest backup completed successfully (1=yes, 0=no)",
      "# TYPE haihire_backup_success gauge",
      `haihire_backup_success ${success ? 1 : 0}`,
    ];
    if (success) {
      lines.push(
        "# HELP haihire_backup_last_success_timestamp_seconds Unix timestamp of the last successful backup",
        "# TYPE haihire_backup_last_success_timestamp_seconds gauge",
        `haihire_backup_last_success_timestamp_seconds ${nowSeconds}`,
      );
    }
    if (offsiteStatus !== "skipped") {
      lines.push(
        "# HELP haihire_backup_offsite_success Whether the latest off-site S3 backup upload completed successfully (1=yes, 0=no)",
        "# TYPE haihire_backup_offsite_success gauge",
        `haihire_backup_offsite_success ${offsiteStatus === "success" ? 1 : 0}`,
      );
      if (offsiteStatus === "success") {
        lines.push(
          "# HELP haihire_backup_offsite_last_success_timestamp_seconds Unix timestamp of the last successful off-site S3 backup",
          "# TYPE haihire_backup_offsite_last_success_timestamp_seconds gauge",
          `haihire_backup_offsite_last_success_timestamp_seconds ${nowSeconds}`,
        );
      }
    }
    await fetch(`${pushgatewayUrl}/metrics/job/haihire_backup`, {
      method: "POST",
      headers: { "Content-Type": "text/plain" },
      body: lines.join("\n") + "\n",
      signal: AbortSignal.timeout(5000),
    });
  } catch (err: unknown) {
    console.warn(
      `[Backup] Skipped Pushgateway metric push: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}

export async function runBackup(): Promise<BackupResult> {
  const config = resolveConfig();
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const lockFilePath = path.join(config.backupDir, ".backup.lock");

  try {
    if (!fs.existsSync(config.backupDir)) {
      fs.mkdirSync(config.backupDir, { recursive: true });
    }
  } catch (err: unknown) {
    const dirErr = `Failed to create or access backup directory '${config.backupDir}': ${err instanceof Error ? err.message : String(err)}`;
    console.error(`[Backup Error] ${dirErr}`);
    await pushBackupMetrics(config.pushgatewayUrl, false);
    return { success: false, error: dirErr };
  }

  // Prevent concurrent backup executions
  if (fs.existsSync(lockFilePath)) {
    try {
      const lockStat = fs.statSync(lockFilePath);
      if (Date.now() - lockStat.mtimeMs < 30 * 60 * 1000) {
        const lockErr = `Another backup operation is currently in progress (lock file: ${lockFilePath})`;
        console.error(`[Backup Error] ${lockErr}`);
        await pushBackupMetrics(config.pushgatewayUrl, false);
        return { success: false, error: lockErr };
      } else {
        console.warn(`[Backup Warning] Stale lock detected, removing...`);
        fs.unlinkSync(lockFilePath);
      }
    } catch {
      // ignore
    }
  }

  try {
    fs.writeFileSync(lockFilePath, `${process.pid}\n${timestamp}`, {
      flag: "wx",
    });
  } catch (e: unknown) {
    const lockErr = `Failed to acquire backup lock: ${e instanceof Error ? e.message : String(e)}`;
    console.error(`[Backup Error] ${lockErr}`);
    await pushBackupMetrics(config.pushgatewayUrl, false);
    return { success: false, error: lockErr };
  }

  const dumpFilename = `haihire-db-${config.dbName}-${timestamp}.dump`;
  const sqlFilename = `haihire-db-${config.dbName}-${timestamp}.sql`;
  const minioFilename = `haihire-minio-${timestamp}.tar.gz`;

  const targetDumpPath = path.join(config.backupDir, dumpFilename);
  const targetSqlPath = path.join(config.backupDir, sqlFilename);
  const targetMinioPath = path.join(config.backupDir, minioFilename);

  console.log(
    `[Backup] ========================================================`,
  );
  console.log(
    `[Backup] Starting Enterprise Backup: PostgreSQL & MinIO Object Storage`,
  );
  console.log(`[Backup] Timestamp: ${timestamp}`);
  console.log(`[Backup] Target Directory: ${config.backupDir}`);
  console.log(
    `[Backup] ========================================================`,
  );

  let offsiteStatus: "success" | "failed" | "skipped" = "skipped";
  let offsiteManifestKey: string | undefined;

  try {
    // Step 1: Health / Pre-flight check on containers
    console.log(
      `[Backup:Pre-flight] Verifying PostgreSQL container '${config.postgresContainer}'...`,
    );
    try {
      const psOutput = dockerExecFile(
        [
          "ps",
          "--filter",
          `name=^/${config.postgresContainer}$`,
          "--filter",
          "status=running",
          "--format",
          "{{.Names}}",
        ],
        { stdio: "pipe", encoding: "utf-8" },
      ).trim();
      if (!psOutput || psOutput !== config.postgresContainer) {
        throw new Error(
          `Container '${config.postgresContainer}' is not running.`,
        );
      }
    } catch (err: unknown) {
      throw new Error(
        `PostgreSQL pre-flight failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    }

    console.log(
      `[Backup:Pre-flight] Verifying MinIO container '${config.minioContainer}'...`,
    );
    try {
      const minioPsOutput = dockerExecFile(
        [
          "ps",
          "--filter",
          `name=^/${config.minioContainer}$`,
          "--filter",
          "status=running",
          "--format",
          "{{.Names}}",
        ],
        { stdio: "pipe", encoding: "utf-8" },
      ).trim();
      if (!minioPsOutput || minioPsOutput !== config.minioContainer) {
        throw new Error(`Container '${config.minioContainer}' is not running.`);
      }
    } catch (err: unknown) {
      throw new Error(
        `MinIO pre-flight failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    }

    // Step 2: PostgreSQL Dump
    console.log(
      `[Backup:Postgres] Dumping PostgreSQL custom archive (-F c) inside container...`,
    );
    const containerTmpDump = `/tmp/${dumpFilename}`;
    const containerTmpSql = `/tmp/${sqlFilename}`;

    dockerExecFile(
      [
        "exec",
        "-i",
        config.postgresContainer,
        "pg_dump",
        "-U",
        config.dbUser,
        "-d",
        config.dbName,
        "-F",
        "c",
        "-f",
        containerTmpDump,
      ],
      { stdio: "inherit" },
    );

    console.log(
      `[Backup:Postgres] Dumping PostgreSQL plain text SQL (-F p) inside container...`,
    );
    dockerExecFile(
      [
        "exec",
        "-i",
        config.postgresContainer,
        "pg_dump",
        "-U",
        config.dbUser,
        "-d",
        config.dbName,
        "-f",
        containerTmpSql,
      ],
      { stdio: "inherit" },
    );

    console.log(
      `[Backup:Postgres] Copying database dumps from container to host...`,
    );
    dockerExecFile(
      ["cp", `${config.postgresContainer}:${containerTmpDump}`, targetDumpPath],
      { stdio: "pipe" },
    );
    dockerExecFile(
      ["cp", `${config.postgresContainer}:${containerTmpSql}`, targetSqlPath],
      { stdio: "pipe" },
    );
    dockerExecFile(
      [
        "exec",
        "-i",
        config.postgresContainer,
        "rm",
        "-f",
        containerTmpDump,
        containerTmpSql,
      ],
      { stdio: "pipe" },
    );

    const dumpStats = fs.statSync(targetDumpPath);
    const sqlStats = fs.statSync(targetSqlPath);
    console.log(
      `[Backup:Postgres] Custom dump: ${dumpFilename} (${(dumpStats.size / 1024).toFixed(2)} KB)`,
    );
    console.log(
      `[Backup:Postgres] Plain SQL dump: ${sqlFilename} (${(sqlStats.size / 1024).toFixed(2)} KB)`,
    );

    // Step 3: Silo / MinIO Object Storage Backup (host-side gzip stream via docker cp)
    console.log(
      `[Backup:MinIO] Archiving object storage (/data) via docker cp...`,
    );
    await archiveContainerDirectoryToTarGz(
      config.minioContainer,
      "/data",
      targetMinioPath,
    );

    const minioStats = fs.statSync(targetMinioPath);
    console.log(
      `[Backup:MinIO] Storage archive: ${minioFilename} (${(minioStats.size / 1024).toFixed(2)} KB)`,
    );

    // Step 4: Verify Integrity via pg_restore -l
    console.log(
      `[Backup:Integrity] Verifying dump TOC integrity via pg_restore -l...`,
    );
    const tempContainerVerifyFile = `/tmp/verify_${dumpFilename}`;
    dockerExecFile(
      [
        "cp",
        targetDumpPath,
        `${config.postgresContainer}:${tempContainerVerifyFile}`,
      ],
      { stdio: "pipe" },
    );

    try {
      const tocOutput = dockerExecFile(
        [
          "exec",
          "-i",
          config.postgresContainer,
          "pg_restore",
          "-l",
          tempContainerVerifyFile,
        ],
        { encoding: "utf-8" },
      );
      if (!tocOutput || !tocOutput.includes("TOC Entries")) {
        throw new Error("pg_restore -l output missing valid TOC entries.");
      }
      console.log(
        `[Backup:Integrity] pg_restore -l validation PASSED. TOC validated.`,
      );
    } finally {
      dockerExecFile(
        [
          "exec",
          "-i",
          config.postgresContainer,
          "rm",
          "-f",
          tempContainerVerifyFile,
        ],
        { stdio: "pipe" },
      );
    }

    // Step 5: Optional Live Automated Restore Drill
    let restoreDrillPassed: boolean | undefined;
    if (config.restoreDrill) {
      console.log(
        `[Backup:RestoreDrill] Executing live restore drill into test database 'haihire_restore_drill'...`,
      );
      const drillDb = "haihire_restore_drill";
      const drillContainerFile = `/tmp/drill_${dumpFilename}`;
      dockerExecFile(
        [
          "cp",
          targetDumpPath,
          `${config.postgresContainer}:${drillContainerFile}`,
        ],
        { stdio: "pipe" },
      );

      try {
        dockerExecFile(
          [
            "exec",
            "-i",
            config.postgresContainer,
            "psql",
            "-U",
            config.dbUser,
            "-d",
            "postgres",
            "-c",
            `DROP DATABASE IF EXISTS ${drillDb}`,
          ],
          { stdio: "pipe" },
        );
        dockerExecFile(
          [
            "exec",
            "-i",
            config.postgresContainer,
            "psql",
            "-U",
            config.dbUser,
            "-d",
            "postgres",
            "-c",
            `CREATE DATABASE ${drillDb} OWNER ${config.dbUser}`,
          ],
          { stdio: "pipe" },
        );

        dockerExecFile(
          [
            "exec",
            "-i",
            config.postgresContainer,
            "pg_restore",
            "-U",
            config.dbUser,
            "-d",
            drillDb,
            "--no-owner",
            "--no-acl",
            drillContainerFile,
          ],
          { stdio: "inherit" },
        );

        const userCountOut = dockerExecFile(
          [
            "exec",
            "-i",
            config.postgresContainer,
            "psql",
            "-U",
            config.dbUser,
            "-d",
            drillDb,
            "-t",
          ],
          { input: 'SELECT count(*) FROM "user";\n', encoding: "utf-8" },
        ).trim();

        const userCount = parseInt(userCountOut, 10);
        if (isNaN(userCount) || userCount < 0) {
          throw new Error(
            `Data validation failed: unexpected user count '${userCountOut}'`,
          );
        }
        console.log(
          `[Backup:RestoreDrill] Validation query successful: Restored User count = ${userCount}`,
        );
        restoreDrillPassed = true;
      } catch (drillErr: unknown) {
        console.error(
          `[Backup:RestoreDrill ERROR] Live restore drill FAILED! Keeping dump files for forensic review:`,
          drillErr,
        );
        throw drillErr;
      } finally {
        try {
          dockerExecFile(
            [
              "exec",
              "-i",
              config.postgresContainer,
              "psql",
              "-U",
              config.dbUser,
              "-d",
              "postgres",
              "-c",
              `DROP DATABASE IF EXISTS ${drillDb}`,
            ],
            { stdio: "pipe" },
          );
        } catch {
          // Best-effort cleanup of drill database
        }
        try {
          dockerExecFile(
            [
              "exec",
              "-i",
              config.postgresContainer,
              "rm",
              "-f",
              drillContainerFile,
            ],
            { stdio: "pipe" },
          );
        } catch {
          // Best-effort cleanup of temp dump
        }
      }
    } else {
      console.log(
        `[Backup:RestoreDrill] Skipped (BACKUP_RESTORE_DRILL=false).`,
      );
    }

    // Step 5b: Prune Old Local Backups (independent of remote upload/prune outcome)
    pruneOldBackups(config.backupDir, config.retentionDays);

    // Step 6: Optional Off-site S3-Compatible Upload & Remote Retention
    if (config.offsite) {
      offsiteStatus = "failed";
      console.log(
        `[Backup:Offsite] Uploading .dump, MinIO archive, and manifest to s3://${config.offsite.bucket}/${config.offsite.prefix}/${timestamp}/ (encrypted=${Boolean(config.offsite.encryptionKey)})...`,
      );
      const uploadRes = await uploadBackupsOffsite({
        config: config.offsite,
        timestamp,
        dbName: config.dbName,
        dumpPath: targetDumpPath,
        minioPath: targetMinioPath,
      });
      offsiteManifestKey = uploadRes.manifestKey;
      console.log(
        `[Backup:Offsite] Uploaded ${uploadRes.uploadedKeys.length} object(s). Manifest: ${uploadRes.manifestKey}`,
      );

      const pruneRes = await pruneOffsiteBackups(config.offsite);
      console.log(
        `[Backup:Offsite] Retention prune complete (retentionDays=${config.offsite.retentionDays}, deleted=${pruneRes.deletedCount}).`,
      );
      offsiteStatus = "success";
    } else {
      console.log(
        `[Backup:Offsite] Skipped (BACKUP_S3_BUCKET not configured).`,
      );
    }

    await pushBackupMetrics(config.pushgatewayUrl, true, offsiteStatus);

    console.log(
      `[Backup] ========================================================`,
    );
    console.log(`[Backup] Backup Completed Successfully!`);
    console.log(`[Backup] PostgreSQL Dump: ${targetDumpPath}`);
    console.log(`[Backup] PostgreSQL SQL:  ${targetSqlPath}`);
    console.log(`[Backup] MinIO Archive:   ${targetMinioPath}`);
    if (offsiteManifestKey) {
      console.log(`[Backup] Off-site Manifest: ${offsiteManifestKey}`);
    }
    console.log(
      `[Backup] ========================================================`,
    );

    return {
      success: true,
      backupFile: targetDumpPath,
      backupSqlFile: targetSqlPath,
      minioBackupFile: targetMinioPath,
      restoreDrillSuccess: restoreDrillPassed,
      ...(offsiteStatus === "success"
        ? { offsiteSuccess: true, offsiteManifestKey }
        : {}),
    };
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    console.error(`[Backup] Backup pipeline terminated with error:`, errorMsg);
    await pushBackupMetrics(config.pushgatewayUrl, false, offsiteStatus);
    return {
      success: false,
      ...(offsiteStatus === "failed" ? { offsiteSuccess: false } : {}),
      error: errorMsg,
    };
  } finally {
    if (fs.existsSync(lockFilePath)) {
      try {
        fs.unlinkSync(lockFilePath);
      } catch {
        // ignore
      }
    }
  }
}

function pruneOldBackups(backupDir: string, retentionDays: number) {
  const cutoff = Date.now() - retentionDays * 24 * 60 * 60 * 1000;
  const files = fs.readdirSync(backupDir);

  for (const file of files) {
    if (!file.startsWith("haihire-db-") && !file.startsWith("haihire-minio-")) {
      continue;
    }
    if (
      !file.endsWith(".sql") &&
      !file.endsWith(".dump") &&
      !file.endsWith(".tar.gz")
    ) {
      continue;
    }

    const filePath = path.join(backupDir, file);
    try {
      const stats = fs.statSync(filePath);
      if (stats.mtimeMs < cutoff) {
        console.log(`[Backup Retention] Removing expired backup: ${file}`);
        fs.unlinkSync(filePath);
      }
    } catch {
      // ignore
    }
  }
}

if (process.argv[1]?.endsWith("backup-production.ts")) {
  runBackup().then((res) => {
    if (!res.success) process.exit(1);
  });
}
