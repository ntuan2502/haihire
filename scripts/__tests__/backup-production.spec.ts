import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { loadEnvFileIfExists, resolveConfig } from "../backup-production.ts";

describe("backup-production env resolution", () => {
  const tempDirs: string[] = [];

  function makeTempDir(): string {
    const dir = mkdtempSync(join(tmpdir(), "haihire-backup-test-"));
    tempDirs.push(dir);
    return dir;
  }

  afterEach(() => {
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop();
      if (dir) rmSync(dir, { recursive: true, force: true });
    }
  });

  it("prefers .env.production when present and applies production defaults", () => {
    const dir = makeTempDir();
    writeFileSync(
      join(dir, ".env.production"),
      [
        'POSTGRES_USER="prod_custom"',
        'PUSHGATEWAY_URL="http://127.0.0.1:9091/"',
        "BACKUP_RETENTION_DAYS=30",
      ].join("\n"),
    );
    writeFileSync(join(dir, ".env"), 'POSTGRES_USER="dev_ignored"\n');

    const targetEnv: Record<string, string | undefined> = {};
    const cfg = resolveConfig(dir, targetEnv);

    expect(cfg.dbUser).toBe("prod_custom");
    expect(cfg.dbName).toBe("haihire_production");
    expect(cfg.postgresContainer).toBe("haihire-prod-postgres");
    expect(cfg.minioContainer).toBe("haihire-prod-minio");
    expect(cfg.retentionDays).toBe(30);
    expect(cfg.pushgatewayUrl).toBe("http://127.0.0.1:9091");
  });

  it("falls back to .env when .env.production is absent and NODE_ENV is not production", () => {
    const dir = makeTempDir();
    writeFileSync(
      join(dir, ".env"),
      [
        "POSTGRES_USER=local_user",
        'POSTGRES_DB="local_db"',
        "BACKUP_RESTORE_DRILL=false",
      ].join("\r\n"),
    );

    const targetEnv: Record<string, string | undefined> = {
      NODE_ENV: "development",
    };
    const cfg = resolveConfig(dir, targetEnv);

    expect(cfg.dbUser).toBe("local_user");
    expect(cfg.dbName).toBe("local_db");
    expect(cfg.postgresContainer).toBe("haihire-postgres");
    expect(cfg.minioContainer).toBe("haihire-minio");
    expect(cfg.restoreDrill).toBe(false);
  });

  it("does not fall back to .env when NODE_ENV=production and .env.production is missing", () => {
    const dir = makeTempDir();
    writeFileSync(join(dir, ".env"), "POSTGRES_USER=dev_leak\n");

    const targetEnv: Record<string, string | undefined> = {
      NODE_ENV: "production",
    };
    const cfg = resolveConfig(dir, targetEnv);

    expect(cfg.dbUser).toBe("haihire_prod");
    expect(cfg.dbName).toBe("haihire_production");
    expect(cfg.postgresContainer).toBe("haihire-prod-postgres");
  });

  it("does not overwrite existing environment variables in loadEnvFileIfExists", () => {
    const dir = makeTempDir();
    const envPath = join(dir, ".env");
    writeFileSync(
      envPath,
      "POSTGRES_USER=from_file\nPOSTGRES_DB=db_from_file\n",
    );

    const targetEnv: Record<string, string | undefined> = {
      POSTGRES_USER: "already_set",
    };
    loadEnvFileIfExists(envPath, targetEnv);

    expect(targetEnv.POSTGRES_USER).toBe("already_set");
    expect(targetEnv.POSTGRES_DB).toBe("db_from_file");
  });

  it("rejects non-positive or non-integer BACKUP_RETENTION_DAYS before running backup", () => {
    const dir = makeTempDir();
    writeFileSync(join(dir, ".env"), "BACKUP_RETENTION_DAYS=-1\n");

    expect(() => resolveConfig(dir, {})).toThrow(
      /Invalid BACKUP_RETENTION_DAYS/,
    );
    expect(() => resolveConfig(dir, { BACKUP_RETENTION_DAYS: "0" })).toThrow(
      /Invalid BACKUP_RETENTION_DAYS/,
    );
    expect(() => resolveConfig(dir, { BACKUP_RETENTION_DAYS: "abc" })).toThrow(
      /Invalid BACKUP_RETENTION_DAYS/,
    );
  });
});
