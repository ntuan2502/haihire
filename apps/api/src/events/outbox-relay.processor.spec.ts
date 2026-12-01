import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Job, Queue } from "bullmq";
import type Redis from "ioredis";
import type { PrismaService } from "../prisma/prisma.service";
import {
  createMockPrismaService,
  createMockTable,
  type MockTable,
} from "../test/helpers/prisma-composer-mock";
import {
  OUTBOX_MAX_ATTEMPTS,
  OUTBOX_PUBSUB_CHANNEL,
  OUTBOX_RELAY_SWEEP_JOB,
  OutboxRelayProcessor,
} from "./outbox-relay.processor";

describe("OutboxRelayProcessor (H-08)", () => {
  let outboxTable: MockTable<Record<string, unknown>>;
  let mockPrisma: PrismaService;
  let mockRedis: { publish: ReturnType<typeof vi.fn> };
  let mockQueue: { upsertJobScheduler: ReturnType<typeof vi.fn> };
  let mockDlqQueue: { add: ReturnType<typeof vi.fn> };
  let processor: OutboxRelayProcessor;

  beforeEach(() => {
    outboxTable = createMockTable([]);
    mockPrisma = createMockPrismaService({
      outboxEvent: outboxTable,
    }) as unknown as PrismaService;
    mockRedis = {
      publish: vi.fn().mockResolvedValue(1),
    };
    mockQueue = {
      upsertJobScheduler: vi.fn().mockResolvedValue(undefined),
    };
    mockDlqQueue = {
      add: vi.fn().mockResolvedValue({ id: "dlq-1" }),
    };

    processor = new OutboxRelayProcessor(
      mockPrisma,
      mockRedis as unknown as Redis,
      mockQueue as unknown as Queue,
      mockDlqQueue as unknown as Queue,
    );
  });

  it("publishes due PENDING outbox events and marks them PROCESSED", async () => {
    const past = new Date(Date.now() - 5000);
    const future = new Date(Date.now() + 60_000);
    await outboxTable.create({
      id: "evt-due",
      organizationId: "org-1",
      eventType: "APPLICATION_STAGE_CHANGED",
      aggregateType: "Application",
      aggregateId: "app-1",
      payload: { previousStage: "APPLIED", nextStage: "SCREENING" },
      status: "PENDING",
      attempts: 0,
      nextAttemptAt: past,
      processedAt: null,
      lastError: null,
    });
    await outboxTable.create({
      id: "evt-future",
      organizationId: "org-1",
      eventType: "APPLICATION_STAGE_CHANGED",
      aggregateType: "Application",
      aggregateId: "app-2",
      payload: { previousStage: "APPLIED", nextStage: "OFFER" },
      status: "PENDING",
      attempts: 0,
      nextAttemptAt: future,
      processedAt: null,
      lastError: null,
    });

    const summary = await processor.process({
      id: "job-1",
      name: OUTBOX_RELAY_SWEEP_JOB,
    } as unknown as Job);

    expect(summary).toEqual({
      claimed: 1,
      processed: 1,
      retried: 0,
      failed: 0,
    });
    expect(mockRedis.publish).toHaveBeenCalledTimes(1);
    expect(mockRedis.publish).toHaveBeenCalledWith(
      OUTBOX_PUBSUB_CHANNEL,
      expect.stringContaining('"eventType":"APPLICATION_STAGE_CHANGED"'),
    );

    const processedRow = outboxTable.store.find((r) => r.id === "evt-due");
    expect(processedRow?.status).toBe("PROCESSED");
    expect(processedRow?.processedAt).toBeInstanceOf(Date);
    expect(processedRow?.attempts).toBe(1);

    const untouchedRow = outboxTable.store.find((r) => r.id === "evt-future");
    expect(untouchedRow?.status).toBe("PENDING");
  });

  it("uses FOR UPDATE SKIP LOCKED CTE when $queryRaw is available", async () => {
    const queryRawMock = vi.fn().mockResolvedValue([
      {
        id: "evt-raw-1",
        organizationId: "org-1",
        eventType: "APPLICATION_STAGE_CHANGED",
        aggregateType: "Application",
        aggregateId: "app-1",
        payload: { nextStage: "INTERVIEW" },
        attempts: 0,
        createdAt: new Date(),
      },
    ]);
    (mockPrisma as unknown as { $queryRaw?: unknown }).$queryRaw = queryRawMock;
    await outboxTable.create({
      id: "evt-raw-1",
      organizationId: "org-1",
      eventType: "APPLICATION_STAGE_CHANGED",
      aggregateType: "Application",
      aggregateId: "app-1",
      payload: { nextStage: "INTERVIEW" },
      status: "PENDING",
      attempts: 0,
      nextAttemptAt: new Date(Date.now() - 1000),
    });

    const summary = await processor.relayPendingEvents(25);
    expect(summary.processed).toBe(1);
    expect(queryRawMock).toHaveBeenCalledTimes(1);
    const sqlArg = queryRawMock.mock.calls[0]?.[0] as {
      strings?: readonly string[];
    };
    const sqlText = sqlArg?.strings?.join(" ") ?? "";
    expect(sqlText).toContain("FOR UPDATE SKIP LOCKED");
  });

  it("retries transient delivery failures with exponential backoff and moves terminal failures to FAILED + DLQ", async () => {
    const past = new Date(Date.now() - 5000);
    await outboxTable.create({
      id: "evt-retry",
      organizationId: "org-1",
      eventType: "APPLICATION_STAGE_CHANGED",
      aggregateType: "Application",
      aggregateId: "app-retry",
      payload: {},
      status: "PENDING",
      attempts: 1,
      nextAttemptAt: past,
    });
    await outboxTable.create({
      id: "evt-dead",
      organizationId: "org-1",
      eventType: "APPLICATION_STAGE_CHANGED",
      aggregateType: "Application",
      aggregateId: "app-dead",
      payload: {},
      status: "PENDING",
      attempts: OUTBOX_MAX_ATTEMPTS - 1,
      nextAttemptAt: past,
    });
    mockRedis.publish.mockRejectedValue(new Error("Redis connection refused"));

    const summary = await processor.relayPendingEvents();
    expect(summary).toEqual({
      claimed: 2,
      processed: 0,
      retried: 1,
      failed: 1,
    });

    const retriedRow = outboxTable.store.find((r) => r.id === "evt-retry");
    expect(retriedRow?.status).toBe("PENDING");
    expect(retriedRow?.attempts).toBe(2);
    expect(retriedRow?.lastError).toContain("Redis connection refused");
    expect((retriedRow?.nextAttemptAt as Date).getTime()).toBeGreaterThan(
      Date.now(),
    );

    const deadRow = outboxTable.store.find((r) => r.id === "evt-dead");
    expect(deadRow?.status).toBe("FAILED");
    expect(deadRow?.attempts).toBe(OUTBOX_MAX_ATTEMPTS);
    expect(mockDlqQueue.add).toHaveBeenCalledTimes(1);
    expect(mockDlqQueue.add).toHaveBeenCalledWith(
      "outbox-failed",
      expect.objectContaining({
        outboxEventId: "evt-dead",
        organizationId: "org-1",
        attempts: OUTBOX_MAX_ATTEMPTS,
      }),
      expect.anything(),
    );
  });

  it("keeps terminal row PENDING when DLQ enqueue fails and enforces claim ownership on status updates", async () => {
    const past = new Date(Date.now() - 5000);
    await outboxTable.create({
      id: "evt-dlq-fail",
      organizationId: "org-1",
      eventType: "APPLICATION_STAGE_CHANGED",
      aggregateType: "Application",
      aggregateId: "app-dlq-fail",
      payload: {},
      status: "PENDING",
      attempts: OUTBOX_MAX_ATTEMPTS - 1,
      nextAttemptAt: past,
    });
    mockRedis.publish.mockRejectedValue(new Error("Redis unavailable"));
    mockDlqQueue.add.mockRejectedValue(new Error("DLQ queue down"));

    const summary = await processor.relayPendingEvents();
    expect(summary).toEqual({
      claimed: 1,
      processed: 0,
      retried: 1,
      failed: 0,
    });
    const row = outboxTable.store.find((r) => r.id === "evt-dlq-fail");
    expect(row?.status).toBe("PENDING");
    expect(row?.attempts).toBe(OUTBOX_MAX_ATTEMPTS - 1);

    // Stale worker whose lease was reclaimed by another worker must not overwrite the row
    const staleDate = new Date("2026-01-01T00:00:00Z");
    const newerDate = new Date("2026-01-01T01:00:00Z");
    await outboxTable.create({
      id: "evt-stolen",
      organizationId: "org-1",
      eventType: "APPLICATION_STAGE_CHANGED",
      aggregateType: "Application",
      aggregateId: "app-stolen",
      payload: {},
      status: "PROCESSED",
      attempts: 1,
      nextAttemptAt: newerDate,
    });
    (mockPrisma as unknown as { $queryRaw?: unknown }).$queryRaw = vi
      .fn()
      .mockResolvedValueOnce([
        {
          id: "evt-stolen",
          organizationId: "org-1",
          eventType: "APPLICATION_STAGE_CHANGED",
          aggregateType: "Application",
          aggregateId: "app-stolen",
          payload: {},
          attempts: 0,
          createdAt: staleDate,
          leasedUntil: staleDate,
        },
      ]);
    mockRedis.publish.mockResolvedValue(1);
    await processor.relayPendingEvents();
    const stolenRow = outboxTable.store.find((r) => r.id === "evt-stolen");
    expect(stolenRow?.attempts).toBe(1);
    delete (mockPrisma as unknown as { $queryRaw?: unknown }).$queryRaw;
  });

  it("marks best-effort Pub/Sub events PROCESSED when 0 subscribers are connected", async () => {
    await outboxTable.create({
      id: "evt-zero-subs",
      organizationId: "org-1",
      eventType: "APPLICATION_STAGE_CHANGED",
      aggregateType: "Application",
      aggregateId: "app-zero",
      payload: {},
      status: "PENDING",
      attempts: 0,
      nextAttemptAt: new Date(Date.now() - 1000),
      processedAt: null,
    });
    mockRedis.publish.mockResolvedValue(0);

    const summary = await processor.relayPendingEvents();
    expect(summary).toEqual({
      claimed: 1,
      processed: 1,
      retried: 0,
      failed: 0,
    });
    const row = outboxTable.store.find((r) => r.id === "evt-zero-subs");
    expect(row?.status).toBe("PROCESSED");
  });
});
