import {
  Processor,
  WorkerHost,
  OnWorkerEvent,
  InjectQueue,
} from "@nestjs/bullmq";
import { Job, Queue } from "bullmq";
import {
  Inject,
  Injectable,
  Logger,
  Optional,
  type OnModuleInit,
} from "@nestjs/common";
import { MinioService } from "../minio/minio.service";
import { WebhookNotifierService } from "../common/webhook/webhook-notifier.service";
import { PrismaService } from "../prisma/prisma.service";
import { cleanupOrphans } from "../common/orphan-cleanup";

export interface OrphanCleanupJobData {
  objectName: string;
  reason?: string;
  originalError?: string;
  enqueuedAt?: string;
  organizationId?: string;
}

export const ORPHAN_CLEANUP_QUEUE = "orphan-cleanup-queue";
export const ORPHAN_CLEANUP_DLQ = "orphan-cleanup-dlq";
export const SCHEDULED_ORPHAN_SWEEP_JOB = "scheduled-orphan-sweep";

@Processor(ORPHAN_CLEANUP_QUEUE)
@Injectable()
export class OrphanCleanupProcessor extends WorkerHost implements OnModuleInit {
  private readonly logger = new Logger(OrphanCleanupProcessor.name);

  constructor(
    @Inject(MinioService) private readonly minioService: MinioService,
    @Optional()
    @InjectQueue(ORPHAN_CLEANUP_DLQ)
    private readonly dlqQueue?: Queue,
    @Optional()
    @Inject(WebhookNotifierService)
    private readonly webhookNotifier?: WebhookNotifierService,
    @Optional()
    @InjectQueue(ORPHAN_CLEANUP_QUEUE)
    private readonly orphanQueue?: Queue<OrphanCleanupJobData>,
    @Optional()
    @Inject(PrismaService)
    private readonly prisma?: PrismaService,
  ) {
    super();
  }

