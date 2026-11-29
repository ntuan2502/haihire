import { Inject, Injectable, Logger, Optional } from "@nestjs/common";
import crypto from "node:crypto";
import {
  PrismaService,
  runInTransaction,
  runWithSystemRlsBypass,
} from "../../prisma/prisma.service";
import { toInstant } from "../../common/date.util";
import { EventsService } from "../../events/events.service";
import { parseDomain } from "./sourcing-links.service";

export interface RedisLockClient {
  set(
    key: string,
    value: string,
    mode: "PX",
    duration: number,
    flag: "NX",
  ): Promise<string | null>;
  eval(
    script: string,
    numKeys: number,
    key: string,
    arg: string,
  ): Promise<unknown>;
}

@Injectable()
export class SourcingLockService {
  private readonly logger = new Logger(SourcingLockService.name);

  constructor(
    @Inject(PrismaService)
    private readonly prisma: PrismaService,
    @Optional()
    @Inject("REDIS_CLIENT")
    private readonly redis?: RedisLockClient,
    @Optional()
    @Inject(EventsService)
    private readonly eventsService?: EventsService,
  ) {}

  private async withClickLock<T>(
    token: string,
    fn: () => Promise<T>,
    options?: {
      maxWaitMs?: number;
      retryIntervalMs?: number;
      lockTtlMs?: number;
    },
  ): Promise<T> {
    if (!this.redis) {
      this.logger.warn(
        `Redis client not configured for token ${token}, proceeding without distributed lock`,
      );
      return fn();
    }

    const lockKey = `click:lock:${token}`;
    const lockValue = crypto.randomUUID();
    const LOCK_TTL_MS = options?.lockTtlMs ?? 5000;
    const MAX_WAIT_MS = options?.maxWaitMs ?? 3000;
    const RETRY_INTERVAL_MS = options?.retryIntervalMs ?? 50;

    const start = Date.now();

    while (true) {
      let acquired: string | null = null;
      try {
        acquired = await this.redis.set(
          lockKey,
          lockValue,
          "PX",
          LOCK_TTL_MS,
          "NX",
        );
      } catch (err: unknown) {
        this.logger.warn(
          `Failed to acquire Redis click lock for token ${token}, proceeding without lock: ${err instanceof Error ? err.message : String(err)}`,
        );
        return await fn();
      }

      if (acquired === "OK") {
        try {
          return await fn();
        } finally {
          const releaseScript = `
            if redis.call("get", KEYS[1]) == ARGV[1] then
              return redis.call("del", KEYS[1])
            else
              return 0
            end
          `;
          try {
            await this.redis.eval(releaseScript, 1, lockKey, lockValue);
          } catch (err: unknown) {
            this.logger.error(
              `Failed to release click lock for token ${token}: ${err instanceof Error ? err.message : String(err)}`,
            );
          }
        }
      }

      if (Date.now() - start > MAX_WAIT_MS) {
        this.logger.warn(
          `Click lock timeout after ${MAX_WAIT_MS}ms for token ${token}, proceeding without lock`,
        );
        return await fn();
      }

      await new Promise((resolve) => setTimeout(resolve, RETRY_INTERVAL_MS));
    }
  }

  async recordClick(
    token: string,
    referrer?: string,
    ip?: string,
    userAgent?: string,
    lockOptions?: {
      maxWaitMs?: number;
      retryIntervalMs?: number;
      lockTtlMs?: number;
    },
  ): Promise<{
    success: boolean;
    link?: { token: string; source: string; jobId?: string | null };
  }> {
    if (!token) return { success: false };

    return this.withClickLock(
      token,
      async () => {
        let recordedLink: {
          token: string;
          source: string;
          jobId?: string | null;
          organizationId?: string | null;
        } | null = null;

        await runWithSystemRlsBypass(this.prisma, (db) =>
          runInTransaction(db, async (tx) => {
            const link = await tx.trackingLink.findFirst({
              where: {
                token,
                deletedAt: null,
                organization: { deletedAt: null },
              },
              select: {
                id: true,
                organizationId: true,
                token: true,
                source: true,
                jobId: true,
                clicksCount: true,
                isActive: true,
                deletedAt: true,
              },
            });

            if (!link || link.deletedAt || !link.isActive) {
              return;
            }

            const domain = parseDomain(referrer);
            const ipHash = ip
              ? crypto
                  .createHash("sha256")
                  .update(ip)
                  .digest("hex")
                  .slice(0, 16)
              : null;

            // Atomic update of click counter inside transaction (M-09)
            const clicked = await tx.trackingLink.updateMany({
              where: {
                id: link.id,
                organizationId: link.organizationId,
                isActive: true,
                deletedAt: null,
              },
              data: {
                clicksCount: { increment: 1 },
                updatedAt: toInstant(),
              },
            });
            if (clicked.count !== 1) {
              return;
            }

            // Record click audit log in same atomic transaction
            await tx.trackingClick.create({
              data: {
                id: crypto.randomUUID(),
                organizationId: link.organizationId,
                trackingLinkId: link.id,
                referrer: referrer || null,
                referrerDomain: domain,
                ipHash,
                userAgent: userAgent ? userAgent.slice(0, 255) : null,
              },
            });

            recordedLink = {
              token: link.token,
              source: link.source,
              jobId: link.jobId,
              organizationId: link.organizationId,
            };
          }),
        );

        if (!recordedLink) {
          return { success: false };
        }

        const recorded = recordedLink as {
          token: string;
          source: string;
          jobId?: string | null;
          organizationId?: string | null;
        };

        if (recorded.organizationId) {
          this.eventsService?.emit({
            type: "SOURCING_CHANGED",
            organizationId: recorded.organizationId,
            data: { token: recorded.token },
          });
        }

        return {
          success: true,
          link: {
            token: recorded.token,
            source: recorded.source,
            jobId: recorded.jobId,
          },
        };
      },
      lockOptions,
    );
  }
}
