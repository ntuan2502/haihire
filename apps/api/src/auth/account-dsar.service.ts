import { Inject, Injectable, Logger, Optional } from "@nestjs/common";
import { InjectQueue } from "@nestjs/bullmq";
import type { Queue } from "bullmq";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import {
  APP_ERROR_CODES,
  AUDIT_ACTIONS,
  AUDIT_RESOURCES,
  USER_SECURITY_ACTIONS,
  type DeleteAccountSchema,
  type UserDataExportPayload,
} from "@haihire/shared";
import {
  ORPHAN_CLEANUP_QUEUE,
  type OrphanCleanupJobData,
} from "../applications/orphan-cleanup.processor";
import {
  AppBadRequestException,
  AppConflictException,
  AppNotFoundException,
} from "../common/app-exception";
import { toInstant } from "../common/date.util";
import { MinioService } from "../minio/minio.service";
import {
  PrismaService,
  runWithSystemRlsBypass,
} from "../prisma/prisma.service";
import { UserSecurityService } from "./user-security.service";

const DELETED_USER_EMAIL_SNAPSHOT = "[deleted-user]";
const EXPORT_SCHEMA_VERSION = "1.0";
const EXPORT_SECURITY_LOG_LIMIT = 1000;

function toIsoString(value: Date | string | null | undefined): string {
  if (!value) return new Date(0).toISOString();
  return value instanceof Date
    ? value.toISOString()
    : new Date(value).toISOString();
}

function toNullableIsoString(
  value: Date | string | null | undefined,
): string | null {
  if (!value) return null;
  return value instanceof Date
    ? value.toISOString()
    : new Date(value).toISOString();
}

@Injectable()
export class AccountDsarService {
  private readonly logger = new Logger(AccountDsarService.name);

  constructor(
    @Inject(PrismaService)
    private readonly prisma: PrismaService,
    @Optional()
    @Inject(UserSecurityService)
    private readonly userSecurity?: UserSecurityService,
    @Optional()
    @Inject(MinioService)
    private readonly minioService?: MinioService,
    @Optional()
    @InjectQueue(ORPHAN_CLEANUP_QUEUE)
    private readonly orphanCleanupQueue?: Queue<OrphanCleanupJobData>,
  ) {}

  private getSystemBypassRunner() {
    return typeof this.prisma.withSystemRlsBypass === "function"
      ? <T>(fn: (db: PrismaService) => Promise<T>) =>
          runWithSystemRlsBypass(this.prisma, fn)
      : <T>(fn: (db: PrismaService) => Promise<T>) => fn(this.prisma);
  }

  async exportMyData(userId: string): Promise<UserDataExportPayload> {
    const runWithBypass = this.getSystemBypassRunner();

    const payload = await runWithBypass(async (tx) => {
      const user = await tx.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          avatarSource: true,
          preferredLanguage: true,
          preferredTimezone: true,
          emailVerifiedAt: true,
          termsAcceptedAt: true,
          termsVersion: true,
          privacyAcceptedAt: true,
          privacyVersion: true,
          createdAt: true,
          updatedAt: true,
        },
      });
      if (!user) {
        throw new AppNotFoundException(
          APP_ERROR_CODES.RESOURCE_NOT_FOUND,
          "User not found",
        );
      }

      const memberships =
        typeof tx.organizationMember?.findMany === "function"
          ? await tx.organizationMember.findMany({
              where: { userId },
              select: {
                organizationId: true,
                role: true,
                createdAt: true,
                lastAccessedAt: true,
              },
            })
          : [];

      const ownedOrgs =
        typeof tx.organization?.findMany === "function"
          ? await tx.organization.findMany({
              where: { ownerId: userId },
              select: {
                id: true,
                name: true,
                slug: true,
                ownerId: true,
                deletedAt: true,
                createdAt: true,
              },
            })
          : [];

