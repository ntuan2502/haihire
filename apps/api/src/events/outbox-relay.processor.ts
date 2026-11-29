import {
  InjectQueue,
  OnWorkerEvent,
  Processor,
  WorkerHost,
} from "@nestjs/bullmq";
import {
  Inject,
  Injectable,
  Logger,
  Optional,
  type OnModuleInit,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import type { Job, Queue } from "bullmq";
import type Redis from "ioredis";
import {
  PrismaService,
  runWithSystemRlsBypass,
} from "../prisma/prisma.service";
import { REDIS_CLIENT } from "../redis/redis.module";

export const OUTBOX_RELAY_QUEUE = "outbox-relay-queue";
export const OUTBOX_RELAY_DLQ = "outbox-relay-dlq";
export const OUTBOX_RELAY_SWEEP_JOB = "scheduled-outbox-relay";
export const OUTBOX_PUBSUB_CHANNEL = "haihire:outbox";
export const OUTBOX_BATCH_SIZE = 50;
export const OUTBOX_MAX_ATTEMPTS = 5;

export interface ClaimedOutboxRow {
  id: string;
  organizationId: string;
  eventType: string;
  aggregateType: string;
  aggregateId: string;
  payload: unknown;
  attempts: number;
  createdAt: Date;
}

export interface OutboxRelaySummary {
  claimed: number;
  processed: number;
  retried: number;
  failed: number;
}

/**
 * BullMQ worker & scheduler consuming durable `OutboxEvent` rows written inside
 * domain transactions so `PENDING` events are delivered and transitioned to
 * `PROCESSED` (eligible for retention cleanup) or `FAILED` -> DLQ.
 */
@Processor(OUTBOX_RELAY_QUEUE)
@Injectable()
export class OutboxRelayProcessor extends WorkerHost implements OnModuleInit {
  private readonly logger = new Logger(OutboxRelayProcessor.name);

  constructor(
    @Inject(PrismaService)
    private readonly prisma: PrismaService,
    @Optional()
    @Inject(REDIS_CLIENT)
    private readonly redisClient?: Redis,
    @Optional()
    @InjectQueue(OUTBOX_RELAY_QUEUE)
    private readonly outboxQueue?: Queue,
    @Optional()
    @InjectQueue(OUTBOX_RELAY_DLQ)
    private readonly dlqQueue?: Queue,
  ) {
    super();
  }

  async onModuleInit(): Promise<void> {
    if (
      process.env.NODE_ENV === "test" ||
      !this.outboxQueue ||
      typeof this.outboxQueue.upsertJobScheduler !== "function"
    ) {
      return;
    }

    try {
      await this.outboxQueue.upsertJobScheduler(
        "outbox-relay-poll-sweep",
        { every: 5000 },
        {
          name: OUTBOX_RELAY_SWEEP_JOB,
          data: { trigger: "scheduled" },
          opts: {
            attempts: 3,
            backoff: { type: "exponential", delay: 2000 },
            removeOnComplete: 50,
            removeOnFail: 100,
          },
        },
      );
      this.logger.log(
        "[OutboxRelay] Registered BullMQ scheduler 'outbox-relay-poll-sweep' (every 5000ms)",
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.warn(
        `[OutboxRelay] Skipped registering BullMQ job scheduler: ${msg}`,
      );
    }
  }

  async relayPendingEvents(
    batchSize = OUTBOX_BATCH_SIZE,
  ): Promise<OutboxRelaySummary> {
    const claimed = await runWithSystemRlsBypass(this.prisma, async (tx) => {
      if (typeof (tx as { $queryRaw?: unknown }).$queryRaw === "function") {
        return tx.$queryRaw<ClaimedOutboxRow[]>(Prisma.sql`
          UPDATE "outbox_event"
          SET "nextAttemptAt" = NOW() + INTERVAL '60 seconds',
              "updatedAt" = NOW()
          WHERE "id" IN (
            SELECT "id"
            FROM "outbox_event"
            WHERE "status" = 'PENDING'
              AND "nextAttemptAt" <= NOW()
            ORDER BY "nextAttemptAt" ASC, "createdAt" ASC
            LIMIT ${batchSize}
            FOR UPDATE SKIP LOCKED
          )
          RETURNING
            "id",
            "organizationId",
            "eventType",
            "aggregateType",
            "aggregateId",
            "payload",
            "attempts",
            "createdAt"
        `);
      }

      const now = new Date();
      const rows = await tx.outboxEvent.findMany({
        where: {
          status: "PENDING",
          nextAttemptAt: { lte: now },
        },
        orderBy: [{ nextAttemptAt: "asc" }, { createdAt: "asc" }],
        take: batchSize,
      });
      return rows.map((row) => ({
        id: row.id,
        organizationId: row.organizationId,
        eventType: row.eventType,
        aggregateType: row.aggregateType,
        aggregateId: row.aggregateId,
        payload: row.payload,
        attempts: row.attempts,
        createdAt: row.createdAt,
      }));
    });

    if (claimed.length === 0) {
      return { claimed: 0, processed: 0, retried: 0, failed: 0 };
    }

    let processed = 0;
    let retried = 0;
    let failed = 0;

    for (const evt of claimed) {
      try {
        await this.dispatchOutboxRow(evt);
        const now = new Date();
        await runWithSystemRlsBypass(this.prisma, async (tx) => {
          await tx.outboxEvent.updateMany({
            where: {
              id: evt.id,
              organizationId: evt.organizationId,
            },
            data: {
              status: "PROCESSED",
              processedAt: now,
              attempts: evt.attempts + 1,
              lastError: null,
              updatedAt: now,
            },
          });
        });
        processed += 1;
      } catch (err: unknown) {
        const errorMessage = err instanceof Error ? err.message : String(err);
        const nextAttemptCount = evt.attempts + 1;
        const terminal = nextAttemptCount >= OUTBOX_MAX_ATTEMPTS;
        const backoffMs = Math.min(
          300_000,
          5_000 * Math.pow(2, Math.max(0, evt.attempts)),
        );
        const now = new Date();
        const nextRetryAt = new Date(now.getTime() + backoffMs);

        await runWithSystemRlsBypass(this.prisma, async (tx) => {
          await tx.outboxEvent.updateMany({
            where: {
              id: evt.id,
              organizationId: evt.organizationId,
            },
            data: {
              status: terminal ? "FAILED" : "PENDING",
              attempts: nextAttemptCount,
              nextAttemptAt: nextRetryAt,
              lastError: errorMessage.slice(0, 500),
              updatedAt: now,
            },
          });
        });

        if (terminal) {
          failed += 1;
          this.logger.error(
            `[OutboxRelay] Outbox event ${evt.id} (${evt.eventType}) exhausted ${OUTBOX_MAX_ATTEMPTS} attempts: ${errorMessage}`,
          );
          if (this.dlqQueue) {
            await this.dlqQueue
              .add(
                "outbox-failed",
                {
                  outboxEventId: evt.id,
                  organizationId: evt.organizationId,
                  eventType: evt.eventType,
                  aggregateType: evt.aggregateType,
                  aggregateId: evt.aggregateId,
                  attempts: nextAttemptCount,
                  error: errorMessage.slice(0, 500),
                },
                { removeOnComplete: 100, removeOnFail: 200 },
              )
              .catch(() => {});
          }
        } else {
          retried += 1;
          this.logger.warn(
            `[OutboxRelay] Transient failure delivering event ${evt.id} (attempt ${nextAttemptCount}/${OUTBOX_MAX_ATTEMPTS}): ${errorMessage}`,
          );
        }
      }
    }

    return {
      claimed: claimed.length,
      processed,
      retried,
      failed,
    };
  }

  private async dispatchOutboxRow(evt: ClaimedOutboxRow): Promise<void> {
    if (!this.redisClient || typeof this.redisClient.publish !== "function") {
      return;
    }

    const message = JSON.stringify({
      id: evt.id,
      organizationId: evt.organizationId,
      eventType: evt.eventType,
      aggregateType: evt.aggregateType,
      aggregateId: evt.aggregateId,
      payload: evt.payload,
      createdAt:
        evt.createdAt instanceof Date
          ? evt.createdAt.toISOString()
          : String(evt.createdAt),
    });

    await this.redisClient.publish(OUTBOX_PUBSUB_CHANNEL, message);
  }

  async process(job: Job | undefined): Promise<OutboxRelaySummary> {
    if (!job) {
      return { claimed: 0, processed: 0, retried: 0, failed: 0 };
    }
    return this.relayPendingEvents();
  }

  @OnWorkerEvent("failed")
  onFailed(job: Job | undefined, error: Error): void {
    if (!job) return;
    this.logger.error(
      `[OutboxRelay] Sweep job ${job.id ?? job.name} failed: ${error.message}`,
    );
  }
}
