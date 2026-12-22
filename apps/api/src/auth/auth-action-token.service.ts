import {
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  Optional,
  forwardRef,
} from "@nestjs/common";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import {
  APP_ERROR_CODES,
  USER_SECURITY_ACTIONS,
  formatUserDisplayName,
  renderEmailVerificationEmail,
  renderPasswordResetEmail,
} from "@haihire/shared";
import type Redis from "ioredis";
import { REDIS_CLIENT } from "../redis/redis.module";
import { PrismaService, runInTransaction } from "../prisma/prisma.service";
import { EmailSystemService } from "../email/services/email-system.service";
import { UserSecurityService } from "./user-security.service";
import { BCRYPT_SALT_ROUNDS } from "./constants";
import { env } from "../config/env";
import { toInstant } from "../common/date.util";
import {
  AppBadRequestException,
  AppException,
  AppServiceUnavailableException,
} from "../common/app-exception";

function isEmailDispatchFailed(result: unknown): boolean {
  if (!result || typeof result !== "object") return false;
  const r = result as { status?: unknown; success?: unknown };
  return r.status === "FAILED" || r.success === false;
}

export const EMAIL_VERIFY_TTL_HOURS = 24;
export const EMAIL_VERIFY_TTL_MS = EMAIL_VERIFY_TTL_HOURS * 60 * 60 * 1000;
export const PASSWORD_RESET_TTL_MINUTES = 30;
export const PASSWORD_RESET_TTL_MS = PASSWORD_RESET_TTL_MINUTES * 60 * 1000;
export const ACTION_EMAIL_COOLDOWN_SECONDS = 60;
export const EMAIL_VERIFY_MAX_PER_DAY = 5;
const DAILY_COUNTER_TTL_SECONDS = 25 * 60 * 60;

export function hashActionToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

function generateActionTokenPair(): { rawToken: string; tokenHash: string } {
  const rawToken = crypto.randomBytes(32).toString("base64url");
  return { rawToken, tokenHash: hashActionToken(rawToken) };
}

function resolvePrimaryFrontendUrl(): string {
  const first = env.FRONTEND_URL.split(",")
    .map((origin) => origin.trim())
    .find(Boolean);
  return (first || "http://localhost:8080").replace(/\/+$/, "");
}

@Injectable()
export class AuthActionTokenService {
  private readonly logger = new Logger(AuthActionTokenService.name);

  constructor(
    @Inject(PrismaService)
    private readonly prisma: PrismaService,
    @Optional()
    @Inject(REDIS_CLIENT)
    private readonly redis?: Redis,
    @Optional()
    @Inject(forwardRef(() => EmailSystemService))
    private readonly emailSystem?: EmailSystemService,
    @Optional()
    @Inject(UserSecurityService)
    private readonly userSecurity?: UserSecurityService,
  ) {}

