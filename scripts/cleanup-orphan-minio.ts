import dotenv from "dotenv";
import path from "node:path";
import {
  cleanupOrphans,
  extractObjectNameFromUrl,
  type CleanupOptions,
  type CleanupReport,
} from "../apps/api/src/common/orphan-cleanup";
import {
  createS3Client,
  type S3Client,
} from "../apps/api/src/common/s3-client";

dotenv.config({ path: path.resolve(process.cwd(), ".env") });
dotenv.config();

export {
  cleanupOrphans,
  extractObjectNameFromUrl,
  type CleanupOptions,
  type CleanupReport,
};

/**
 * Pushes MinIO orphan cleanup metrics to Prometheus Pushgateway.
 * Non-throwing: network issues or missing Pushgateway will NOT fail the cron.
 */
export async function pushMetrics(report: CleanupReport): Promise<void> {
  const url = process.env.PUSHGATEWAY_URL;
  if (!url) {
    console.log("[INFO] PUSHGATEWAY_URL not set, skipping metrics push");
    return;
  }

  const timestamp = Math.floor(Date.now() / 1000);
  const isSuccess = 1;

  const metrics = [
    "# HELP minio_orphan_cleanup_scanned_total Total MinIO objects scanned",
    "# TYPE minio_orphan_cleanup_scanned_total gauge",
    `minio_orphan_cleanup_scanned_total ${report.scannedCount}`,
    "",
    "# HELP minio_orphan_cleanup_orphans_found_total Total orphan objects found",
    "# TYPE minio_orphan_cleanup_orphans_found_total gauge",
    `minio_orphan_cleanup_orphans_found_total ${report.orphanCount}`,
    "",
    "# HELP minio_orphan_cleanup_preserved_total Orphan objects preserved (in grace period)",
    "# TYPE minio_orphan_cleanup_preserved_total gauge",
    `minio_orphan_cleanup_preserved_total ${report.preservedGraceCount}`,
    "",
    "# HELP minio_orphan_cleanup_deleted_total Orphan objects deleted",
    "# TYPE minio_orphan_cleanup_deleted_total gauge",
    `minio_orphan_cleanup_deleted_total ${report.deletedCount}`,
    "",
    "# HELP minio_orphan_cleanup_bytes_freed_total Bytes freed by cleanup",
    "# TYPE minio_orphan_cleanup_bytes_freed_total gauge",
    `minio_orphan_cleanup_bytes_freed_total ${report.bytesFreed}`,
    "",
    "# HELP minio_orphan_cleanup_last_run_timestamp_seconds Last run timestamp",
    "# TYPE minio_orphan_cleanup_last_run_timestamp_seconds gauge",
    `minio_orphan_cleanup_last_run_timestamp_seconds ${timestamp}`,
    "",
    "# HELP minio_orphan_cleanup_success Run status (1=success, 0=failure)",
    "# TYPE minio_orphan_cleanup_success gauge",
    `minio_orphan_cleanup_success ${isSuccess}`,
    "",
  ].join("\n");

  const pushUrl = `${url.replace(/\/+$/, "")}/metrics/job/minio_orphan_cleanup`;

  try {
    const response = await fetch(pushUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain" },
      body: metrics,
    });

    if (!response.ok) {
      console.error(
        `[ERROR] Pushgateway returned ${response.status}: ${await response.text()}`,
      );
      // Non-throwing: cron still completes normally
    } else {
      console.log(`[SUCCESS] Metrics pushed to ${pushUrl}`);
    }
  } catch (err) {
    // Non-throwing: if Pushgateway is down, cron still exits 0
    console.error(
      `[ERROR] Failed to push metrics to Pushgateway: ${(err as Error).message}`,
    );
  }
}

/**
 * Pushes failure status (minio_orphan_cleanup_success 0) to Pushgateway when script fails.
 */
export async function pushFailureMetric(): Promise<void> {
  const url = process.env.PUSHGATEWAY_URL;
  if (!url) return;

  const failUrl = `${url.replace(/\/+$/, "")}/metrics/job/minio_orphan_cleanup`;
  try {
    await fetch(failUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain" },
      body: [
        "# HELP minio_orphan_cleanup_success Run status (1=success, 0=failure)",
        "# TYPE minio_orphan_cleanup_success gauge",
        "minio_orphan_cleanup_success 0",
        "",
      ].join("\n"),
    });
  } catch {
    // ignore
  }
}

export function parseThresholdDays(argv: string[] = process.argv): number {
  const thresholdArgs = argv.filter(
    (arg) => arg === "--threshold-days" || arg.startsWith("--threshold-days="),
  );
  if (thresholdArgs.length === 0) {
    return 30;
  }
  const thresholdArg = thresholdArgs[thresholdArgs.length - 1];
  if (!thresholdArg.startsWith("--threshold-days=")) {
    throw new Error(
      `Invalid argument '${thresholdArg}'. Expected --threshold-days=<non-negative integer>.`,
    );
  }
  const rawValue = thresholdArg.slice("--threshold-days=".length).trim();
  if (!/^\d+$/.test(rawValue)) {
    throw new Error(
      `Invalid --threshold-days value '${rawValue}'. Must be a non-negative integer.`,
    );
  }
  const parsed = Number.parseInt(rawValue, 10);
  if (!Number.isSafeInteger(parsed) || parsed < 0) {
    throw new Error(
      `Invalid --threshold-days value '${rawValue}'. Must be a safe non-negative integer.`,
    );
  }
  return parsed;
}

