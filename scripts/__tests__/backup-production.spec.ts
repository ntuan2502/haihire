import { EventEmitter } from "node:events";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PassThrough } from "node:stream";
import { gunzipSync } from "node:zlib";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  archiveContainerDirectoryToTarGz,
  loadEnvFileIfExists,
  resolveConfig,
} from "../backup-production.ts";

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

  it("resolves off-site backup config when BACKUP_S3_BUCKET is set and rejects missing credentials", () => {
    const dir = makeTempDir();
    writeFileSync(
      join(dir, ".env.production"),
      [
        "BACKUP_S3_BUCKET=haihire-offsite",
        "BACKUP_S3_ENDPOINT=https://acct.r2.cloudflarestorage.com",
        "BACKUP_S3_ACCESS_KEY_ID=ak",
        "BACKUP_S3_SECRET_ACCESS_KEY=sk",
        "BACKUP_S3_RETENTION_DAYS=45",
      ].join("\n"),
    );

    const cfg = resolveConfig(dir, {});
    expect(cfg.offsite?.bucket).toBe("haihire-offsite");
    expect(cfg.offsite?.retentionDays).toBe(45);
    expect(cfg.offsite?.region).toBe("auto");

    const badDir = makeTempDir();
    writeFileSync(join(badDir, ".env.production"), "BACKUP_S3_BUCKET=only\n");
    expect(() => resolveConfig(badDir, {})).toThrow(/BACKUP_S3_ACCESS_KEY_ID/);
  });

  it("supports explicit BACKUP_ENV_FILE=.env.staging with staging defaults", () => {
    const dir = makeTempDir();
    writeFileSync(
      join(dir, ".env.staging"),
      [
        "BACKUP_S3_BUCKET=haihire-staging-bucket",
        "BACKUP_S3_ACCESS_KEY_ID=ak",
        "BACKUP_S3_SECRET_ACCESS_KEY=sk",
        "BACKUP_S3_PREFIX=haihire-backups-staging",
      ].join("\n"),
    );

    const cfg = resolveConfig(dir, { BACKUP_ENV_FILE: ".env.staging" });
    expect(cfg.dbUser).toBe("haihire_staging");
    expect(cfg.dbName).toBe("haihire_staging");
    expect(cfg.postgresContainer).toBe("haihire-staging-postgres");
    expect(cfg.minioContainer).toBe("haihire-staging-minio");
    expect(cfg.offsite?.prefix).toBe("haihire-backups-staging");

    expect(() =>
      resolveConfig(dir, { BACKUP_ENV_FILE: ".env.missing" }),
    ).toThrow(/not found/);
  });

  it("reads NODE_ENV from BACKUP_ENV_FILE when selecting production defaults", () => {
    const dir = makeTempDir();
    writeFileSync(join(dir, "custom.env"), "NODE_ENV=production\n");

    const cfg = resolveConfig(dir, { BACKUP_ENV_FILE: "custom.env" });
    expect(cfg.dbUser).toBe("haihire_prod");
    expect(cfg.dbName).toBe("haihire_production");
    expect(cfg.postgresContainer).toBe("haihire-prod-postgres");
    expect(cfg.minioContainer).toBe("haihire-prod-minio");
  });
});

describe("archiveContainerDirectoryToTarGz", () => {
  const tempDirs: string[] = [];

  function makeTempDir(): string {
    const dir = mkdtempSync(join(tmpdir(), "haihire-backup-archive-test-"));
    tempDirs.push(dir);
    return dir;
  }

  afterEach(() => {
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop();
      if (dir) rmSync(dir, { recursive: true, force: true });
    }
  });

  it("streams docker cp stdout through gzip without invoking tar inside container", async () => {
    const dir = makeTempDir();
    const archivePath = join(dir, "storage.tar.gz");
    const payload = Buffer.from("tar-stream-payload-for-silo-data");

    const spawnMock = vi.fn(() => {
      const proc = new EventEmitter() as EventEmitter & {
        stdout: PassThrough;
        stderr: PassThrough;
      };
      proc.stdout = new PassThrough();
      proc.stderr = new PassThrough();
      queueMicrotask(() => {
        proc.stdout.end(payload);
        proc.stderr.end();
        proc.emit("close", 0);
      });
      return proc;
    });

    await archiveContainerDirectoryToTarGz(
      "haihire-prod-minio",
      "/data",
      archivePath,
      spawnMock as never,
    );

    expect(spawnMock).toHaveBeenCalledWith(
      "docker",
      ["cp", "haihire-prod-minio:/data/.", "-"],
      { stdio: ["ignore", "pipe", "pipe"] },
    );
    expect(existsSync(archivePath)).toBe(true);
    expect(gunzipSync(readFileSync(archivePath))).toEqual(payload);
  });

  it("cleans up partial archive and rejects when docker cp exits non-zero", async () => {
    const dir = makeTempDir();
    const archivePath = join(dir, "failed-storage.tar.gz");

    const spawnMock = vi.fn(() => {
      const proc = new EventEmitter() as EventEmitter & {
        stdout: PassThrough;
        stderr: PassThrough;
      };
      proc.stdout = new PassThrough();
      proc.stderr = new PassThrough();
      queueMicrotask(() => {
        proc.stderr.end("No such container: haihire-prod-minio");
        proc.stdout.end(Buffer.from("partial"));
        proc.emit("close", 1);
      });
      return proc;
    });

    await expect(
      archiveContainerDirectoryToTarGz(
        "haihire-prod-minio",
        "/data",
        archivePath,
        spawnMock as never,
      ),
    ).rejects.toThrow(
      /docker cp exited with code 1: No such container: haihire-prod-minio/,
    );
    expect(existsSync(archivePath)).toBe(false);
  });

  it("settles write stream before removing archive when docker cp emits an async spawn error", async () => {
    const dir = makeTempDir();
    const archivePath = join(dir, "spawn-err-storage.tar.gz");

    const spawnMock = vi.fn(() => {
      const proc = new EventEmitter() as EventEmitter & {
        stdout: PassThrough;
        stderr: PassThrough;
      };
      proc.stdout = new PassThrough();
      proc.stderr = new PassThrough();
      queueMicrotask(() => {
        proc.emit("error", new Error("spawn docker ENOENT"));
      });
      return proc;
    });

    await expect(
      archiveContainerDirectoryToTarGz(
        "haihire-prod-minio",
        "/data",
        archivePath,
        spawnMock as never,
      ),
    ).rejects.toThrow(/spawn docker ENOENT/);
    // Allow any microtask/IO tick after promise settlement and confirm file stays absent
    await new Promise((r) => setTimeout(r, 20));
    expect(existsSync(archivePath)).toBe(false);
  });
});
