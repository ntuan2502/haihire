import { describe, it, expect, beforeEach, vi } from "vitest";
import { MetricsService, BULLMQ_TRACKED_STATES } from "./metrics.service";
import type { Queue } from "bullmq";
import { Logger } from "@nestjs/common";

describe("MetricsService", () => {
  let service: MetricsService;
  let mockOrphanQueue: Partial<Queue>;
  let mockDlqQueue: Partial<Queue>;
  let mockEmailQueue: Partial<Queue>;

  beforeEach(() => {
    mockOrphanQueue = {
      getJobCounts: vi.fn().mockResolvedValue({
        waiting: 3,
        active: 1,
        completed: 150,
        failed: 0,
        delayed: 2,
        paused: 0,
      }),
    };

    mockDlqQueue = {
      getJobCounts: vi.fn().mockResolvedValue({
        waiting: 12,
        active: 0,
        completed: 5,
        failed: 1,
        delayed: 0,
        paused: 0,
      }),
    };

    mockEmailQueue = {
      getJobCounts: vi.fn().mockResolvedValue({
        waiting: 4,
        active: 2,
        completed: 80,
        failed: 0,
        delayed: 0,
        paused: 0,
      }),
    };

    service = new MetricsService(
      mockOrphanQueue as Queue,
      mockDlqQueue as Queue,
      mockEmailQueue as Queue,
    );
  });

  it("Case 1: Happy path - returns all 18 bullmq_queue_depth lines (3 queues x 6 states) with real counts", async () => {
    const metrics = await service.getMetrics();

    // Verify header annotations
    expect(metrics).toContain(
      "# HELP bullmq_queue_depth Number of jobs in each BullMQ queue state",
    );
    expect(metrics).toContain("# TYPE bullmq_queue_depth gauge");

    // Verify orphan cleanup queue metrics
    expect(metrics).toContain(
      'bullmq_queue_depth{queue="orphan-cleanup-queue",state="waiting"} 3',
    );
    expect(metrics).toContain(
      'bullmq_queue_depth{queue="orphan-cleanup-queue",state="active"} 1',
    );
    expect(metrics).toContain(
      'bullmq_queue_depth{queue="orphan-cleanup-queue",state="completed"} 150',
    );
    expect(metrics).toContain(
      'bullmq_queue_depth{queue="orphan-cleanup-queue",state="failed"} 0',
    );
    expect(metrics).toContain(
      'bullmq_queue_depth{queue="orphan-cleanup-queue",state="delayed"} 2',
    );
    expect(metrics).toContain(
      'bullmq_queue_depth{queue="orphan-cleanup-queue",state="paused"} 0',
    );

    // Verify orphan DLQ metrics
    expect(metrics).toContain(
      'bullmq_queue_depth{queue="orphan-cleanup-dlq",state="waiting"} 12',
    );
    expect(metrics).toContain(
      'bullmq_queue_depth{queue="orphan-cleanup-dlq",state="active"} 0',
    );
    expect(metrics).toContain(
      'bullmq_queue_depth{queue="orphan-cleanup-dlq",state="completed"} 5',
    );
    expect(metrics).toContain(
      'bullmq_queue_depth{queue="orphan-cleanup-dlq",state="failed"} 1',
    );
    expect(metrics).toContain(
      'bullmq_queue_depth{queue="orphan-cleanup-dlq",state="delayed"} 0',
    );
    expect(metrics).toContain(
      'bullmq_queue_depth{queue="orphan-cleanup-dlq",state="paused"} 0',
    );

    // Verify email queue metrics
    expect(metrics).toContain(
      'bullmq_queue_depth{queue="email-queue",state="waiting"} 4',
    );
    expect(metrics).toContain(
      'bullmq_queue_depth{queue="email-queue",state="active"} 2',
    );
    expect(metrics).toContain(
      'bullmq_queue_depth{queue="email-queue",state="completed"} 80',
    );
    expect(metrics).toContain(
      'bullmq_queue_depth{queue="email-queue",state="failed"} 0',
    );
    expect(metrics).toContain(
      'bullmq_queue_depth{queue="email-queue",state="delayed"} 0',
    );
    expect(metrics).toContain(
      'bullmq_queue_depth{queue="email-queue",state="paused"} 0',
    );

    // Total bullmq_queue_depth lines should be exactly 18
    const lines = metrics
      .split("\n")
      .filter((line) => line.startsWith("bullmq_queue_depth{"));
    expect(lines).toHaveLength(18);
  });

  it("Case 2: Orphan queue throw - sets -1 for orphan queue while dlq and email maintain real counts", async () => {
    (
      mockOrphanQueue.getJobCounts as ReturnType<typeof vi.fn>
    ).mockRejectedValue(new Error("Redis connection reset"));

    const metrics = await service.getMetrics();

    // Orphan cleanup lines should all be -1
    for (const state of BULLMQ_TRACKED_STATES) {
      expect(metrics).toContain(
        `bullmq_queue_depth{queue="orphan-cleanup-queue",state="${state}"} -1`,
      );
    }

    // DLQ and email lines should still have their real values
    expect(metrics).toContain(
      'bullmq_queue_depth{queue="orphan-cleanup-dlq",state="waiting"} 12',
    );
    expect(metrics).toContain(
      'bullmq_queue_depth{queue="email-queue",state="waiting"} 4',
    );
    expect(metrics).toContain(
      'bullmq_queue_depth{queue="email-queue",state="completed"} 80',
    );
  });

  it("Case 3: All 3 queues throw - sets all 18 lines to -1 without crashing", async () => {
    (
      mockOrphanQueue.getJobCounts as ReturnType<typeof vi.fn>
    ).mockRejectedValue(new Error("Redis down"));
    (mockDlqQueue.getJobCounts as ReturnType<typeof vi.fn>).mockRejectedValue(
      new Error("Redis down"),
    );
    (mockEmailQueue.getJobCounts as ReturnType<typeof vi.fn>).mockRejectedValue(
      new Error("Redis down"),
    );

    const metrics = await service.getMetrics();

    const negativeLines = metrics
      .split("\n")
      .filter(
        (line) =>
          line.startsWith("bullmq_queue_depth{") && line.endsWith(" -1"),
      );

    expect(negativeLines).toHaveLength(18);
  });

  it("Case 4: Metric format conforms strictly to Prometheus exposition syntax", async () => {
    const metrics = await service.getMetrics();
    const metricLines = metrics
      .split("\n")
      .filter((line) => line.startsWith("bullmq_queue_depth{"));

    const regex =
      /^bullmq_queue_depth\{queue="[^"]+",state="(waiting|active|completed|failed|delayed|paused)"\} -?\d+$/;
    for (const line of metricLines) {
      expect(line).toMatch(regex);
    }
  });

  it("Case 5: Preserves HTTP request and DB pool metrics even when BullMQ fails", async () => {
    service.recordRequest("/health", 200, 30);
    service.recordRequest("/api/v1/jobs", 201, 150);

    (
      mockOrphanQueue.getJobCounts as ReturnType<typeof vi.fn>
    ).mockRejectedValue(new Error("Fail"));
    (mockDlqQueue.getJobCounts as ReturnType<typeof vi.fn>).mockRejectedValue(
      new Error("Fail"),
    );
    (mockEmailQueue.getJobCounts as ReturnType<typeof vi.fn>).mockRejectedValue(
      new Error("Fail"),
    );

    const metrics = await service.getMetrics();

    expect(metrics).toContain(
      "# HELP http_requests_total Total number of HTTP requests processed.",
    );
    expect(metrics).toContain(
      'http_requests_total{route="/health",status="200"} 1',
    );
    expect(metrics).toContain(
      'http_requests_total{route="/api/v1/jobs",status="201"} 1',
    );
    expect(metrics).toContain(
      'http_request_duration_seconds_count{route="/health"} 1',
    );
    expect(metrics).toContain("# TYPE http_request_duration_seconds histogram");
    expect(metrics).toContain(
      "# HELP db_pool_active Active connections in database pool.",
    );
    expect(metrics).toContain("db_pool_active 1");
    expect(metrics).toContain(
      "# HELP haihire_db_pool_active_connections Active connections in database pool.",
    );
    expect(metrics).toContain("haihire_db_pool_active_connections 1");
  });

  it("Case 6: Non-throwing guarantee when non-Error objects are thrown", async () => {
    (
      mockOrphanQueue.getJobCounts as ReturnType<typeof vi.fn>
    ).mockRejectedValue("string exception");
    (mockDlqQueue.getJobCounts as ReturnType<typeof vi.fn>).mockRejectedValue({
      code: "ECONNREFUSED",
    });

    await expect(service.getMetrics()).resolves.toBeDefined();
    const metrics = await service.getMetrics();
    expect(metrics).toContain(
      'bullmq_queue_depth{queue="orphan-cleanup-queue",state="waiting"} -1',
    );
    expect(metrics).toContain(
      'bullmq_queue_depth{queue="orphan-cleanup-dlq",state="waiting"} -1',
    );
  });

  it("Case 7: Error logging - logs queue name and error message when queue fails", async () => {
    const loggerSpy = vi
      .spyOn(Logger.prototype, "error")
      .mockImplementation(() => {});

    (mockDlqQueue.getJobCounts as ReturnType<typeof vi.fn>).mockRejectedValue(
      new Error("DLQ redis socket timeout"),
    );

    await service.getMetrics();

    expect(loggerSpy).toHaveBeenCalledWith(
      expect.stringContaining(
        'Failed to collect BullMQ metrics for queue "orphan-cleanup-dlq"',
      ),
    );
    expect(loggerSpy).toHaveBeenCalledWith(
      expect.stringContaining("DLQ redis socket timeout"),
    );

    loggerSpy.mockRestore();
  });

  it("Case 8: Email queue single failure - Orphan and DLQ maintain accurate numbers", async () => {
    (mockEmailQueue.getJobCounts as ReturnType<typeof vi.fn>).mockRejectedValue(
      new Error("Email queue Redis timeout"),
    );

    const metrics = await service.getMetrics();

    // Email queue has -1
    for (const state of BULLMQ_TRACKED_STATES) {
      expect(metrics).toContain(
        `bullmq_queue_depth{queue="email-queue",state="${state}"} -1`,
      );
    }

    // Orphan and DLQ queues have real numbers
    expect(metrics).toContain(
      'bullmq_queue_depth{queue="orphan-cleanup-queue",state="waiting"} 3',
    );
    expect(metrics).toContain(
      'bullmq_queue_depth{queue="orphan-cleanup-dlq",state="waiting"} 12',
    );
  });

  it("Case 9: Queue instance is missing or invalid - safely returns -1 without throwing", async () => {
    const brokenService = new MetricsService(
      undefined as unknown as Queue,
      null as unknown as Queue,
      {} as unknown as Queue,
    );

    const metrics = await brokenService.getMetrics();
    const lines = metrics
      .split("\n")
      .filter((line) => line.startsWith("bullmq_queue_depth{"));
    expect(lines).toHaveLength(18);
    for (const line of lines) {
      expect(line).toMatch(/-1$/);
    }
  });

  it("Case 10: Empty counts object returned by queue defaults missing states to 0", async () => {
    (
      mockOrphanQueue.getJobCounts as ReturnType<typeof vi.fn>
    ).mockResolvedValue({});

    const metrics = await service.getMetrics();

    for (const state of BULLMQ_TRACKED_STATES) {
      expect(metrics).toContain(
        `bullmq_queue_depth{queue="orphan-cleanup-queue",state="${state}"} 0`,
      );
    }
  });

  it("Case 11: bullmq_dlq_size gauge exports correct DLQ sizes for orphan-cleanup-dlq and email-dlq-queue", async () => {
    const mockEmailDlqQueue: Partial<Queue> = {
      getJobCounts: vi.fn().mockResolvedValue({
        waiting: 5,
        active: 1,
        completed: 10,
        failed: 0,
        delayed: 0,
        paused: 0,
      }),
    };

    const serviceWithBothDlqs = new MetricsService(
      mockOrphanQueue as Queue,
      mockDlqQueue as Queue,
      mockEmailQueue as Queue,
      mockEmailDlqQueue as Queue,
    );

    const metrics = await serviceWithBothDlqs.getMetrics();

    expect(metrics).toContain(
      "# HELP bullmq_dlq_size Number of jobs in BullMQ Dead Letter Queue",
    );
    expect(metrics).toContain("# TYPE bullmq_dlq_size gauge");
    // mockDlqQueue has waiting: 12, active: 0 -> 12
    expect(metrics).toContain(
      'bullmq_dlq_size{queue_name="orphan-cleanup-dlq"} 12',
    );
    // mockEmailDlqQueue has waiting: 5, active: 1 -> 6
    expect(metrics).toContain(
      'bullmq_dlq_size{queue_name="email-dlq-queue"} 6',
    );
  });

  it("Case 12: bullmq_dlq_size exports -1 when DLQ queue fails to fetch counts", async () => {
    (mockDlqQueue.getJobCounts as ReturnType<typeof vi.fn>).mockRejectedValue(
      new Error("DLQ timeout"),
    );

    const metrics = await service.getMetrics();
    expect(metrics).toContain(
      'bullmq_dlq_size{queue_name="orphan-cleanup-dlq"} -1',
    );
  });

  describe("HTTP Metrics and Cardinality Protection (H-07)", () => {
    it("Case 13: records request metrics accurately for standard routes", async () => {
      service.recordRequest("/api/jobs", 200, 150);
      service.recordRequest("/api/jobs", 200, 250);
      service.recordRequest("NOT_FOUND", 404, 50);

      const metrics = await service.getMetrics();
      expect(metrics).toContain(
        'http_requests_total{route="/api/jobs",status="200"} 2',
      );
      expect(metrics).toContain(
        'http_requests_total{route="NOT_FOUND",status="404"} 1',
      );
      expect(metrics).toContain(
        'http_request_duration_seconds_count{route="/api/jobs"} 2',
      );
      expect(metrics).toContain(
        'http_request_duration_seconds_count{route="NOT_FOUND"} 1',
      );
    });

    it("Case 14: caps cardinality at MAX_CARDINALITY (500) and routes excess keys to OTHER", async () => {
      // Fill up to 500 distinct route combinations
      for (let i = 0; i < 500; i++) {
        service.recordRequest(`/route/${i}`, 200, 10);
      }

      // 501st route should be recorded under 'OTHER'
      service.recordRequest("/overflow/attacker-path", 200, 20);

      const metrics = await service.getMetrics();
      expect(metrics).toContain(
        'http_requests_total{route="OTHER",status="200"} 1',
      );
      expect(metrics).toContain(
        'http_request_duration_seconds_count{route="OTHER"} 1',
      );
    });
  });

  it("Case 15: exports optional ai-scoring-queue, audit-log-retention-queue, and Redis memory metrics when provided", async () => {
    const orphanWithMemInfo = {
      getJobCounts: mockOrphanQueue.getJobCounts,
      client: Promise.resolve({
        ping: vi.fn().mockResolvedValue("PONG"),
        info: vi
          .fn()
          .mockResolvedValue(
            "# Memory\r\nused_memory:104857600\r\nmaxmemory:402653184\r\n",
          ),
      }),
    };
    const mockAiQueue: Partial<Queue> = {
      getJobCounts: vi.fn().mockResolvedValue({
        waiting: 7,
        active: 1,
        completed: 42,
        failed: 2,
        delayed: 0,
        paused: 0,
      }),
    };
    const mockRetentionQueue: Partial<Queue> = {
      getJobCounts: vi.fn().mockResolvedValue({
        waiting: 0,
        active: 0,
        completed: 10,
        failed: 0,
        delayed: 1,
        paused: 0,
      }),
    };

    const fullService = new MetricsService(
      orphanWithMemInfo as unknown as Queue,
      mockDlqQueue as Queue,
      mockEmailQueue as Queue,
      undefined,
      undefined,
      undefined,
      mockAiQueue as Queue,
      mockRetentionQueue as Queue,
    );

    const metrics = await fullService.getMetrics();
    expect(metrics).toContain(
      'bullmq_queue_depth{queue="ai-scoring-queue",state="waiting"} 7',
    );
    expect(metrics).toContain(
      'bullmq_queue_depth{queue="audit-log-retention-queue",state="completed"} 10',
    );
    expect(metrics).toContain("haihire_redis_used_memory_bytes 104857600");
    expect(metrics).toContain("haihire_redis_maxmemory_bytes 402653184");
  });

  it("Case 16: exports ai-scoring-dlq-queue, audit-log-retention-dlq, outbox-relay-queue, and outbox-relay-dlq metrics", async () => {
    const makeCountsQueue = (waiting: number, active = 0): Queue =>
      ({
        getJobCounts: vi.fn().mockResolvedValue({
          waiting,
          active,
          completed: 3,
          failed: 0,
          delayed: 0,
          paused: 0,
        }),
      }) as unknown as Queue;

    const dlqAwareService = new MetricsService(
      mockOrphanQueue as Queue,
      mockDlqQueue as Queue,
      mockEmailQueue as Queue,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      makeCountsQueue(4, 1),
      makeCountsQueue(2, 0),
      makeCountsQueue(9, 2),
      makeCountsQueue(6, 0),
    );

    const metrics = await dlqAwareService.getMetrics();
    expect(metrics).toContain(
      'bullmq_queue_depth{queue="ai-scoring-dlq-queue",state="waiting"} 4',
    );
    expect(metrics).toContain(
      'bullmq_dlq_size{queue_name="ai-scoring-dlq-queue"} 5',
    );
    expect(metrics).toContain(
      'bullmq_queue_depth{queue="audit-log-retention-dlq",state="waiting"} 2',
    );
    expect(metrics).toContain(
      'bullmq_dlq_size{queue_name="audit-log-retention-dlq"} 2',
    );
    expect(metrics).toContain(
      'bullmq_queue_depth{queue="outbox-relay-queue",state="waiting"} 9',
    );
    expect(metrics).not.toContain(
      'bullmq_dlq_size{queue_name="outbox-relay-queue"}',
    );
    expect(metrics).toContain(
      'bullmq_queue_depth{queue="outbox-relay-dlq",state="waiting"} 6',
    );
    expect(metrics).toContain(
      'bullmq_dlq_size{queue_name="outbox-relay-dlq"} 6',
    );
  });
});