export function createConfiguredMinioClient(
  envMap: Record<string, string | undefined> = process.env,
): S3Client {
  const accessKey = envMap.MINIO_ACCESS_KEY?.trim();
  const secretKey = envMap.MINIO_SECRET_KEY?.trim();
  if (!accessKey || !secretKey) {
    throw new Error(
      "MinIO credentials missing: MINIO_ACCESS_KEY and MINIO_SECRET_KEY environment variables are required.",
    );
  }

  const rawPort = (envMap.MINIO_PORT ?? "9000").trim();
  if (!/^\d+$/.test(rawPort)) {
    throw new Error(`Invalid MINIO_PORT '${rawPort}'. Must be an integer.`);
  }
  const port = Number.parseInt(rawPort, 10);
  if (port < 1 || port > 65535) {
    throw new Error(`Invalid MINIO_PORT ${port}. Must be between 1 and 65535.`);
  }

  return createS3Client({
    endPoint: envMap.MINIO_ENDPOINT?.trim() || "localhost",
    port,
    useSSL: envMap.MINIO_USE_SSL === "true",
    accessKey,
    secretKey,
  });
}

export function parseCliArgs(argv: string[] = process.argv): {
  dryRun: boolean;
  thresholdDays: number;
} {
  let dryRun = false;
  for (const arg of argv.slice(2)) {
    if (arg === "--dry-run") {
      dryRun = true;
    } else if (arg.startsWith("--threshold-days=")) {
      // Validated below by parseThresholdDays
    } else {
      throw new Error(
        `Unknown CLI argument '${arg}'. Allowed options: --dry-run, --threshold-days=<non-negative integer>.`,
      );
    }
  }
  const thresholdDays = parseThresholdDays(argv);
  if (!dryRun && thresholdDays === 0) {
    throw new Error(
      "Live cleanup requires --threshold-days of at least 1. Use --dry-run to inspect zero-day candidates.",
    );
  }
  return {
    dryRun,
    thresholdDays,
  };
}

export async function runCli(
  argv: string[] = process.argv,
  overrides?: {
    env?: NodeJS.ProcessEnv;
    minioClient?: S3Client;
    dbClient?: unknown;
  },
): Promise<void> {
  try {
    const { dryRun: isDryRun, thresholdDays } = parseCliArgs(argv);
    if (!isDryRun && thresholdDays === 0) {
      throw new Error(
        "Live cleanup requires --threshold-days of at least 1. Use --dry-run to inspect zero-day candidates.",
      );
    }

    const activeEnv = overrides?.env ?? process.env;
    const bucketName = activeEnv.MINIO_BUCKET_NAME || "haihire-resumes";

    console.log(
      "==================================================================",
    );
    console.log(
      "       HAIHIRE ENTERPRISE ATS: MINIO ORPHAN CLEANUP CRON          ",
    );
    console.log(
      "==================================================================",
    );
    console.log(
      `Execution Mode:       ${isDryRun ? "DRY-RUN (Safe Simulation - No Deletions)" : "LIVE DELETION"}`,
    );
    console.log(`Age Threshold:        ${thresholdDays} days`);
    console.log(`Target Bucket:        ${bucketName}`);
    console.log(
      "------------------------------------------------------------------",
    );

    const minioClient =
      overrides?.minioClient ?? createConfiguredMinioClient(activeEnv);
    const report = await cleanupOrphans({
      dryRun: isDryRun,
      thresholdDays,
      bucketName,
      minioClient,
      ...(overrides?.dbClient !== undefined
        ? { dbClient: overrides.dbClient }
        : {}),
    });

    console.log(`Total Objects Scanned:     ${report.scannedCount}`);
    console.log(`Active DB References:      ${report.dbRefCount}`);
    console.log(`Orphan Objects Found:      ${report.orphanCount}`);
    console.log(
      `  - Preserved (< ${thresholdDays}d):     ${report.preservedGraceCount}`,
    );
    console.log(
      `  - ${isDryRun ? "Eligible for Deletion" : "Deleted"}:      ${report.deletedCount}`,
    );
    console.log(
      `Storage Space Freed:       ${(report.bytesFreed / (1024 * 1024)).toFixed(2)} MB (${report.bytesFreed} bytes)`,
    );
    console.log(
      "==================================================================",
    );

    if (report.deletedFiles.length > 0) {
      console.log(
        `\nFiles ${isDryRun ? "identified for deletion" : "deleted"}:`,
      );
      report.deletedFiles
        .slice(0, 20)
        .forEach((f, i) => console.log(`  ${i + 1}. ${f}`));
      if (report.deletedFiles.length > 20) {
        console.log(`  ... and ${report.deletedFiles.length - 20} more files.`);
      }
    }

    const failedDeletions = report.failedDeletions ?? [];
    if (failedDeletions.length > 0) {
      console.error(
        `\nFiles that failed to delete (${failedDeletions.length}; completed deletions: ${report.deletedCount}):`,
      );
      failedDeletions
        .slice(0, 20)
        .forEach((f, i) => console.error(`  ${i + 1}. ${f.file}: ${f.reason}`));
      if (failedDeletions.length > 20) {
        console.error(
          `  ... and ${failedDeletions.length - 20} more failures.`,
        );
      }
      throw new Error(
        `Partial deletion failure: ${failedDeletions.length} object(s) failed to delete while ${report.deletedCount} deletion(s) completed.`,
      );
    }

    await pushMetrics(report);
    console.log("\n[SUCCESS] MinIO orphan cleanup finished successfully.");
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`\n[ERROR] MinIO orphan cleanup failed: ${msg}`);
    await pushFailureMetric();
    process.exit(1);
  }
}

// Auto-run if executed as script (supports tsx TypeScript and compiled ESM .mjs bundle)
const entryPath = process.argv[1]?.replace(/\\/g, "/");
if (
  entryPath &&
  (entryPath.endsWith("cleanup-orphan-minio.ts") ||
    entryPath.endsWith("cleanup-orphan-minio.mjs"))
) {
  runCli();
}
