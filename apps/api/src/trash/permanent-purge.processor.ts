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
import type { Job, Queue } from "bullmq";
import { WebhookNotifierService } from "../common/webhook/webhook-notifier.service";
import {
  TrashPurgeService,
  type PermanentPurgeSweepResult,
} from "./trash-purge.service";

export const PERMANENT_PURGE_QUEUE = "permanent-purge-queue";
export const PERMANENT_PURGE_DLQ = "permanent-purge-dlq";
export const PERMANENT_PURGE_SWEEP_JOB = "scheduled-permanent-purge";

@Processor(PERMANENT_PURGE_QUEUE)
@Injectable()
export class PermanentPurgeProcessor
  extends WorkerHost
  implements OnModuleInit
{
  private readonly logger = new Logger(PermanentPurgeProcessor.name);

  constructor(
    @Inject(TrashPurgeService)
    private readonly trashPurge: TrashPurgeService,
    @Optional()
    @InjectQueue(PERMANENT_PURGE_QUEUE)
    private readonly purgeQueue?: Queue,
    @Optional()
    @InjectQueue(PERMANENT_PURGE_DLQ)
    private readonly dlqQueue?: Queue,
    @Optional()
    @Inject(WebhookNotifierService)
    private readonly webhookNotifier?: WebhookNotifierService,
  ) {
    super();
  }

  async onModuleInit(): Promise<void> {
    if (
      process.env.NODE_ENV === "test" ||
      !this.purgeQueue ||
      typeof this.purgeQueue.upsertJobScheduler !== "function"
    ) {
      return;
    }

    try {
      await this.purgeQueue.upsertJobScheduler(
        "daily-permanent-purge-sweep",
        { pattern: "30 3 * * *", tz: "UTC" },
        {
          name: PERMANENT_PURGE_SWEEP_JOB,
          data: { trigger: "scheduled" },
          opts: {
            attempts: 3,
            backoff: { type: "exponential", delay: 5000 },
            removeOnComplete: 50,
            removeOnFail: 100,
          },
        },
      );
      this.logger.log(
        "[PermanentPurge] Registered BullMQ scheduler 'daily-permanent-purge-sweep' (30 3 * * *)",
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.warn(
        `[PermanentPurge] Skipped registering BullMQ job scheduler: ${msg}`,
      );
    }
  }

  async process(job: Job | undefined): Promise<PermanentPurgeSweepResult> {
    if (!job) {
      return {
        scannedOrgs: 0,
        rejectedApplicationsPurged: 0,
        orphanCandidatesPurged: 0,
        expiredTrashItemsPurged: 0,
        expiredOrganizationsPurged: 0,
        s3ObjectsQueued: 0,
      };
    }

    const result = await this.trashPurge.runScheduledPermanentPurgeSweep();
    this.logger.log(
      `[PermanentPurge] Sweep complete: orgs=${result.scannedOrgs}, rejectedApps=${result.rejectedApplicationsPurged}, orphanCandidates=${result.orphanCandidatesPurged}, expiredTrash=${result.expiredTrashItemsPurged}, expiredOrgs=${result.expiredOrganizationsPurged}, s3Queued=${result.s3ObjectsQueued}`,
    );
    return result;
  }

  @OnWorkerEvent("failed")
  async onFailed(job: Job | undefined, err: Error): Promise<void> {
    if (!job) return;
    const maxAttempts = job.opts?.attempts || 3;
    if (job.attemptsMade >= maxAttempts) {
      this.logger.error(
        `[CRITICAL ALERT - DLQ] Permanent purge job '${job.id}' failed permanently after ${job.attemptsMade} attempts: ${err.message}`,
      );
      if (this.dlqQueue) {
        try {
          await this.dlqQueue.add("dead-letter-permanent-purge", {
            originalJob: job.data,
            failedAt: new Date().toISOString(),
            error: err.message,
            totalAttempts: job.attemptsMade,
          });
        } catch (dlqErr: unknown) {
          this.logger.error(
            `[PermanentPurge] Failed to enqueue to DLQ: ${dlqErr instanceof Error ? dlqErr.message : String(dlqErr)}`,
          );
        }
      }
      if (this.webhookNotifier) {
        try {
          await this.webhookNotifier.notifyDlq({
            queue: PERMANENT_PURGE_DLQ,
            jobName: job.name,
            objectName: String(job.id ?? PERMANENT_PURGE_SWEEP_JOB),
            reason: "permanent-purge-terminal-failure",
            attemptsMade: job.attemptsMade,
            errorMessage: err.message,
            timestamp: new Date().toISOString(),
          });
        } catch {
          // Best-effort DLQ alert
        }
      }
    }
  }
}
