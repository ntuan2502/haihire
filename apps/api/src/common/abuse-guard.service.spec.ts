import { HttpStatus } from "@nestjs/common";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { APP_ERROR_CODES } from "@haihire/shared";
import { env } from "../config/env";
import { AbuseGuardService } from "./abuse-guard.service";
import type { PrismaService } from "../prisma/prisma.service";
import type { MinioService } from "../minio/minio.service";
import type Redis from "ioredis";

describe("AbuseGuardService", () => {
  const originalRequireEmail = env.REQUIRE_EMAIL_VERIFICATION;
  const originalMaxOrgs = env.MAX_OWNED_ORGS_PER_USER;
  const originalMaxStorage = env.MAX_ORG_STORAGE_MB;
  const originalMaxInvites = env.MAX_INVITE_EMAILS_PER_ORG_PER_DAY;

  beforeEach(() => {
    vi.clearAllMocks();
    env.REQUIRE_EMAIL_VERIFICATION = true;
    env.MAX_OWNED_ORGS_PER_USER = 3;
    env.MAX_ORG_STORAGE_MB = 10;
    env.MAX_INVITE_EMAILS_PER_ORG_PER_DAY = 2;
  });

  afterEach(() => {
    env.REQUIRE_EMAIL_VERIFICATION = originalRequireEmail;
    env.MAX_OWNED_ORGS_PER_USER = originalMaxOrgs;
    env.MAX_ORG_STORAGE_MB = originalMaxStorage;
    env.MAX_INVITE_EMAILS_PER_ORG_PER_DAY = originalMaxInvites;
  });

  function createService() {
    const userFindUnique = vi.fn();
    const orgCount = vi.fn();
    const queryRaw = vi.fn().mockResolvedValue([]);
    const prisma = {
      user: { findUnique: userFindUnique },
      organization: { count: orgCount },
      $queryRaw: queryRaw,
    } as unknown as PrismaService;
    const minio = {
      getTenantUsageBytes: vi.fn().mockResolvedValue(0),
    } as unknown as MinioService;
    const redis = {
      incr: vi.fn().mockResolvedValue(1),
      expire: vi.fn().mockResolvedValue(1),
    } as unknown as Redis;
    return {
      service: new AbuseGuardService(prisma, minio, redis),
      userFindUnique,
      orgCount,
      queryRaw,
      minio,
      redis,
    };
  }

  it("blocks unverified users when REQUIRE_EMAIL_VERIFICATION is enabled", async () => {
    const { service, userFindUnique } = createService();
    userFindUnique.mockResolvedValue({ emailVerifiedAt: null });

    await expect(
      service.assertUserEmailVerified("user-1"),
    ).rejects.toMatchObject({
      code: APP_ERROR_CODES.AUTH_EMAIL_NOT_VERIFIED,
    });

    userFindUnique.mockResolvedValue({ emailVerifiedAt: new Date() });
    await expect(
      service.assertUserEmailVerified("user-1"),
    ).resolves.toBeUndefined();
  });

  it("locks user row and rejects creating organizations above MAX_OWNED_ORGS_PER_USER", async () => {
    const { service, userFindUnique, orgCount, queryRaw } = createService();
    userFindUnique.mockResolvedValue({ emailVerifiedAt: new Date() });
    orgCount.mockResolvedValue(3);

    await expect(
      service.assertCanCreateOrganization("user-1"),
    ).rejects.toMatchObject({
      code: APP_ERROR_CODES.ORG_MAX_OWNED_LIMIT_REACHED,
      params: { max: 3 },
    });
    expect(userFindUnique).toHaveBeenCalledTimes(1);
    expect(queryRaw).toHaveBeenCalledTimes(1);
  });

  it("skips duplicate user email lookup when skipEmailVerificationCheck is true", async () => {
    const { service, userFindUnique, orgCount, queryRaw } = createService();
    orgCount.mockResolvedValue(0);

    await expect(
      service.assertCanCreateOrganization("user-1", undefined, {
        skipEmailVerificationCheck: true,
      }),
    ).resolves.toBeUndefined();
    expect(userFindUnique).not.toHaveBeenCalled();
    expect(queryRaw).toHaveBeenCalledTimes(1);
  });

  it("still locks user row FOR UPDATE when tx is provided even if MAX_OWNED_ORGS_PER_USER is 0", async () => {
    env.MAX_OWNED_ORGS_PER_USER = 0;
    const { service, orgCount } = createService();
    const txQueryRaw = vi.fn().mockResolvedValue([]);
    const tx = {
      $queryRaw: txQueryRaw,
      organization: { count: orgCount },
    } as unknown as PrismaService;

    await expect(
      service.assertCanCreateOrganization("user-1", tx, {
        skipEmailVerificationCheck: true,
      }),
    ).resolves.toBeUndefined();
    expect(txQueryRaw).toHaveBeenCalledTimes(1);
    expect(orgCount).not.toHaveBeenCalled();
  });

  it("rejects uploads exceeding MAX_ORG_STORAGE_MB with 413 ORG_STORAGE_QUOTA_EXCEEDED", async () => {
    const { service, minio } = createService();
    (minio.getTenantUsageBytes as ReturnType<typeof vi.fn>).mockResolvedValue(
      9 * 1024 * 1024,
    );

    await expect(
      service.assertOrgStorageQuota("org-1", 2 * 1024 * 1024),
    ).rejects.toSatisfy(
      (err: unknown) =>
        typeof err === "object" &&
        err !== null &&
        (err as { code?: string }).code ===
          APP_ERROR_CODES.ORG_STORAGE_QUOTA_EXCEEDED &&
        (err as { getStatus?: () => number }).getStatus?.() ===
          HttpStatus.PAYLOAD_TOO_LARGE,
    );
  });

  it("enforces daily invite email quota per organization using atomic Redis INCR", async () => {
    const { service, redis } = createService();
    (redis.incr as ReturnType<typeof vi.fn>)
      .mockResolvedValueOnce(1)
      .mockResolvedValueOnce(2)
      .mockResolvedValueOnce(3);

    await expect(
      service.assertOrgDailyInviteEmailQuota("org-1"),
    ).resolves.toBeUndefined();
    expect(redis.expire).toHaveBeenCalledTimes(1);

    await expect(
      service.assertOrgDailyInviteEmailQuota("org-1"),
    ).resolves.toBeUndefined();

    await expect(
      service.assertOrgDailyInviteEmailQuota("org-1"),
    ).rejects.toSatisfy(
      (err: unknown) =>
        typeof err === "object" &&
        err !== null &&
        (err as { code?: string }).code ===
          APP_ERROR_CODES.ORG_INVITE_DAILY_LIMIT_REACHED &&
        (err as { getStatus?: () => number }).getStatus?.() ===
          HttpStatus.TOO_MANY_REQUESTS,
    );
  });

  it("fails closed with 503 when Redis invite quota check fails (CWE-636)", async () => {
    const { service, redis } = createService();
    (redis.incr as ReturnType<typeof vi.fn>).mockRejectedValueOnce(
      new Error("Redis connection lost"),
    );

    await expect(
      service.assertOrgDailyInviteEmailQuota("org-1"),
    ).rejects.toSatisfy(
      (err: unknown) =>
        typeof err === "object" &&
        err !== null &&
        (err as { getStatus?: () => number }).getStatus?.() ===
          HttpStatus.SERVICE_UNAVAILABLE,
    );
  });
});