  private async acquireVerificationSendSlot(userId: string): Promise<void> {
    if (!this.redis) return;
    const cooldownKey = `haihire:email_verify_cooldown:${userId}`;
    try {
      const acquired = await this.redis.set(
        cooldownKey,
        "1",
        "EX",
        ACTION_EMAIL_COOLDOWN_SECONDS,
        "NX",
      );
      if (acquired === null) {
        throw new AppException(
          APP_ERROR_CODES.AUTH_VERIFICATION_COOLDOWN,
          "Please wait before requesting another verification email.",
          HttpStatus.TOO_MANY_REQUESTS,
          { seconds: ACTION_EMAIL_COOLDOWN_SECONDS },
        );
      }

      const dayStamp = new Date().toISOString().slice(0, 10);
      const dailyKey = `haihire:email_verify_daily:${userId}:${dayStamp}`;
      const count = await this.redis.incr(dailyKey);
      if (count === 1) {
        await this.redis.expire(dailyKey, DAILY_COUNTER_TTL_SECONDS);
      }
      if (count > EMAIL_VERIFY_MAX_PER_DAY) {
        throw new AppException(
          APP_ERROR_CODES.AUTH_VERIFICATION_DAILY_LIMIT_REACHED,
          "Daily verification email limit reached. Please try again tomorrow.",
          HttpStatus.TOO_MANY_REQUESTS,
          { max: EMAIL_VERIFY_MAX_PER_DAY },
        );
      }
    } catch (err) {
      if (err instanceof AppException) throw err;
      this.logger.warn(
        `Redis verification rate limit unavailable: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  private async acquirePasswordResetCooldown(userId: string): Promise<boolean> {
    if (!this.redis) return true;
    const cooldownKey = `haihire:pwd_reset_cooldown:${userId}`;
    try {
      const acquired = await this.redis.set(
        cooldownKey,
        "1",
        "EX",
        ACTION_EMAIL_COOLDOWN_SECONDS,
        "NX",
      );
      return acquired !== null;
    } catch (err) {
      this.logger.warn(
        `Redis password reset cooldown unavailable: ${err instanceof Error ? err.message : String(err)}`,
      );
      return true;
    }
  }

  async issueAndSendEmailVerification(
    userId: string,
    opts?: { enforceCooldown?: boolean; locale?: string | null },
  ): Promise<{ sent: boolean; alreadyVerified: boolean }> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        emailVerifiedAt: true,
        preferredLanguage: true,
      },
    });

    if (!user) {
      return { sent: false, alreadyVerified: false };
    }
    if (user.emailVerifiedAt) {
      return { sent: false, alreadyVerified: true };
    }

    if (opts?.enforceCooldown) {
      await this.acquireVerificationSendSlot(user.id);
    }

    const now = toInstant();
    const expiresAt = new Date(now.getTime() + EMAIL_VERIFY_TTL_MS);
    const { rawToken, tokenHash } = generateActionTokenPair();

    await runInTransaction(this.prisma, async (tx) => {
      await tx.userActionToken.updateMany({
        where: {
          userId: user.id,
          type: "EMAIL_VERIFY",
          consumedAt: null,
        },
        data: { consumedAt: now },
      });
      await tx.userActionToken.create({
        data: {
          id: crypto.randomUUID(),
          userId: user.id,
          type: "EMAIL_VERIFY",
          tokenHash,
          expiresAt,
          createdAt: now,
        },
      });
    });

    const verifyUrl = `${resolvePrimaryFrontendUrl()}/auth/verify-email/${rawToken}`;
    const recipientName = formatUserDisplayName(user) || user.email;
    const rendered = renderEmailVerificationEmail({
      recipientName,
      verifyUrl,
      expiresInHours: EMAIL_VERIFY_TTL_HOURS,
      locale: opts?.locale ?? user.preferredLanguage ?? "en",
    });

    if (this.emailSystem) {
      const dispatchResult = await this.emailSystem.sendSystemEmail({
        to: user.email,
        recipientName,
        subject: rendered.subject,
        body: rendered.html,
      });
      if (isEmailDispatchFailed(dispatchResult)) {
        await this.userSecurity?.logEvent(
          user.id,
          USER_SECURITY_ACTIONS.AUTH_VERIFICATION_SENT,
          "WARNING",
          { reason: "EMAIL_DISPATCH_FAILED" },
        );
        throw new AppServiceUnavailableException(
          APP_ERROR_CODES.GENERIC_ERROR,
          "Failed to dispatch verification email. Please try again.",
        );
      }
    }

    await this.userSecurity?.logEvent(
      user.id,
      USER_SECURITY_ACTIONS.AUTH_VERIFICATION_SENT,
      "SUCCESS",
      null,
    );

    return { sent: true, alreadyVerified: false };
  }

  async verifyEmail(
    rawToken: string,
  ): Promise<{ success: boolean; verified: boolean }> {
    const trimmed = rawToken.trim();
    if (!trimmed) {
      throw new AppBadRequestException(
        APP_ERROR_CODES.AUTH_ACTION_TOKEN_INVALID,
        "Invalid or expired verification link.",
      );
    }

    const now = toInstant();
    const tokenHash = hashActionToken(trimmed);

    const userId = await runInTransaction(this.prisma, async (tx) => {
      const record = await tx.userActionToken.findUnique({
        where: { tokenHash },
        select: {
          id: true,
          userId: true,
          type: true,
          expiresAt: true,
          consumedAt: true,
        },
      });

      if (
        !record ||
        record.type !== "EMAIL_VERIFY" ||
        record.consumedAt !== null ||
        new Date(record.expiresAt).getTime() <= now.getTime()
      ) {
        throw new AppBadRequestException(
          APP_ERROR_CODES.AUTH_ACTION_TOKEN_INVALID,
          "Invalid or expired verification link.",
        );
      }

      const consumed = await tx.userActionToken.updateMany({
        where: {
          id: record.id,
          consumedAt: null,
          expiresAt: { gt: now },
        },
        data: { consumedAt: now },
      });

      if (consumed.count !== 1) {
        throw new AppBadRequestException(
          APP_ERROR_CODES.AUTH_ACTION_TOKEN_INVALID,
          "Invalid or expired verification link.",
        );
      }

      await tx.userActionToken.updateMany({
        where: {
          userId: record.userId,
          type: "EMAIL_VERIFY",
          consumedAt: null,
        },
        data: { consumedAt: now },
      });

      await tx.user.updateMany({
        where: {
          id: record.userId,
          emailVerifiedAt: null,
        },
        data: {
          emailVerifiedAt: now,
          updatedAt: now,
        },
      });

      return record.userId;
    });

    await this.userSecurity?.logEvent(
      userId,
      USER_SECURITY_ACTIONS.AUTH_EMAIL_VERIFIED,
      "SUCCESS",
      null,
    );

    return { success: true, verified: true };
  }

  async requestPasswordReset(
    email: string,
    locale?: string | null,
  ): Promise<{ success: boolean }> {
    const normalizedEmail = email.toLowerCase().trim();
    const user = await this.prisma.user.findFirst({
      where: { email: normalizedEmail },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        password: true,
        preferredLanguage: true,
      },
    });

    // CWE-204: Always return identical response regardless of account existence
    if (!user || !user.password) {
      return { success: true };
    }

    // CWE-204: Keep outward response identical even if persistence/mail/logging fails
    try {
      const allowed = await this.acquirePasswordResetCooldown(user.id);
      if (!allowed) {
        return { success: true };
      }

      const now = toInstant();
      const expiresAt = new Date(now.getTime() + PASSWORD_RESET_TTL_MS);
      const { rawToken, tokenHash } = generateActionTokenPair();

      await runInTransaction(this.prisma, async (tx) => {
        await tx.userActionToken.updateMany({
          where: {
            userId: user.id,
            type: "PASSWORD_RESET",
            consumedAt: null,
          },
          data: { consumedAt: now },
        });
        await tx.userActionToken.create({
          data: {
            id: crypto.randomUUID(),
            userId: user.id,
            type: "PASSWORD_RESET",
            tokenHash,
            expiresAt,
            createdAt: now,
          },
        });
      });

      const resetUrl = `${resolvePrimaryFrontendUrl()}/auth/reset-password/${rawToken}`;
      const recipientName = formatUserDisplayName(user) || user.email;
      const rendered = renderPasswordResetEmail({
        recipientName,
        resetUrl,
        expiresInMinutes: PASSWORD_RESET_TTL_MINUTES,
        locale: locale ?? user.preferredLanguage ?? "en",
      });

      let dispatchFailed = false;
      if (this.emailSystem) {
        const dispatchResult = await this.emailSystem.sendSystemEmail({
          to: user.email,
          recipientName,
          subject: rendered.subject,
          body: rendered.html,
        });
        dispatchFailed = isEmailDispatchFailed(dispatchResult);
      }

      await this.userSecurity?.logEvent(
        user.id,
        USER_SECURITY_ACTIONS.AUTH_PASSWORD_RESET_REQUESTED,
        dispatchFailed ? "WARNING" : "SUCCESS",
        dispatchFailed ? { reason: "EMAIL_DISPATCH_FAILED" } : null,
      );
    } catch (err) {
      this.logger.warn(
        `Password reset dispatch failed for user '${user.id}': ${err instanceof Error ? err.message : String(err)}`,
      );
    }

    return { success: true };
  }

  async resetPassword(
    rawToken: string,
    newPassword: string,
  ): Promise<{ success: boolean }> {
    const trimmed = rawToken.trim();
    if (!trimmed) {
      throw new AppBadRequestException(
        APP_ERROR_CODES.AUTH_ACTION_TOKEN_INVALID,
        "Invalid or expired password reset link.",
      );
    }

    const now = toInstant();
    const tokenHash = hashActionToken(trimmed);
    const hashedPassword = await bcrypt.hash(newPassword, BCRYPT_SALT_ROUNDS);

    const userId = await runInTransaction(this.prisma, async (tx) => {
      const record = await tx.userActionToken.findUnique({
        where: { tokenHash },
        select: {
          id: true,
          userId: true,
          type: true,
          expiresAt: true,
          consumedAt: true,
        },
      });

      if (
        !record ||
        record.type !== "PASSWORD_RESET" ||
        record.consumedAt !== null ||
        new Date(record.expiresAt).getTime() <= now.getTime()
      ) {
        throw new AppBadRequestException(
          APP_ERROR_CODES.AUTH_ACTION_TOKEN_INVALID,
          "Invalid or expired password reset link.",
        );
      }

      const consumed = await tx.userActionToken.updateMany({
        where: {
          id: record.id,
          consumedAt: null,
          expiresAt: { gt: now },
        },
        data: { consumedAt: now },
      });

      if (consumed.count !== 1) {
        throw new AppBadRequestException(
          APP_ERROR_CODES.AUTH_ACTION_TOKEN_INVALID,
          "Invalid or expired password reset link.",
        );
      }

      await tx.userActionToken.updateMany({
        where: {
          userId: record.userId,
          type: "PASSWORD_RESET",
          consumedAt: null,
        },
        data: { consumedAt: now },
      });

      await tx.user.update({
        where: { id: record.userId },
        data: {
          password: hashedPassword,
          tokenVersion: { increment: 1 },
          updatedAt: now,
        },
      });

      await this.userSecurity?.revokeAllSessions(record.userId);

      return record.userId;
    });

    await this.userSecurity?.logEvent(
      userId,
      USER_SECURITY_ACTIONS.AUTH_PASSWORD_RESET_COMPLETED,
      "SUCCESS",
      null,
    );

    return { success: true };
  }
}
