import {
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  Optional,
} from "@nestjs/common";
import { APP_ERROR_CODES } from "@haihire/shared";
import type Redis from "ioredis";
import { REDIS_CLIENT } from "../redis/redis.module";
import { PrismaService } from "../prisma/prisma.service";
import { MinioService } from "../minio/minio.service";
import { env } from "../config/env";
import {
  AppException,
  AppForbiddenException,
  AppServiceUnavailableException,
} from "./app-exception";

const INVITE_DAILY_COUNTER_TTL_SECONDS = 25 * 60 * 60;
const BYTES_PER_MB = 1024 * 1024;

@Injectable()
export class AbuseGuardService {
  private readonly logger = new Logger(AbuseGuardService.name);

  constructor(
    @Inject(PrismaService)
    private readonly prisma: PrismaService,
    @Optional()
    @Inject(MinioService)
    private readonly minioService?: MinioService,
    @Optional()
    @Inject(REDIS_CLIENT)
    private readonly redis?: Redis,
  ) {}

  async assertUserEmailVerified(userId: string): Promise<void> {
    if (!env.REQUIRE_EMAIL_VERIFICATION) {
      return;
    }

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { emailVerifiedAt: true },
    });

    if (!user?.emailVerifiedAt) {
      throw new AppForbiddenException(
        APP_ERROR_CODES.AUTH_EMAIL_NOT_VERIFIED,
        "Please verify your email address before performing this action.",
      );
    }
  }

  async assertCanCreateOrganization(
    userId: string,
    tx?: PrismaService,
    options?: { skipEmailVerificationCheck?: boolean },
  ): Promise<void> {
    if (!options?.skipEmailVerificationCheck) {
      await this.assertUserEmailVerified(userId);
    }

    const db = tx ?? this.prisma;
    const maxOwned = env.MAX_OWNED_ORGS_PER_USER;
    if (
      (tx || maxOwned > 0) &&
      typeof (db as { $queryRaw?: unknown }).$queryRaw === "function"
    ) {
      await db.$queryRaw`SELECT "id" FROM "user" WHERE "id" = ${userId} FOR UPDATE`;
    }

    if (maxOwned <= 0) {
      return;
    }

    const ownedCount = await db.organization.count({
      where: {
        ownerId: userId,
        deletedAt: null,
      },
    });

    if (ownedCount >= maxOwned) {
      throw new AppForbiddenException(
        APP_ERROR_CODES.ORG_MAX_OWNED_LIMIT_REACHED,
        `You can own at most ${maxOwned} active organizations.`,
        { max: maxOwned },
      );
    }
  }

  async assertOrgStorageQuota(
    organizationId: string,
    incomingBytes: number,
  ): Promise<void> {
    const limitMb = env.MAX_ORG_STORAGE_MB;
    if (
      limitMb <= 0 ||
      incomingBytes <= 0 ||
      !organizationId?.trim() ||
      !this.minioService
    ) {
      return;
    }

    const limitBytes = limitMb * BYTES_PER_MB;
    const usedBytes =
      await this.minioService.getTenantUsageBytes(organizationId);
    if (usedBytes + incomingBytes > limitBytes) {
      throw new AppException(
        APP_ERROR_CODES.ORG_STORAGE_QUOTA_EXCEEDED,
        `Organization storage quota (${limitMb} MB) exceeded.`,
        HttpStatus.PAYLOAD_TOO_LARGE,
        { limitMb },
      );
    }
  }

  async assertOrgDailyInviteEmailQuota(organizationId: string): Promise<void> {
    const maxPerDay = env.MAX_INVITE_EMAILS_PER_ORG_PER_DAY;
    if (maxPerDay <= 0 || !this.redis || !organizationId?.trim()) {
      return;
    }

    const dayStamp = new Date().toISOString().slice(0, 10);
    const key = `haihire:invite_email_daily:${organizationId}:${dayStamp}`;
    try {
      const count = await this.redis.incr(key);
      if (count === 1) {
        await this.redis.expire(key, INVITE_DAILY_COUNTER_TTL_SECONDS);
      }
      if (count > maxPerDay) {
        throw new AppException(
          APP_ERROR_CODES.ORG_INVITE_DAILY_LIMIT_REACHED,
          `Daily workspace invitation email limit (${maxPerDay}) reached.`,
          HttpStatus.TOO_MANY_REQUESTS,
          { max: maxPerDay },
        );
      }
    } catch (err) {
      if (err instanceof AppException) throw err;
      this.logger.warn(
        `Redis invite email quota check unavailable: ${err instanceof Error ? err.message : String(err)}`,
      );
      throw new AppServiceUnavailableException(
        APP_ERROR_CODES.GENERIC_ERROR,
        "Unable to verify daily invitation email quota. Please try again later.",
      );
    }
  }
}