      const memberOrgIds = memberships.map((m) => m.organizationId);
      const memberOrgs =
        memberOrgIds.length > 0 &&
        typeof tx.organization?.findMany === "function"
          ? await tx.organization.findMany({
              where: { id: { in: memberOrgIds } },
              select: {
                id: true,
                name: true,
                slug: true,
                ownerId: true,
                deletedAt: true,
                createdAt: true,
              },
            })
          : [];

      const orgMap = new Map<
        string,
        {
          id: string;
          name: string;
          slug: string;
          ownerId: string;
          deletedAt: Date | string | null;
          createdAt: Date | string;
        }
      >();
      for (const org of [...ownedOrgs, ...memberOrgs]) {
        orgMap.set(org.id, org);
      }

      const orgEntries = new Map<
        string,
        UserDataExportPayload["organizations"][number]
      >();
      for (const m of memberships) {
        const org = orgMap.get(m.organizationId);
        if (!org) continue;
        orgEntries.set(org.id, {
          organizationId: org.id,
          name: org.name,
          slug: org.slug,
          role: m.role,
          isOwner: org.ownerId === userId,
          deletedAt: toNullableIsoString(org.deletedAt),
          joinedAt: toIsoString(m.createdAt),
          lastAccessedAt: toNullableIsoString(m.lastAccessedAt),
        });
      }
      for (const org of ownedOrgs) {
        if (!orgEntries.has(org.id)) {
          orgEntries.set(org.id, {
            organizationId: org.id,
            name: org.name,
            slug: org.slug,
            role: "ADMIN",
            isOwner: true,
            deletedAt: toNullableIsoString(org.deletedAt),
            joinedAt: toIsoString(org.createdAt),
            lastAccessedAt: null,
          });
        }
      }

      const sessions =
        typeof tx.userSession?.findMany === "function"
          ? await tx.userSession.findMany({
              where: { userId },
              orderBy: { createdAt: "desc" },
              select: {
                id: true,
                ipAddress: true,
                userAgent: true,
                createdAt: true,
                lastActiveAt: true,
                expiresAt: true,
                revokedAt: true,
              },
            })
          : [];

      const securityLogs =
        typeof tx.userSecurityLog?.findMany === "function"
          ? await tx.userSecurityLog.findMany({
              where: { userId },
              orderBy: { createdAt: "desc" },
              take: EXPORT_SECURITY_LOG_LIMIT,
              select: {
                id: true,
                action: true,
                status: true,
                ipAddress: true,
                userAgent: true,
                requestId: true,
                metadata: true,
                createdAt: true,
              },
            })
          : [];

      const notificationPreferences =
        typeof tx.notificationPreference?.findMany === "function"
          ? await tx.notificationPreference.findMany({
              where: { userId },
              select: {
                organizationId: true,
                applicationWebsite: true,
                interviewWebsite: true,
                applicationEmail: true,
                interviewEmail: true,
              },
            })
          : [];

