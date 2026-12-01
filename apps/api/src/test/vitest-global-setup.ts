import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import {
  assertValidPgIdentifier,
  extractDatabaseName,
  isSafeTestDatabaseName,
} from "./helpers/test-db-url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const API_ROOT = path.resolve(__dirname, "..", "..");
const require = createRequire(import.meta.url);

const OPTIONS_WITH_VALUES = new Set([
  "-r",
  "--reporter",
  "-c",
  "--config",
  "--root",
  "--dir",
  "-m",
  "--mode",
  "--environment",
  "--pool",
  "-t",
  "--testNamePattern",
  "--project",
  "-o",
  "--outputFile",
  "--bail",
  "--maxWorkers",
  "--minWorkers",
  "--teardownTimeout",
  "--testTimeout",
  "--hookTimeout",
]);

function isTargetedUnitOnlyInvocation(): boolean {
  if (process.env.CI === "true") return false;
  if (process.env.VITEST_SKIP_DB_BOOTSTRAP === "true") return true;

  const args = process.argv.slice(2);
  const targets: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (!arg || arg === "vitest" || arg === "run") continue;
    if (arg.startsWith("-")) {
      if (!arg.includes("=") && OPTIONS_WITH_VALUES.has(arg)) {
        i += 1;
      }
      continue;
    }
    targets.push(arg);
  }

  if (targets.length === 0) return false;
  return targets.every((target) => {
    const normalized = target.replace(/\\/g, "/");
    return (
      /\.(spec|test)\.[cm]?tsx?$/.test(normalized) &&
      !normalized.includes("/integration/") &&
      !normalized.includes("tier1-") &&
      !normalized.includes("tier2-") &&
      !normalized.includes(".e2e-spec") &&
      !normalized.includes("test/e2e")
    );
  });
}

export default async function globalSetup() {
  const testDbUrl = process.env.DATABASE_URL?.trim();
  if (!testDbUrl) {
    return;
  }

  const testDbName = assertValidPgIdentifier(extractDatabaseName(testDbUrl));
  if (!isSafeTestDatabaseName(testDbName)) {
    throw new Error(
      `REFUSING vitest globalSetup against non-test database "${testDbName}".`,
    );
  }

  const adminUrl = new URL(testDbUrl);
  adminUrl.pathname = "/postgres";
  adminUrl.search = "";

  const pool = new pg.Pool({
    connectionString: adminUrl.toString(),
    max: 1,
    connectionTimeoutMillis: 2500,
  });

  let reachable = true;
  try {
    const existing = await pool.query<{ exists: number }>(
      "SELECT 1 AS exists FROM pg_database WHERE datname = $1",
      [testDbName],
    );
    if (existing.rowCount === 0) {
      await pool.query(`CREATE DATABASE "${testDbName}"`);
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (!isTargetedUnitOnlyInvocation()) {
      throw new Error(
        `[vitest-global-setup] PostgreSQL unreachable at ${adminUrl.host}: ${msg}`,
        { cause: err },
      );
    }
    console.warn(
      `[vitest-global-setup] PostgreSQL unreachable at ${adminUrl.host} (${msg}); skipping test DB bootstrap for targeted unit run.`,
    );
    reachable = false;
  } finally {
    await pool.end().catch(() => {});
  }

  if (!reachable) {
    return;
  }

  const prismaCliPath = require.resolve("prisma/build/index.js", {
    paths: [API_ROOT],
  });
  execFileSync(
    process.execPath,
    [
      prismaCliPath,
      "migrate",
      "deploy",
      "--schema",
      "src/prisma/schema.prisma",
    ],
    {
      cwd: API_ROOT,
      env: {
        ...process.env,
        DATABASE_URL: testDbUrl,
      },
      stdio: "pipe",
    },
  );
}
