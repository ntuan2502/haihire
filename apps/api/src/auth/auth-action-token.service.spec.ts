import { HttpStatus } from "@nestjs/common";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { APP_ERROR_CODES, USER_SECURITY_ACTIONS } from "@haihire/shared";
import {
  AppException,
  AppServiceUnavailableException,
} from "../common/app-exception";
import {
  AuthActionTokenService,
  hashActionToken,
} from "./auth-action-token.service";
import type { PrismaService } from "../prisma/prisma.service";
import type { EmailSystemService } from "../email/services/email-system.service";
import type { UserSecurityService } from "./user-security.service";
import type Redis from "ioredis";

function createTestDeps() {
  const userFindUnique = vi.fn();
  const userFindFirst = vi.fn();
  const userUpdate = vi.fn();
  const userUpdateMany = vi.fn();
  const tokenFindUnique = vi.fn();
  const tokenCreate = vi.fn();
  const tokenUpdateMany = vi.fn();

  const prisma = {
    user: {
      findUnique: userFindUnique,
      findFirst: userFindFirst,
      update: userUpdate,
      updateMany: userUpdateMany,
    },
    userActionToken: {
      findUnique: tokenFindUnique,
      create: tokenCreate,
      updateMany: tokenUpdateMany,
    },
    $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
      cb(prisma),
    ),
  } as unknown as PrismaService;

  const redis = {
    set: vi.fn().mockResolvedValue("OK"),
    incr: vi.fn().mockResolvedValue(1),
    expire: vi.fn().mockResolvedValue(1),
  } as unknown as Redis;

  const emailSystem = {
    sendSystemEmail: vi.fn().mockResolvedValue({ status: "QUEUED" }),
  } as unknown as EmailSystemService;

  const userSecurity = {
    logEvent: vi.fn().mockResolvedValue(undefined),
    revokeAllSessions: vi.fn().mockResolvedValue(undefined),
  } as unknown as UserSecurityService;

  const service = new AuthActionTokenService(
    prisma,
    redis,
    emailSystem,
    userSecurity,
  );

  return {
    service,
    prisma,
    redis,
    emailSystem,
    userSecurity,
    mocks: {
      userFindUnique,
      userFindFirst,
      userUpdate,
      userUpdateMany,
      tokenFindUnique,
      tokenCreate,
      tokenUpdateMany,
    },
  };
}