  async onModuleInit(): Promise<void> {
    if (
      process.env.NODE_ENV === "test" ||
      !this.orphanQueue ||
      typeof this.orphanQueue.upsertJobScheduler !== "function"
    ) {
      return;
    }

    try {
      await this.orphanQueue.upsertJobScheduler(
        "daily-minio-orphan-sweep",
        { pattern: "0 4 * * *", tz: "UTC" },
        {
          name: SCHEDULED_ORPHAN_SWEEP_JOB,
          data: {
            objectName: "__scheduled_sweep__",
            reason: "Daily scheduled MinIO orphan cleanup",
          },
          opts: {
            attempts: 3,
            backoff: { type: "exponential", delay: 5000 },
            removeOnComplete: 100,
            removeOnFail: 500,
          },
        },
      );
      this.logger.log(
        "[OrphanCleanup] Registered BullMQ scheduler 'daily-minio-orphan-sweep' (0 4 * * *)",
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.warn(
        `[OrphanCleanup] Skipped registering BullMQ job scheduler: ${msg}`,
      );
    }
  }

  async process(
    job: Job<OrphanCleanupJobData>,
  ): Promise<{ success: boolean; objectName: string }> {
    if (
      job.name === SCHEDULED_ORPHAN_SWEEP_JOB ||
      job.data?.objectName === "__scheduled_sweep__"
    ) {
      this.logger.log(
        "[OrphanCleanup] Running scheduled MinIO orphan cleanup sweep...",
      );
      const pushgatewayUrl = process.env.PUSHGATEWAY_URL?.replace(/\/$/, "");
      try {
        const report = await cleanupOrphans({
          dbClient: this.prisma,
          minioClient:
            typeof this.minioService.getClient === "function"
              ? this.minioService.getClient()
              : undefined,
          bucketName:
            typeof this.minioService.getBucketName === "function"
              ? this.minioService.getBucketName()
              : undefined,
          dryRun: false,
        });
        this.logger.log(
          `[OrphanCleanup] Scheduled sweep complete: scanned=${report.scannedCount}, orphans=${report.orphanCount}, deleted=${report.deletedCount}, preserved=${report.preservedGraceCount}`,
        );

        if (pushgatewayUrl) {
          try {
            const body =
              [
                "# HELP minio_orphan_cleanup_scanned_total Number of scanned objects in MinIO",
                "# TYPE minio_orphan_cleanup_scanned_total gauge",
                `minio_orphan_cleanup_scanned_total ${report.scannedCount}`,
                "# HELP minio_orphan_cleanup_orphans_found_total Number of orphan objects detected",
                "# TYPE minio_orphan_cleanup_orphans_found_total gauge",
                `minio_orphan_cleanup_orphans_found_total ${report.orphanCount}`,
                "# HELP minio_orphan_cleanup_preserved_total Number of orphan objects preserved within grace period",
                "# TYPE minio_orphan_cleanup_preserved_total gauge",
                `minio_orphan_cleanup_preserved_total ${report.preservedGraceCount}`,
                "# HELP minio_orphan_cleanup_deleted_total Number of deleted orphan files",
                "# TYPE minio_orphan_cleanup_deleted_total gauge",
                `minio_orphan_cleanup_deleted_total ${report.deletedCount}`,
                "# HELP minio_orphan_cleanup_bytes_freed_total Total bytes freed by orphan cleanup",
                "# TYPE minio_orphan_cleanup_bytes_freed_total gauge",
                `minio_orphan_cleanup_bytes_freed_total ${report.bytesFreed ?? 0}`,
                "# HELP minio_orphan_cleanup_last_run_timestamp_seconds Timestamp of last orphan sweep",
                "# TYPE minio_orphan_cleanup_last_run_timestamp_seconds gauge",
                `minio_orphan_cleanup_last_run_timestamp_seconds ${Math.floor(Date.now() / 1000)}`,
                "# HELP minio_orphan_cleanup_success Whether the last orphan cleanup sweep succeeded (1=yes, 0=no)",
                "# TYPE minio_orphan_cleanup_success gauge",
                "minio_orphan_cleanup_success 1",
              ].join("\n") + "\n";
            await fetch(`${pushgatewayUrl}/metrics/job/minio_orphan_cleanup`, {
              method: "POST",
              headers: { "Content-Type": "text/plain" },
              body,
              signal: AbortSignal.timeout(5000),
            });
            this.logger.log(
              "[OrphanCleanup] Successfully pushed sweep metrics to Prometheus Pushgateway",
            );
          } catch (pushErr: unknown) {
            const pushMsg =
              pushErr instanceof Error ? pushErr.message : String(pushErr);
            this.logger.warn(
              `[OrphanCleanup] Skipped Pushgateway metric push: ${pushMsg}`,
            );
          }
        }

        return {
          success: true,
          objectName: job.data?.objectName || "__scheduled_sweep__",
        };
      } catch (sweepErr: unknown) {
        if (pushgatewayUrl) {
          try {
            const failBody =
              [
                "# HELP minio_orphan_cleanup_success Whether the last orphan cleanup sweep succeeded (1=yes, 0=no)",
                "# TYPE minio_orphan_cleanup_success gauge",
                "minio_orphan_cleanup_success 0",
              ].join("\n") + "\n";
            await fetch(`${pushgatewayUrl}/metrics/job/minio_orphan_cleanup`, {
              method: "POST",
              headers: { "Content-Type": "text/plain" },
              body: failBody,
              signal: AbortSignal.timeout(5000),
            });
          } catch {
            // Best-effort metric push on sweep failure
          }
        }
        throw sweepErr;
      }
    }

    const { objectName } = job.data;
    this.logger.log(
      `[OrphanCleanup] Processing deletion of orphan file: ${objectName} (Attempt: ${job.attemptsMade + 1}/${job.opts.attempts || 5})`,
    );

    try {
      await this.minioService.deleteFile(objectName);
      this.logger.log(
        `[OrphanCleanup] Successfully deleted orphan file: ${objectName}`,
      );
      return { success: true, objectName };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.warn(
        `[OrphanCleanup] Failed attempt ${job.attemptsMade + 1} to delete ${objectName}: ${msg}`,
      );
      throw err;
    }
  }

  @OnWorkerEvent("failed")
  async onFailed(
    job: Job<OrphanCleanupJobData> | undefined,
    err: Error,
  ): Promise<void> {
    if (!job) return;
    const maxAttempts = job.opts?.attempts || 5;
    if (job.attemptsMade >= maxAttempts) {
      this.logger.error(
        `[CRITICAL ALERT - DLQ] MinIO orphan cleanup failed permanently for object '${job.data.objectName}' after ${job.attemptsMade} attempts: ${err.message}. Moving to DLQ.`,
      );
      if (this.dlqQueue) {
        try {
          await this.dlqQueue.add("dead-letter-cleanup", {
            ...job.data,
            failedAt: new Date().toISOString(),
            finalError: err.message,
            totalAttempts: job.attemptsMade,
          });
          this.logger.log(
            `[OrphanCleanup] Enqueued '${job.data.objectName}' to Dead-Letter Queue '${ORPHAN_CLEANUP_DLQ}'`,
          );
        } catch (dlqErr: unknown) {
          const dlqMsg =
            dlqErr instanceof Error ? dlqErr.message : String(dlqErr);
          this.logger.error(
            `[OrphanCleanup] Failed to enqueue to DLQ: ${dlqMsg}`,
          );
        }
      }

      if (this.webhookNotifier) {
        await this.webhookNotifier.notifyDlq(
          {
            queue: "orphan-cleanup-dlq",
            jobName: job.name,
            objectName: job.data.objectName,
            reason: job.data.reason || "Orphan cleanup failure",
            attemptsMade: job.attemptsMade,
            errorMessage: err.message,
            timestamp: new Date().toISOString(),
          },
          job.data.organizationId,
        );
      }
    }
  }
}