      return {
        exportedAt: toInstant().toISOString(),
        schemaVersion: EXPORT_SCHEMA_VERSION,
        user: {
          id: user.id,
          email: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
          avatarSource: user.avatarSource,
          preferredLanguage: user.preferredLanguage ?? null,
          preferredTimezone: user.preferredTimezone ?? null,
          emailVerifiedAt: toNullableIsoString(user.emailVerifiedAt),
          termsAcceptedAt: toNullableIsoString(user.termsAcceptedAt),
          termsVersion: user.termsVersion ?? null,
          privacyAcceptedAt: toNullableIsoString(user.privacyAcceptedAt),
          privacyVersion: user.privacyVersion ?? null,
          createdAt: toIsoString(user.createdAt),
          updatedAt: toIsoString(user.updatedAt),
        },
        organizations: Array.from(orgEntries.values()),
        sessions: sessions.map((s) => ({
          id: s.id,
          ipAddress: s.ipAddress ?? null,
          userAgent: s.userAgent ?? null,
          createdAt: toIsoString(s.createdAt),
          lastActiveAt: toIsoString(s.lastActiveAt),
          expiresAt: toIsoString(s.expiresAt),
          revokedAt: toNullableIsoString(s.revokedAt),
        })),
        securityLogs: securityLogs.map((log) => ({
          id: log.id,
          action: log.action,
          status: log.status,
          ipAddress: log.ipAddress ?? null,
          userAgent: log.userAgent ?? null,
          requestId: log.requestId ?? null,
          metadata:
            log.metadata && typeof log.metadata === "object"
              ? (log.metadata as Record<string, unknown>)
              : null,
          createdAt: toIsoString(log.createdAt),
        })),
        notificationPreferences: notificationPreferences.map((pref) => ({
          organizationId: pref.organizationId,
          applicationWebsite: Boolean(pref.applicationWebsite),
          interviewWebsite: Boolean(pref.interviewWebsite),
          applicationEmail: Boolean(pref.applicationEmail),
          interviewEmail: Boolean(pref.interviewEmail),
        })),
      };
    });

    await this.userSecurity?.logEvent(
      userId,
      USER_SECURITY_ACTIONS.ACCOUNT_DATA_EXPORTED,
      "SUCCESS",
      { schemaVersion: EXPORT_SCHEMA_VERSION },
    );

    return payload;
  }

  async deleteMyAccount(
    userId: string,
    dto: DeleteAccountSchema,
  ): Promise<{ success: true; purgedOrganizationsCount: number }> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        password: true,
        avatarObjectKey: true,
      },
    });
    if (!user) {
      throw new AppNotFoundException(
        APP_ERROR_CODES.RESOURCE_NOT_FOUND,
        "User not found",
      );
    }

    const isPasswordValid =
      Boolean(user.password) &&
      (await bcrypt.compare(dto.password, user.password as string));
    if (!isPasswordValid) {
      await this.userSecurity?.logEvent(
        userId,
        USER_SECURITY_ACTIONS.ACCOUNT_DELETED,
        "WARNING",
        { reason: "invalid_password" },
      );
      throw new AppBadRequestException(
        APP_ERROR_CODES.INVALID_CURRENT_PASSWORD,
        "Current password is incorrect",
      );
    }

    const runWithBypass = this.getSystemBypassRunner();
    const now = toInstant();

    const { deletedOrgIds: purgedOrgIds, avatarObjectKey } =
      await runWithBypass(async (tx) => {
        if (typeof (tx as { $queryRaw?: unknown }).$queryRaw === "function") {
          await tx.$queryRaw`SELECT "id" FROM "user" WHERE "id" = ${userId} FOR UPDATE`;
        }

        const lockedUser = await tx.user.findUnique({
          where: { id: userId },
          select: { avatarObjectKey: true },
        });

        const ownedOrgs = await tx.organization.findMany({
          where: { ownerId: userId },
          select: { id: true, deletedAt: true },
        });

        const activeOwned = ownedOrgs.filter((org) => !org.deletedAt);
        if (activeOwned.length > 0) {
          throw new AppConflictException(
            APP_ERROR_CODES.ACCOUNT_DELETE_ACTIVE_ORG_OWNER,
            "Transfer ownership or delete your active organizations before deleting your account.",
            { activeOrganizationCount: activeOwned.length },
          );
        }

        const softDeletedOwned = ownedOrgs.filter((org) =>
          Boolean(org.deletedAt),
        );
        if (softDeletedOwned.length > 0 && !dto.purgeSoftDeletedOrganizations) {
          throw new AppConflictException(
            APP_ERROR_CODES.ACCOUNT_DELETE_TRASH_ORG_CONFIRM_REQUIRED,
            "Confirm permanent deletion of your deleted organizations before deleting your account.",
            { softDeletedOrganizationCount: softDeletedOwned.length },
          );
        }

        const deletedOrgIds: string[] = [];
        for (const org of softDeletedOwned) {
          if (typeof (tx as { $queryRaw?: unknown }).$queryRaw === "function") {
            await tx.$queryRaw`SELECT "id" FROM "organization" WHERE "id" = ${org.id} FOR UPDATE`;
          }
          const lockedOrg = await tx.organization.findFirst({
            where: { id: org.id },
            select: { id: true, ownerId: true, deletedAt: true },
          });
          if (!lockedOrg || lockedOrg.ownerId !== userId) {
            continue;
          }
          if (!lockedOrg.deletedAt) {
            throw new AppConflictException(
              APP_ERROR_CODES.ACCOUNT_DELETE_ACTIVE_ORG_OWNER,
              "Transfer ownership or delete your active organizations before deleting your account.",
              { activeOrganizationCount: 1 },
            );
          }
          if (typeof tx.emailLog?.deleteMany === "function") {
            await tx.emailLog.deleteMany({ where: { organizationId: org.id } });
          }
          if (typeof tx.activityLog?.deleteMany === "function") {
            await tx.activityLog.deleteMany({
              where: { organizationId: org.id },
            });
          }
          if (typeof tx.organizationAuditLog?.deleteMany === "function") {
            await tx.organizationAuditLog.deleteMany({
              where: { organizationId: org.id },
            });
          }
          if (typeof tx.platformAuditLog?.create === "function") {
            await tx.platformAuditLog.create({
              data: {
                id: crypto.randomUUID(),
                organizationId: org.id,
                actorId: "SYSTEM",
                action: AUDIT_ACTIONS.ORG_PERMANENTLY_DELETED,
                resource: AUDIT_RESOURCES.ORGANIZATION,
                metadata: { reason: "account-deletion" },
              },
            });
          }
          await tx.organization.delete({ where: { id: org.id } });
          deletedOrgIds.push(org.id);
        }

        if (typeof tx.inviteLinkUsage?.updateMany === "function") {
          await tx.inviteLinkUsage.updateMany({
            where: { userId },
            data: { userEmailSnapshot: DELETED_USER_EMAIL_SNAPSHOT },
          });
        }

        if (typeof tx.organizationAuditLog?.updateMany === "function") {
          await tx.organizationAuditLog.updateMany({
            where: { actorId: userId },
            data: { actorNameSnapshot: null, actorEmailSnapshot: null },
          });
        }

        if (typeof tx.userSession?.updateMany === "function") {
          await tx.userSession.updateMany({
            where: { userId, revokedAt: null },
            data: { revokedAt: now },
          });
        }

        await tx.user.delete({ where: { id: userId } });

        return {
          deletedOrgIds,
          avatarObjectKey: lockedUser?.avatarObjectKey ?? null,
        };
      });

    // Post-commit best-effort S3 cleanup for purged org prefixes and user avatar
    for (const orgId of purgedOrgIds) {
      if (typeof this.minioService?.deleteTenantPrefix === "function") {
        try {
          await this.minioService.deleteTenantPrefix(orgId);
        } catch (err) {
          this.logger.warn(
            `Failed to delete S3 prefix for purged org '${orgId}': ${err instanceof Error ? err.message : String(err)}`,
          );
        }
      }
    }

    if (avatarObjectKey) {
      try {
        if (
          this.orphanCleanupQueue &&
          typeof this.orphanCleanupQueue.add === "function"
        ) {
          await this.orphanCleanupQueue.add(
            "cleanup",
            {
              objectName: avatarObjectKey,
              reason: "account-deletion-avatar-cleanup",
              enqueuedAt: now.toISOString(),
            },
            {
              attempts: 5,
              backoff: { type: "exponential", delay: 3000 },
              removeOnComplete: true,
            },
          );
        } else if (typeof this.minioService?.deleteFile === "function") {
          await this.minioService.deleteFile(avatarObjectKey);
        }
      } catch (err) {
        this.logger.warn(
          `Failed to clean up avatar object for deleted user: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }

    return {
      success: true,
      purgedOrganizationsCount: purgedOrgIds.length,
    };
  }
}