describe("AuthActionTokenService", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("hashes and stores EMAIL_VERIFY token and dispatches verification email", async () => {
    const { service, mocks, emailSystem, userSecurity } = createTestDeps();
    mocks.userFindUnique.mockResolvedValue({
      id: "user-1",
      email: "alice@example.com",
      firstName: "Alice",
      lastName: "Nguyen",
      emailVerifiedAt: null,
      preferredLanguage: "vi",
    });

    const result = await service.issueAndSendEmailVerification("user-1", {
      enforceCooldown: true,
    });

    expect(result).toEqual({ sent: true, alreadyVerified: false });
    expect(mocks.tokenUpdateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: "user-1", type: "EMAIL_VERIFY", consumedAt: null },
      }),
    );
    const createdData = mocks.tokenCreate.mock.calls[0]?.[0]?.data;
    expect(createdData.tokenHash).toMatch(/^[a-f0-9]{64}$/);
    const sentDto = (emailSystem.sendSystemEmail as ReturnType<typeof vi.fn>)
      .mock.calls[0]?.[0];
    expect(sentDto.to).toBe("alice@example.com");
    expect(sentDto.subject).toContain("Xác thực");
    const match = String(sentDto.body).match(
      /\/auth\/verify-email\/([^\s"']+)/,
    );
    expect(match?.[1]).toBeTruthy();
    expect(hashActionToken(match![1]!)).toBe(createdData.tokenHash);
    expect(userSecurity.logEvent).toHaveBeenCalledWith(
      "user-1",
      USER_SECURITY_ACTIONS.AUTH_VERIFICATION_SENT,
      "SUCCESS",
      null,
    );
  });

  it("rejects resend cooldown with typed 429 AUTH_VERIFICATION_COOLDOWN AppException", async () => {
    const { service, mocks, redis } = createTestDeps();
    mocks.userFindUnique.mockResolvedValue({
      id: "user-1",
      email: "alice@example.com",
      firstName: "Alice",
      lastName: "Nguyen",
      emailVerifiedAt: null,
      preferredLanguage: "en",
    });
    (redis.set as ReturnType<typeof vi.fn>).mockResolvedValue(null);

    await expect(
      service.issueAndSendEmailVerification("user-1", {
        enforceCooldown: true,
      }),
    ).rejects.toSatisfy(
      (err: unknown) =>
        err instanceof AppException &&
        err.getStatus() === HttpStatus.TOO_MANY_REQUESTS &&
        err.code === APP_ERROR_CODES.AUTH_VERIFICATION_COOLDOWN &&
        (err.params as { seconds?: number } | undefined)?.seconds === 60,
    );
  });

  it("rejects resend daily cap with typed 429 AUTH_VERIFICATION_DAILY_LIMIT_REACHED AppException", async () => {
    const { service, mocks, redis } = createTestDeps();
    mocks.userFindUnique.mockResolvedValue({
      id: "user-1",
      email: "alice@example.com",
      firstName: "Alice",
      lastName: "Nguyen",
      emailVerifiedAt: null,
      preferredLanguage: "en",
    });
    (redis.set as ReturnType<typeof vi.fn>).mockResolvedValue("OK");
    (redis.incr as ReturnType<typeof vi.fn>).mockResolvedValue(6);

    await expect(
      service.issueAndSendEmailVerification("user-1", {
        enforceCooldown: true,
      }),
    ).rejects.toSatisfy(
      (err: unknown) =>
        err instanceof AppException &&
        err.getStatus() === HttpStatus.TOO_MANY_REQUESTS &&
        err.code === APP_ERROR_CODES.AUTH_VERIFICATION_DAILY_LIMIT_REACHED &&
        (err.params as { max?: number } | undefined)?.max === 5,
    );
  });

  it("verifies EMAIL_VERIFY token atomically and rejects reused/expired tokens", async () => {
    const { service, mocks, userSecurity } = createTestDeps();
    const rawToken = "valid-email-verify-token-12345";
    mocks.tokenFindUnique.mockResolvedValue({
      id: "tok-1",
      userId: "user-1",
      type: "EMAIL_VERIFY",
      expiresAt: new Date(Date.now() + 60_000),
      consumedAt: null,
    });
    mocks.tokenUpdateMany
      .mockResolvedValueOnce({ count: 1 })
      .mockResolvedValueOnce({ count: 0 });
    mocks.userUpdateMany.mockResolvedValue({ count: 1 });

    await expect(service.verifyEmail(rawToken)).resolves.toEqual({
      success: true,
      verified: true,
    });
    expect(mocks.tokenFindUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { tokenHash: hashActionToken(rawToken) },
      }),
    );
    expect(userSecurity.logEvent).toHaveBeenCalledWith(
      "user-1",
      USER_SECURITY_ACTIONS.AUTH_EMAIL_VERIFIED,
      "SUCCESS",
      null,
    );

    // Concurrent race / reuse where atomic updateMany affects 0 rows
    mocks.tokenUpdateMany.mockReset().mockResolvedValueOnce({ count: 0 });
    await expect(service.verifyEmail(rawToken)).rejects.toMatchObject({
      code: APP_ERROR_CODES.AUTH_ACTION_TOKEN_INVALID,
    });
  });

  it("returns identical success response for unknown email on requestPasswordReset (CWE-204)", async () => {
    const { service, mocks, emailSystem } = createTestDeps();
    mocks.userFindFirst.mockResolvedValue(null);

    await expect(
      service.requestPasswordReset("nonexistent@example.com"),
    ).resolves.toEqual({ success: true });
    expect(mocks.tokenCreate).not.toHaveBeenCalled();
    expect(emailSystem.sendSystemEmail).not.toHaveBeenCalled();
  });

  it("resets password, increments tokenVersion, and revokes all active sessions", async () => {
    const { service, mocks, userSecurity } = createTestDeps();
    const rawToken = "valid-reset-token-1234567890";
    mocks.tokenFindUnique.mockResolvedValue({
      id: "rst-1",
      userId: "user-9",
      type: "PASSWORD_RESET",
      expiresAt: new Date(Date.now() + 60_000),
      consumedAt: null,
    });
    mocks.tokenUpdateMany
      .mockResolvedValueOnce({ count: 1 })
      .mockResolvedValueOnce({ count: 0 });
    mocks.userUpdate.mockResolvedValue({ id: "user-9" });

    await expect(
      service.resetPassword(rawToken, "new-strong-password-123"),
    ).resolves.toEqual({ success: true });

    expect(mocks.userUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "user-9" },
        data: expect.objectContaining({
          tokenVersion: { increment: 1 },
        }),
      }),
    );
    expect(userSecurity.revokeAllSessions).toHaveBeenCalledWith("user-9");
    expect(userSecurity.logEvent).toHaveBeenCalledWith(
      "user-9",
      USER_SECURITY_ACTIONS.AUTH_PASSWORD_RESET_COMPLETED,
      "SUCCESS",
      null,
    );
  });

  it("logs FAILURE and throws 503 when verification email sync fallback fails", async () => {
    const { service, mocks, emailSystem, userSecurity } = createTestDeps();
    mocks.userFindUnique.mockResolvedValue({
      id: "user-1",
      email: "alice@example.com",
      firstName: "Alice",
      lastName: "Nguyen",
      emailVerifiedAt: null,
      preferredLanguage: "en",
    });
    (emailSystem.sendSystemEmail as ReturnType<typeof vi.fn>).mockResolvedValue(
      {
        success: false,
        status: "FAILED",
      },
    );

    await expect(
      service.issueAndSendEmailVerification("user-1", {
        enforceCooldown: true,
      }),
    ).rejects.toSatisfy(
      (err: unknown) =>
        err instanceof AppServiceUnavailableException &&
        err.getStatus() === HttpStatus.SERVICE_UNAVAILABLE,
    );
    expect(userSecurity.logEvent).toHaveBeenCalledWith(
      "user-1",
      USER_SECURITY_ACTIONS.AUTH_VERIFICATION_SENT,
      "WARNING",
      { reason: "EMAIL_DISPATCH_FAILED" },
    );
  });

  it("keeps uniform success response on password reset dispatch failure or thrown error (CWE-204)", async () => {
    const { service, mocks, emailSystem, userSecurity } = createTestDeps();
    mocks.userFindFirst.mockResolvedValue({
      id: "user-2",
      email: "bob@example.com",
      firstName: "Bob",
      lastName: "Tran",
      password: "hashed-password",
      preferredLanguage: "en",
    });
    (emailSystem.sendSystemEmail as ReturnType<typeof vi.fn>)
      .mockResolvedValueOnce({ success: false, status: "FAILED" })
      .mockRejectedValueOnce(new Error("SMTP down"));

    await expect(
      service.requestPasswordReset("bob@example.com"),
    ).resolves.toEqual({ success: true });
    expect(userSecurity.logEvent).toHaveBeenCalledWith(
      "user-2",
      USER_SECURITY_ACTIONS.AUTH_PASSWORD_RESET_REQUESTED,
      "WARNING",
      { reason: "EMAIL_DISPATCH_FAILED" },
    );

    await expect(
      service.requestPasswordReset("bob@example.com"),
    ).resolves.toEqual({ success: true });
  });

  it("revokes sessions inside the resetPassword transaction and propagates failures", async () => {
    const { service, mocks, prisma, userSecurity } = createTestDeps();
    const rawToken = "valid-reset-token-tx-failure-123";
    mocks.tokenFindUnique.mockResolvedValue({
      id: "rst-2",
      userId: "user-9",
      type: "PASSWORD_RESET",
      expiresAt: new Date(Date.now() + 60_000),
      consumedAt: null,
    });
    mocks.tokenUpdateMany
      .mockResolvedValueOnce({ count: 1 })
      .mockResolvedValueOnce({ count: 0 });
    mocks.userUpdate.mockResolvedValue({ id: "user-9" });
    (
      userSecurity.revokeAllSessions as ReturnType<typeof vi.fn>
    ).mockRejectedValueOnce(new Error("session update failed"));

    await expect(
      service.resetPassword(rawToken, "new-strong-password-123"),
    ).rejects.toThrow("session update failed");
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(userSecurity.logEvent).not.toHaveBeenCalledWith(
      "user-9",
      USER_SECURITY_ACTIONS.AUTH_PASSWORD_RESET_COMPLETED,
      "SUCCESS",
      null,
    );
  });
});
