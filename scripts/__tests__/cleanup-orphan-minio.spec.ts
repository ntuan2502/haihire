import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  cleanupOrphans,
  pushMetrics,
  pushFailureMetric,
  parseCliArgs,
  parseThresholdDays,
  createConfiguredMinioClient,
  runCli,
  type CleanupReport,
} from "../cleanup-orphan-minio.ts";

describe("MinIO Orphan Cleanup Pushgateway Metrics", () => {
  const originalEnv = { ...process.env };

  const mockReport: CleanupReport = {
    scannedCount: 150,
    dbRefCount: 120,
    orphanCount: 30,
    preservedGraceCount: 10,
    deletedCount: 20,
    bytesFreed: 52428800, // 50 MB
    deletedFiles: [
      "tenants/org-1/resumes/orphan1.pdf",
      "tenants/org-2/resumes/orphan2.pdf",
    ],
  };

  beforeEach(() => {
    vi.restoreAllMocks();
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
    vi.restoreAllMocks();
  });

  // Test Case 1: Push metrics with valid report calls fetch with correct URL, method, and headers
  it("Test 1: push metrics with valid report calls fetch with expected URL and headers", async () => {
    process.env.PUSHGATEWAY_URL = "http://pushgateway:9091";

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => "OK",
    } as Response);

    await pushMetrics(mockReport);

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy).toHaveBeenCalledWith(
      "http://pushgateway:9091/metrics/job/minio_orphan_cleanup",
      expect.objectContaining({
        method: "POST",
        headers: { "Content-Type": "text/plain" },
      }),
    );
  });

  // Test Case 2: Body contains all 7 metric names and exact values from report
  it("Test 2: metrics body contains all 7 required metric names and exact report values", async () => {
    process.env.PUSHGATEWAY_URL = "http://pushgateway:9091";

    let capturedBody = "";
    vi.spyOn(globalThis, "fetch").mockImplementation(async (_url, init) => {
      capturedBody = init?.body as string;
      return {
        ok: true,
        status: 200,
        text: async () => "OK",
      } as Response;
    });

    await pushMetrics(mockReport);

    expect(capturedBody).toContain("minio_orphan_cleanup_scanned_total 150");
    expect(capturedBody).toContain(
      "minio_orphan_cleanup_orphans_found_total 30",
    );
    expect(capturedBody).toContain("minio_orphan_cleanup_preserved_total 10");
    expect(capturedBody).toContain("minio_orphan_cleanup_deleted_total 20");
    expect(capturedBody).toContain(
      "minio_orphan_cleanup_bytes_freed_total 52428800",
    );
    expect(capturedBody).toContain(
      "minio_orphan_cleanup_last_run_timestamp_seconds ",
    );
    expect(capturedBody).toContain("minio_orphan_cleanup_success 1");

    // Assert HELP and TYPE definitions
    expect(capturedBody).toContain("# HELP minio_orphan_cleanup_scanned_total");
    expect(capturedBody).toContain(
      "# TYPE minio_orphan_cleanup_scanned_total gauge",
    );
    expect(capturedBody).toContain(
      "# HELP minio_orphan_cleanup_orphans_found_total",
    );
    expect(capturedBody).toContain(
      "# TYPE minio_orphan_cleanup_orphans_found_total gauge",
    );
    expect(capturedBody).toContain(
      "# HELP minio_orphan_cleanup_preserved_total",
    );
    expect(capturedBody).toContain(
      "# TYPE minio_orphan_cleanup_preserved_total gauge",
    );
    expect(capturedBody).toContain("# HELP minio_orphan_cleanup_deleted_total");
    expect(capturedBody).toContain(
      "# TYPE minio_orphan_cleanup_deleted_total gauge",
    );
    expect(capturedBody).toContain(
      "# HELP minio_orphan_cleanup_bytes_freed_total",
    );
    expect(capturedBody).toContain(
      "# TYPE minio_orphan_cleanup_bytes_freed_total gauge",
    );
    expect(capturedBody).toContain(
      "# HELP minio_orphan_cleanup_last_run_timestamp_seconds",
    );
    expect(capturedBody).toContain(
      "# TYPE minio_orphan_cleanup_last_run_timestamp_seconds gauge",
    );
    expect(capturedBody).toContain("# HELP minio_orphan_cleanup_success");
    expect(capturedBody).toContain("# TYPE minio_orphan_cleanup_success gauge");
  });

  // Test Case 3: When PUSHGATEWAY_URL is not set -> logs info, skips fetch, does not throw
  it("Test 3: skips metrics push when PUSHGATEWAY_URL is not set", async () => {
    delete process.env.PUSHGATEWAY_URL;

    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const consoleSpy = vi.spyOn(console, "log").mockImplementation(() => {});

    await expect(pushMetrics(mockReport)).resolves.not.toThrow();

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(consoleSpy).toHaveBeenCalledWith(
      expect.stringContaining("PUSHGATEWAY_URL not set, skipping metrics push"),
    );
  });

  // Test Case 4: Fetch returns HTTP 500 -> logs error, non-throwing (cron still finishes)
  it("Test 4: handles HTTP 500 response without throwing", async () => {
    process.env.PUSHGATEWAY_URL = "http://pushgateway:9091";

    vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: false,
      status: 500,
      text: async () => "Internal Server Error",
    } as Response);

    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});

    await expect(pushMetrics(mockReport)).resolves.not.toThrow();

    expect(consoleErrorSpy).toHaveBeenCalledWith(
      expect.stringContaining(
        "Pushgateway returned 500: Internal Server Error",
      ),
    );
  });

  // Test Case 5: Fetch throws network error -> logs error, non-throwing
  it("Test 5: handles fetch network error (connection refused) without throwing", async () => {
    process.env.PUSHGATEWAY_URL = "http://pushgateway:9091";

    vi.spyOn(globalThis, "fetch").mockRejectedValue(
      new Error("ECONNREFUSED 127.0.0.1:9091"),
    );
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});

    await expect(pushMetrics(mockReport)).resolves.not.toThrow();

    expect(consoleErrorSpy).toHaveBeenCalledWith(
      expect.stringContaining(
        "Failed to push metrics to Pushgateway: ECONNREFUSED 127.0.0.1:9091",
      ),
    );
  });

  // Test Case 6: Success metric is set to 1 on successful push
  it("Test 6: pushes minio_orphan_cleanup_success 1 upon successful execution", async () => {
    process.env.PUSHGATEWAY_URL = "http://pushgateway:9091";

    let capturedBody = "";
    vi.spyOn(globalThis, "fetch").mockImplementation(async (_url, init) => {
      capturedBody = init?.body as string;
      return {
        ok: true,
        status: 200,
        text: async () => "OK",
      } as Response;
    });

    await pushMetrics(mockReport);

    expect(capturedBody).toMatch(/minio_orphan_cleanup_success 1/);
  });

  // Test Case 7: pushFailureMetric sends minio_orphan_cleanup_success 0
  it("Test 7: pushFailureMetric sends minio_orphan_cleanup_success 0 to Pushgateway", async () => {
    process.env.PUSHGATEWAY_URL = "http://pushgateway:9091";

    let capturedBody = "";
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async (_url, init) => {
        capturedBody = init?.body as string;
        return {
          ok: true,
          status: 200,
          text: async () => "OK",
        } as Response;
      });

    await pushFailureMetric();

    expect(fetchSpy).toHaveBeenCalledWith(
      "http://pushgateway:9091/metrics/job/minio_orphan_cleanup",
      expect.objectContaining({
        method: "POST",
        headers: { "Content-Type": "text/plain" },
      }),
    );
    expect(capturedBody).toContain("minio_orphan_cleanup_success 0");
  });

  it("Test 8: parseThresholdDays validates integer flags strictly without NaN bypass (C-04)", () => {
    expect(parseThresholdDays(["node", "script.mjs"])).toBe(30);
    expect(
      parseThresholdDays(["node", "script.mjs", "--threshold-days=14"]),
    ).toBe(14);
    expect(
      parseThresholdDays(["node", "script.mjs", "--threshold-days=0"]),
    ).toBe(0);

    for (const badFlag of [
      "--threshold-days=abc",
      "--threshold-days=-5",
      "--threshold-days=7.5",
      "--threshold-days=",
      "--threshold-days",
    ]) {
      expect(() =>
        parseThresholdDays(["node", "script.mjs", badFlag]),
      ).toThrow();
    }
  });

  it("Test 9: createConfiguredMinioClient requires explicit MINIO credentials and valid port without hardcoded secrets (C-04)", () => {
    expect(() =>
      createConfiguredMinioClient({
        MINIO_ENDPOINT: "minio",
        MINIO_PORT: "9000",
      }),
    ).toThrow(/MINIO_ACCESS_KEY and MINIO_SECRET_KEY/);

    expect(() =>
      createConfiguredMinioClient({
        MINIO_ACCESS_KEY: "key",
        MINIO_SECRET_KEY: "secret",
        MINIO_PORT: "not-a-port",
      }),
    ).toThrow(/Invalid MINIO_PORT/);

    const client = createConfiguredMinioClient({
      MINIO_ENDPOINT: "minio",
      MINIO_PORT: "9000",
      MINIO_USE_SSL: "false",
      MINIO_ACCESS_KEY: "explicit-key",
      MINIO_SECRET_KEY: "explicit-secret",
    });
    expect(client).toBeDefined();
  });

  it("Test 10: parseCliArgs rejects unknown options like --dryrun before live cleanup", () => {
    expect(parseCliArgs(["node", "cleanup.mjs"])).toEqual({
      dryRun: false,
      thresholdDays: 30,
    });
    expect(
      parseCliArgs(["node", "cleanup.mjs", "--dry-run", "--threshold-days=7"]),
    ).toEqual({
      dryRun: true,
      thresholdDays: 7,
    });
    expect(() => parseCliArgs(["node", "cleanup.mjs", "--dryrun"])).toThrow(
      /Unknown CLI argument '--dryrun'/,
    );
  });

  it("Test 11: cleanupOrphans executes SELECT set_config('app.bypass_rls', 'on', true) inside $transaction when withSystemRlsBypass is absent", async () => {
    const calls: string[] = [];
    const txDb = {
      $executeRawUnsafe: vi.fn(async (sql: string) => {
        calls.push(sql);
        return 1;
      }),
      candidateDocument: {
        findMany: vi.fn(async () => {
          calls.push("candidateDocument.findMany");
          return [];
        }),
      },
      application: { findMany: vi.fn(async () => []) },
      candidate: { findMany: vi.fn(async () => []) },
      organization: { findMany: vi.fn(async () => []) },
      user: { findMany: vi.fn(async () => []) },
    };
    const dbClient = {
      $transaction: vi.fn(async (fn: (tx: typeof txDb) => Promise<void>) =>
        fn(txDb),
      ),
    };
    const fakeStream = {
      on: vi.fn((event: string, cb: () => void) => {
        if (event === "end") queueMicrotask(cb);
        return fakeStream;
      }),
    };
    const fakeMinio = {
      listObjects: vi.fn(() => fakeStream),
      removeObjects: vi.fn(),
    };

    await cleanupOrphans({
      dryRun: true,
      thresholdDays: 30,
      minioClient: fakeMinio as never,
      dbClient,
    });

    expect(dbClient.$transaction).toHaveBeenCalledTimes(1);
    expect(calls[0]).toContain("app.bypass_rls");
    expect(calls[1]).toBe("candidateDocument.findMany");
  });

  it("Test 12: parseCliArgs rejects --threshold-days=0 in live mode while permitting it with --dry-run", () => {
    expect(() =>
      parseCliArgs(["node", "cleanup.mjs", "--threshold-days=0"]),
    ).toThrow(/Live cleanup requires --threshold-days of at least 1/);

    expect(
      parseCliArgs(["node", "cleanup.mjs", "--dry-run", "--threshold-days=0"]),
    ).toEqual({
      dryRun: true,
      thresholdDays: 0,
    });
  });

  it("Test 13: cleanupOrphans preserves completed deletions alongside failedDeletions and runCli exits 1 on partial failures", async () => {
    const oldDate = new Date(Date.now() - 40 * 24 * 60 * 60 * 1000);
    const makeStream = () => {
      const stream = {
        on: vi.fn((event: string, cb: (...args: unknown[]) => void) => {
          if (event === "data") {
            queueMicrotask(() => {
              cb({
                name: "tenants/org-1/resumes/orphan-ok.pdf",
                size: 1024,
                lastModified: oldDate,
              });
              cb({
                name: "tenants/org-1/resumes/orphan-fail.pdf",
                size: 2048,
                lastModified: oldDate,
              });
            });
          } else if (event === "end") {
            queueMicrotask(() => queueMicrotask(() => cb()));
          }
          return stream;
        }),
      };
      return stream;
    };

    const removeObject = vi
      .fn()
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error("AccessDenied"))
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error("AccessDenied"));

    const fakeMinio = {
      listObjects: vi.fn(() => makeStream()),
      removeObject,
    };
    const dbClient = {
      candidateDocument: { findMany: vi.fn(async () => []) },
      application: { findMany: vi.fn(async () => []) },
      candidate: { findMany: vi.fn(async () => []) },
      organization: { findMany: vi.fn(async () => []) },
      user: { findMany: vi.fn(async () => []) },
    };

    const report = await cleanupOrphans({
      dryRun: false,
      thresholdDays: 30,
      minioClient: fakeMinio as never,
      dbClient,
    });

    expect(report.deletedCount).toBe(1);
    expect(report.deletedFiles).toEqual([
      "tenants/org-1/resumes/orphan-ok.pdf",
    ]);
    expect(report.failedDeletions).toEqual([
      {
        file: "tenants/org-1/resumes/orphan-fail.pdf",
        reason: "AccessDenied",
      },
    ]);

    process.env.PUSHGATEWAY_URL = "http://pushgateway:9091";
    const bodies: string[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (_url, init) => {
      bodies.push(init?.body as string);
      return { ok: true, status: 200, text: async () => "OK" } as Response;
    });
    const exitSpy = vi
      .spyOn(process, "exit")
      .mockImplementation((() => {}) as never);

    await runCli(["node", "cleanup.mjs", "--threshold-days=30"], {
      minioClient: fakeMinio as never,
      dbClient,
    });

    expect(exitSpy).toHaveBeenCalledWith(1);
    expect(
      bodies.some((b) => b.includes("minio_orphan_cleanup_success 0")),
    ).toBe(true);
    expect(
      bodies.some((b) => b.includes("minio_orphan_cleanup_success 1")),
    ).toBe(false);
  });

  it("Test 14: runCli forwards the resolved bucketName from overrides.env to cleanupOrphans", async () => {
    process.env.MINIO_BUCKET_NAME = "prod-resumes";

    const fakeStream = {
      on: vi.fn((event: string, cb: () => void) => {
        if (event === "end") queueMicrotask(cb);
        return fakeStream;
      }),
    };
    const fakeMinio = {
      listObjects: vi.fn(() => fakeStream),
      removeObject: vi.fn(),
    };
    const dbClient = {
      candidateDocument: { findMany: vi.fn(async () => []) },
      application: { findMany: vi.fn(async () => []) },
      candidate: { findMany: vi.fn(async () => []) },
      organization: { findMany: vi.fn(async () => []) },
      user: { findMany: vi.fn(async () => []) },
    };

    await runCli(["node", "cleanup.mjs", "--dry-run", "--threshold-days=0"], {
      env: { MINIO_BUCKET_NAME: "staging-resumes" },
      minioClient: fakeMinio as never,
      dbClient,
    });

    expect(fakeMinio.listObjects).toHaveBeenCalledWith(
      "staging-resumes",
      "",
      true,
    );
  });
});
