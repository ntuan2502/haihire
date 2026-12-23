import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import type { Job, Queue } from "bullmq";
import {
  PERMANENT_PURGE_DLQ,
  PERMANENT_PURGE_SWEEP_JOB,
  PermanentPurgeProcessor,
} from "./permanent-purge.processor";
import type {
  PermanentPurgeSweepResult,
  TrashPurgeService,
} from "./trash-purge.service";
import type { WebhookNotifierService } from "../common/webhook/webhook-notifier.service";

describe("PermanentPurgeProcessor", () => {
  const emptyResult: PermanentPurgeSweepResult = {
    scannedOrgs: 2,
    rejectedApplicationsPurged: 3,
    orphanCandidatesPurged: 1,
    expiredTrashItemsPurged: 4,
    expiredOrganizationsPurged: 0,
    s3ObjectsQueued: 2,
  };

  let runScheduledPermanentPurgeSweep: ReturnType<typeof vi.fn>;
  let upsertJobScheduler: ReturnType<typeof vi.fn>;
  let dlqAdd: ReturnType<typeof vi.fn>;
  let notifyDlq: ReturnType<typeof vi.fn>;
  let processor: PermanentPurgeProcessor;
  const origNodeEnv = process.env.NODE_ENV;

  beforeEach(() => {
    runScheduledPermanentPurgeSweep = vi.fn().mockResolvedValue(emptyResult);
    upsertJobScheduler = vi.fn().mockResolvedValue(undefined);
    dlqAdd = vi.fn().mockResolvedValue({ id: "dlq-1" });
    notifyDlq = vi.fn().mockResolvedValue(undefined);

    processor = new PermanentPurgeProcessor(
      { runScheduledPermanentPurgeSweep } as unknown as TrashPurgeService,
      { upsertJobScheduler } as unknown as Queue,
      { add: dlqAdd } as unknown as Queue,
      { notifyDlq } as unknown as WebhookNotifierService,
    );
  });

  afterEach(() => {
    process.env.NODE_ENV = origNodeEnv;
  });

  it("skips scheduler registration in test environment and registers 30 3 * * * outside test", async () => {
    process.env.NODE_ENV = "test";
    await processor.onModuleInit();
    expect(upsertJobScheduler).not.toHaveBeenCalled();

    process.env.NODE_ENV = "production";
    await processor.onModuleInit();
    expect(upsertJobScheduler).toHaveBeenCalledWith(
      "daily-permanent-purge-sweep",
      { pattern: "30 3 * * *", tz: "UTC" },
      expect.objectContaining({ name: PERMANENT_PURGE_SWEEP_JOB }),
    );
  });

  it("runs sweep on job process and returns empty counts when job is undefined", async () => {
    const empty = await processor.process(undefined);
    expect(empty.scannedOrgs).toBe(0);
    expect(runScheduledPermanentPurgeSweep).not.toHaveBeenCalled();

    const result = await processor.process({
      id: "j-1",
      name: PERMANENT_PURGE_SWEEP_JOB,
    } as unknown as Job);
    expect(runScheduledPermanentPurgeSweep).toHaveBeenCalledTimes(1);
    expect(result).toEqual(emptyResult);
  });

  it("enqueues to DLQ and sends webhook alert only on terminal failure", async () => {
    const err = new Error("Purge DB error");
    await processor.onFailed(
      {
        id: "j-retry",
        name: PERMANENT_PURGE_SWEEP_JOB,
        attemptsMade: 1,
        opts: { attempts: 3 },
        data: { trigger: "scheduled" },
      } as unknown as Job,
      err,
    );
    expect(dlqAdd).not.toHaveBeenCalled();
    expect(notifyDlq).not.toHaveBeenCalled();

    await processor.onFailed(
      {
        id: "j-final",
        name: PERMANENT_PURGE_SWEEP_JOB,
        attemptsMade: 3,
        opts: { attempts: 3 },
        data: { trigger: "scheduled" },
      } as unknown as Job,
      err,
    );
    expect(dlqAdd).toHaveBeenCalledWith(
      "dead-letter-permanent-purge",
      expect.objectContaining({ error: "Purge DB error", totalAttempts: 3 }),
    );
    expect(notifyDlq).toHaveBeenCalledWith(
      expect.objectContaining({
        queue: PERMANENT_PURGE_DLQ,
        reason: "permanent-purge-terminal-failure",
        attemptsMade: 3,
      }),
    );
  });
});
