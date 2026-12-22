import {
  HttpException,
  Inject,
  Injectable,
  Logger,
  Optional,
} from "@nestjs/common";
import crypto from "node:crypto";
import { extname } from "node:path";
import {
  PrismaService,
  runInTransaction,
  runWithSystemRlsBypass,
  runWithTenantRls,
} from "../../prisma/prisma.service";
import { toInstant } from "../../common/date.util";
import { isPrismaUniqueConstraintError } from "../../common/prisma-error.util";
import {
  AppBadRequestException,
  AppConflictException,
  AppForbiddenException,
  AppNotFoundException,
  AppServiceUnavailableException,
} from "../../common/app-exception";
import {
  APP_ERROR_CODES,
  canonicalizeTimezone,
  formatUserDisplayName,
  getSoftDeleteDaysRemaining,
  getSoftDeleteExpiresAt,
  getSoftDeleteRecoveryCutoff,
  hasPermission,
  isWithinSoftDeleteRecoveryWindow,
  normalizeOrgLocalization,
  Role,
  type CreateOrganizationSchema,
  type DeletedOrganizationItem,
  type OrganizationLocalizationSettings,
  type UpdateOrganizationSchema,
} from "@haihire/shared";
import { OrganizationsAuditLogService } from "./organizations-audit-log.service";
import { computeAuditDiff } from "../../common/audit-diff.util";
import { EventsService } from "../../events/events.service";
import { MinioService, type UploadResult } from "../../minio/minio.service";
import { AbuseGuardService } from "../../common/abuse-guard.service";
import { fixUtf8String } from "../../common/doc-utils";
import {
  ALLOWED_LOGO_EXTENSIONS,
  ALLOWED_LOGO_MIME_TYPES,
  sanitizeFilename,
  validateUploadedLogoFile,
} from "../../common/upload-utils";
import {
  attachOrganizationLogoUrl,
  getPreferredMembershipOrderBy,
  getPreferredOwnedOrgOrderBy,
} from "../organization-logo.util";
import {
  ORG_CORE_SELECT,
  ORG_PUBLIC_SELECT,
} from "../../common/tenant-membership.util";

@Injectable()
export class OrganizationsCoreService {
  private readonly logger = new Logger(OrganizationsCoreService.name);
  constructor(
    @Inject(PrismaService)
    private readonly prisma: PrismaService,
    @Optional()
    @Inject(OrganizationsAuditLogService)
    private readonly auditLog?: OrganizationsAuditLogService,
    @Optional()
    @Inject(EventsService)
    private readonly eventsService?: EventsService,
    @Optional()
    @Inject(MinioService)
    private readonly minioService?: MinioService,
    @Optional()
    @Inject(AbuseGuardService)
    private readonly abuseGuard?: AbuseGuardService,
  ) {}

  private withLocalization<
    T extends {
      id: string;
      logoObjectKey?: string | null;
      logoMimeType?: string | null;
      logoUpdatedAt?: Date | string | null;
    } & Partial<Record<keyof OrganizationLocalizationSettings, unknown>>,
  >(
    org: T,
  ): Omit<
    T,
    | keyof OrganizationLocalizationSettings
    | "logoObjectKey"
    | "logoMimeType"
    | "logoUpdatedAt"
  > &
    OrganizationLocalizationSettings & { logoUrl: string | null } {
    const withUrl = attachOrganizationLogoUrl(org);
    return {
      ...withUrl,
      ...normalizeOrgLocalization(org),
    } as Omit<
      T,
      | keyof OrganizationLocalizationSettings
      | "logoObjectKey"
      | "logoMimeType"
      | "logoUpdatedAt"
    > &
      OrganizationLocalizationSettings & { logoUrl: string | null };
  }

  async create(userId: string, dto: CreateOrganizationSchema) {
    await this.abuseGuard?.assertUserEmailVerified(userId);
    const normalizedSlug = dto.slug.toLowerCase().trim();

    const recoveryCutoff = getSoftDeleteRecoveryCutoff();
    const existing = await this.prisma.organization.findFirst({
      where: {
        slug: normalizedSlug,
        OR: [{ deletedAt: null }, { deletedAt: { gte: recoveryCutoff } }],
      },
      select: { id: true, slug: true },
    });

    if (existing) {
      throw new AppConflictException(
        APP_ERROR_CODES.ORG_SLUG_ALREADY_EXISTS,
        `Organization with slug '${normalizedSlug}' already exists. Please choose a different slug.`,
        { slug: normalizedSlug },
      );
    }

    const organizationId = crypto.randomUUID();
    const now = toInstant();
    let org;
    try {
      const executeCreateTx =
        typeof this.prisma.withTenantRls === "function"
          ? <T>(fn: (tx: PrismaService) => Promise<T>) =>
              this.prisma.withTenantRls(organizationId, fn)
          : <T>(fn: (tx: PrismaService) => Promise<T>) =>
              runInTransaction(this.prisma, fn);
      org = await executeCreateTx(async (tx) => {
        await this.abuseGuard?.assertCanCreateOrganization(userId, tx, {
          skipEmailVerificationCheck: true,
        });
        const createdOrg = await tx.organization.create({
          data: {
            id: organizationId,
            name: dto.name.trim(),
            slug: normalizedSlug,
            ownerId: userId,
            updatedAt: now,
          },
          select: ORG_CORE_SELECT,
        });

        // Record membership in OrganizationMember
        await tx.organizationMember.upsert({
          where: {
            organizationId_userId: {
              organizationId: createdOrg.id,
              userId,
            },
          },
          create: {
            id: crypto.randomUUID(),
            organizationId: createdOrg.id,
            userId,
            role: "ADMIN",
            lastAccessedAt: now,
            updatedAt: now,
          },
          update: {
            role: "ADMIN",
            lastAccessedAt: now,
            updatedAt: now,
          },
        });

        await this.auditLog?.logOrg(
          createdOrg.id,
          userId,
          "ORG_CREATED",
          "ORGANIZATION",
          { organizationName: createdOrg.name, slug: createdOrg.slug },
          tx as unknown as PrismaService,
          { targetId: createdOrg.id, targetLabel: createdOrg.name },
        );

        return createdOrg;
      });
    } catch (error: unknown) {
      if (isPrismaUniqueConstraintError(error)) {
        throw new AppConflictException(
          APP_ERROR_CODES.ORG_SLUG_ALREADY_EXISTS,
          `Organization with slug '${normalizedSlug}' already exists. Please choose a different slug.`,
          { slug: normalizedSlug },
        );
      }
      throw error;
    }

    if (!org) {
      throw new AppNotFoundException(
        APP_ERROR_CODES.ORG_NOT_FOUND,
        "Failed to retrieve created organization",
      );
    }

    return {
      organization: this.withLocalization(org),
      message: "Organization created successfully",
    };
  }

  async getMyOrg(userId: string, activeOrgId?: string | null) {
    const user = await this.prisma.user.findFirst({
      where: { id: userId },
    });
    const legacyOrgId = (user as unknown as { organizationId?: string | null })
      ?.organizationId;
    if (
      user &&
      "organizationId" in user &&
      legacyOrgId === null &&
      !activeOrgId
    ) {
      return null;
    }

    if (activeOrgId) {
      const resolvedActiveOrg = await runWithSystemRlsBypass(
        this.prisma,
        async (tx) => {
          const org = await tx.organization.findFirst({
            where: { id: activeOrgId, deletedAt: null },
            select: ORG_CORE_SELECT,
          });
          if (org) {
            const isOwner = Boolean(org.ownerId === userId);
            const member =
              typeof tx.organizationMember?.findFirst === "function"
                ? await tx.organizationMember.findFirst({
                    where: { organizationId: activeOrgId, userId },
                    select: { id: true },
                  })
                : null;
            if (
              isOwner ||
              member ||
              legacyOrgId === activeOrgId ||
              typeof tx.organizationMember?.findFirst !== "function"
            ) {
              return org;
            }
          }
          return null;
        },
      );
      return resolvedActiveOrg
        ? this.withLocalization(resolvedActiveOrg)
        : null;
    }

    const fallbackOrg = await runWithSystemRlsBypass(
      this.prisma,
      async (tx) => {
        const member = await tx.organizationMember.findFirst({
          where: { userId, organization: { deletedAt: null } },
          orderBy: getPreferredMembershipOrderBy(),
          select: {
            organizationId: true,
            organization: { select: { deletedAt: true } },
          },
        });
        const memberOrg = (
          member as {
            organization?: { deletedAt?: Date | string | null } | null;
          } | null
        )?.organization;
        const orgId =
          (!memberOrg?.deletedAt ? member?.organizationId : undefined) ||
          legacyOrgId;
        if (orgId) {
          const org = await tx.organization.findFirst({
            where: { id: orgId, deletedAt: null },
            select: ORG_CORE_SELECT,
          });
          if (org) return org;
        }

        if (
          typeof tx.organizationMember?.findMany === "function" &&
          typeof tx.organization?.findMany === "function"
        ) {
          const memberships = await tx.organizationMember.findMany({
            where: { userId, organization: { deletedAt: null } },
            orderBy: getPreferredMembershipOrderBy(),
            select: { organizationId: true },
          });
          const memberIds = memberships.map((m) => m.organizationId);
          if (memberIds.length > 0) {
            const activeOrgs = await tx.organization.findMany({
              where: { id: { in: memberIds }, deletedAt: null },
              select: ORG_CORE_SELECT,
            });
            const orgMap = new Map(activeOrgs.map((o) => [o.id, o]));
            for (const m of memberships) {
              const activeOrg = orgMap.get(m.organizationId);
              if (activeOrg) return activeOrg;
            }
          }
        }

        return tx.organization.findFirst({
          where: { ownerId: userId, deletedAt: null },
          orderBy: getPreferredOwnedOrgOrderBy(),
          select: ORG_CORE_SELECT,
        });
      },
    );
    return fallbackOrg ? this.withLocalization(fallbackOrg) : null;
  }

  async getMyOrgs(userId: string) {
    return runWithSystemRlsBypass(this.prisma, async (tx) => {
      const ownedOrgs = await tx.organization.findMany({
        where: { ownerId: userId, deletedAt: null },
        orderBy: getPreferredOwnedOrgOrderBy(),
        select: ORG_CORE_SELECT,
      });

      const userMemberships = await tx.organizationMember.findMany({
        where: { userId, organization: { deletedAt: null } },
        select: {
          id: true,
          organizationId: true,
          role: true,
          organization: { select: { deletedAt: true } },
        },
      });

      const activeMemberships = userMemberships.filter((m) => {
        const org = (
          m as {
            organization?: { deletedAt?: Date | string | null } | null;
          }
        ).organization;
        return !org?.deletedAt;
      });

      const memberOrgIds = [
        ...new Set(activeMemberships.map((m) => m.organizationId)),
      ].filter((id) => !ownedOrgs.some((o) => o.id === id));

      const memberOrgs =
        memberOrgIds.length > 0
          ? await tx.organization.findMany({
              where: { id: { in: memberOrgIds }, deletedAt: null },
              orderBy: getPreferredOwnedOrgOrderBy(),
              select: ORG_CORE_SELECT,
            })
          : [];

      return [...ownedOrgs, ...memberOrgs].map((o) => this.withLocalization(o));
    });
  }

  async switchOrg(userId: string, targetOrgId: string) {
    const user = await this.prisma.user.findFirst({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
      },
    });

    if (!user) {
      throw new AppNotFoundException(
        APP_ERROR_CODES.RESOURCE_NOT_FOUND,
        "User not found",
      );
    }

    const org = await this.prisma.organization.findFirst({
      where: { id: targetOrgId },
      select: { ...ORG_CORE_SELECT, deletedAt: true },
    });

    if (!org) {
      throw new AppNotFoundException(
        APP_ERROR_CODES.ORG_NOT_FOUND,
        "Organization not found",
      );
    }

    if (org.deletedAt) {
      throw new AppNotFoundException(
        APP_ERROR_CODES.ORG_DELETED,
        "This organization has been deleted and can be restored from Deleted Organizations.",
        { organizationId: org.id },
      );
    }

    const { deletedAt: _deletedAt, ...activeOrg } = org;

    const isOwner = Boolean(org.ownerId && org.ownerId === userId);
    const targetRole = await runWithTenantRls(
      this.prisma,
      targetOrgId,
      async (tx) => {
        const membership = await tx.organizationMember.findFirst({
          where: { organizationId: targetOrgId, userId },
          select: {
            id: true,
            role: true,
          },
        });

        if (!isOwner && !membership) {
          throw new AppForbiddenException(
            APP_ERROR_CODES.ORG_FORBIDDEN_ACTION,
            "You do not have access to this organization. Please join via an invite link.",
            { organizationId: targetOrgId },
          );
        }

        const resolvedRole = isOwner ? "ADMIN" : membership?.role || "MEMBER";
        const now = toInstant();

        if (isOwner && !membership) {
          await tx.organizationMember.upsert({
            where: {
              organizationId_userId: {
                organizationId: targetOrgId,
                userId,
              },
            },
            create: {
              id: crypto.randomUUID(),
              organizationId: targetOrgId,
              userId,
              role: "ADMIN",
              lastAccessedAt: now,
              updatedAt: now,
            },
            update: {
              role: "ADMIN",
              lastAccessedAt: now,
              updatedAt: now,
            },
          });
        } else if (
          membership &&
          typeof tx.organizationMember?.updateMany === "function"
        ) {
          await tx.organizationMember.updateMany({
            where: { organizationId: targetOrgId, userId },
            data: { lastAccessedAt: now },
          });
        }

        return resolvedRole;
      },
    );

    const normalizedOrg = this.withLocalization(activeOrg);

    this.eventsService?.emit({
      type: "ORG_UPDATED",
      targetUserId: userId,
      organizationId: org.id,
    });

    return {
      success: true,
      organization: normalizedOrg,
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        organizationId: org.id,
        role: targetRole,
        name: formatUserDisplayName(user, normalizedOrg.nameDisplayOrder),
        organization: normalizedOrg,
        isOwner,
      },
    };
  }

  private async resolveAndAuthorizeOrgUpdate(
    userId: string,
    activeOrgId?: string | null,
  ) {
    let orgId = activeOrgId || null;
    let fallbackMemberRole: string | undefined;

    if (!orgId) {
      const resolvedFallback = await runWithSystemRlsBypass(
        this.prisma,
        async (tx) => {
          const userMember = await tx.organizationMember.findFirst({
            where: { userId, organization: { deletedAt: null } },
            orderBy: getPreferredMembershipOrderBy(),
            select: {
              organizationId: true,
              role: true,
              organization: { select: { deletedAt: true } },
            },
          });
          const ownedOrg = await tx.organization.findFirst({
            where: { ownerId: userId, deletedAt: null },
            orderBy: getPreferredOwnedOrgOrderBy(),
            select: { id: true },
          });
          const user = await tx.user.findFirst({
            where: { id: userId },
          });
          const legacyOrgId = (user as unknown as { organizationId?: string })
            ?.organizationId;
          const activeMemberOrgId = !(
            userMember as {
              organization?: { deletedAt?: Date | string | null } | null;
            } | null
          )?.organization?.deletedAt
            ? userMember?.organizationId
            : undefined;
          return {
            orgId: activeMemberOrgId || ownedOrg?.id || legacyOrgId || null,
            role:
              userMember?.role || (user as unknown as { role?: string })?.role,
          };
        },
      );
      orgId = resolvedFallback.orgId;
      fallbackMemberRole = resolvedFallback.role;
    }

    if (!orgId) {
      throw new AppNotFoundException(
        APP_ERROR_CODES.ORG_USER_NO_ORG,
        "User is not associated with an organization",
      );
    }

    const currentOrg = await this.prisma.organization.findFirst({
      where: { id: orgId, deletedAt: null },
      select: {
        id: true,
        name: true,
        slug: true,
        ownerId: true,
        logoObjectKey: true,
        defaultLanguage: true,
        timezone: true,
        dateFormat: true,
        timeFormat: true,
        nameDisplayOrder: true,
        defaultCurrency: true,
      },
    });

    if (!currentOrg) {
      throw new AppNotFoundException(
        APP_ERROR_CODES.ORG_NOT_FOUND,
        "Organization not found",
      );
    }

    const isOwnerOfCurrentOrg = Boolean(currentOrg.ownerId === userId);
    let userRole = isOwnerOfCurrentOrg
      ? "ADMIN"
      : fallbackMemberRole || "MEMBER";

    if (typeof this.prisma.organizationMember?.findFirst === "function") {
      const activeMember = await this.prisma.organizationMember.findFirst({
        where: { organizationId: orgId, userId },
        select: { role: true },
      });
      if (!isOwnerOfCurrentOrg && !activeMember && !fallbackMemberRole) {
        throw new AppForbiddenException(
          APP_ERROR_CODES.ORG_FORBIDDEN_ACTION,
          "You do not belong to this organization.",
        );
      }
      if (!isOwnerOfCurrentOrg && activeMember?.role) {
        userRole = activeMember.role;
      }
    }

    const rolePermOverride =
      !isOwnerOfCurrentOrg &&
      userRole !== "ADMIN" &&
      typeof this.prisma.organizationRolePermission?.findFirst === "function"
        ? await this.prisma.organizationRolePermission.findFirst({
            where: {
              organizationId: orgId,
              role: userRole as Role,
              permission: "org:update",
            },
            select: { granted: true },
          })
        : null;
    const canUpdateOrg =
      isOwnerOfCurrentOrg ||
      userRole === "ADMIN" ||
      (rolePermOverride
        ? rolePermOverride.granted
        : hasPermission(userRole as Role, "org:update"));

    if (!canUpdateOrg) {
      throw new AppForbiddenException(
        APP_ERROR_CODES.FORBIDDEN_READ_ONLY,
        "Members have read-only access. Only Admins can perform this action.",
      );
    }

    return { orgId, currentOrg };
  }

  async updateMyOrg(
    userId: string,
    dto: UpdateOrganizationSchema,
    activeOrgId?: string | null,
  ) {
    const { orgId, currentOrg } = await this.resolveAndAuthorizeOrgUpdate(
      userId,
      activeOrgId,
    );

    const normalizedSlug = dto.slug ? dto.slug.toLowerCase().trim() : undefined;

    const updateData: {
      name?: string;
      slug?: string;
      defaultLanguage?: string;
      timezone?: string;
      dateFormat?: string;
      timeFormat?: string;
      nameDisplayOrder?: string;
      defaultCurrency?: string;
      rejectedApplicationRetentionDays?: number;
    } = {};
    if (dto.name) updateData.name = dto.name.trim();
    if (normalizedSlug) updateData.slug = normalizedSlug;
    if (dto.rejectedApplicationRetentionDays !== undefined) {
      updateData.rejectedApplicationRetentionDays =
        dto.rejectedApplicationRetentionDays;
    }

    const localizationKeys = [
      "defaultLanguage",
      "timezone",
      "dateFormat",
      "timeFormat",
      "nameDisplayOrder",
      "defaultCurrency",
    ] as const;
    const localizationChanges: Record<string, string> = {};
    for (const key of localizationKeys) {
      const value = dto[key];
      if (value !== undefined) {
        const storedValue =
          key === "timezone" ? canonicalizeTimezone(value) : value;
        updateData[key] = storedValue;
        localizationChanges[key] = storedValue;
      }
    }

    let auditWritten = false;
    if (Object.keys(updateData).length > 0 || normalizedSlug) {
      let lockedBeforeOrg = currentOrg;
      try {
        await runInTransaction(this.prisma, async (tx) => {
          if (typeof (tx as { $queryRaw?: unknown }).$queryRaw === "function") {
            await tx.$queryRaw`SELECT "id" FROM "organization" WHERE "id" = ${orgId} FOR UPDATE`;
          }
          const latestOrg = await tx.organization.findFirst({
            where: { id: orgId, deletedAt: null },
            select: ORG_CORE_SELECT,
          });
          if (latestOrg) {
            lockedBeforeOrg = latestOrg;
          }

          if (dto.rejectedApplicationRetentionDays !== undefined) {
            const isLockedOwner = lockedBeforeOrg.ownerId === userId;
            if (!isLockedOwner) {
              const member = await tx.organizationMember?.findFirst?.({
                where: { organizationId: orgId, userId },
                select: { role: true },
              });
              if (member?.role !== Role.ADMIN) {
                throw new AppForbiddenException(
                  APP_ERROR_CODES.ORG_FORBIDDEN_ACTION,
                  "Only organization owners and administrators can update candidate data retention settings.",
                );
              }
            }
          }

          if (normalizedSlug && normalizedSlug !== lockedBeforeOrg.slug) {
            const recoveryCutoff = getSoftDeleteRecoveryCutoff();
            const existing = await tx.organization.findFirst({
              where: {
                slug: normalizedSlug,
                id: { not: orgId },
                OR: [
                  { deletedAt: null },
                  { deletedAt: { gte: recoveryCutoff } },
                ],
              },
              select: { id: true },
            });

            if (existing) {
              throw new AppConflictException(
                APP_ERROR_CODES.ORG_SLUG_ALREADY_EXISTS,
                `Organization with slug '${normalizedSlug}' already exists. Please choose a different slug.`,
                { slug: normalizedSlug },
              );
            }
          }

          if (Object.keys(updateData).length > 0) {
            const updatedRes = await tx.organization.updateMany({
              where: { id: orgId, deletedAt: null },
              data: updateData,
            });
            if (updatedRes.count !== 1) {
              throw new AppNotFoundException(
                APP_ERROR_CODES.ORG_NOT_FOUND,
                "Organization not found",
              );
            }

            const targetLabel =
              updateData.name ?? lockedBeforeOrg.name ?? orgId;
            const coreFields = [
              ...(updateData.name !== undefined ? ["name"] : []),
              ...(updateData.slug !== undefined ? ["slug"] : []),
              ...(updateData.rejectedApplicationRetentionDays !== undefined
                ? ["rejectedApplicationRetentionDays"]
                : []),
            ];
            const coreChanges =
              coreFields.length > 0
                ? computeAuditDiff(
                    lockedBeforeOrg as unknown as Record<string, unknown>,
                    {
                      ...(updateData.name !== undefined
                        ? { name: updateData.name }
                        : {}),
                      ...(updateData.slug !== undefined
                        ? { slug: updateData.slug }
                        : {}),
                      ...(updateData.rejectedApplicationRetentionDays !==
                      undefined
                        ? {
                            rejectedApplicationRetentionDays:
                              updateData.rejectedApplicationRetentionDays,
                          }
                        : {}),
                    },
                    { fields: coreFields },
                  )
                : [];

            if (coreChanges.length > 0) {
              await this.auditLog?.logOrg(
                orgId,
                userId,
                "ORG_UPDATED",
                "ORGANIZATION",
                Object.fromEntries(coreChanges.map((c) => [c.field, c.after])),
                tx,
                {
                  targetId: orgId,
                  targetLabel,
                  changes: coreChanges,
                  skipSse: true,
                },
              );
              auditWritten = true;
            }

            if (Object.keys(localizationChanges).length > 0) {
              const locDiffs = computeAuditDiff(
                lockedBeforeOrg as unknown as Record<string, unknown>,
                localizationChanges,
                { fields: Object.keys(localizationChanges) },
              );
              if (locDiffs.length > 0) {
                await this.auditLog?.logOrg(
                  orgId,
                  userId,
                  "ORG_LOCALIZATION_UPDATED",
                  "ORGANIZATION",
                  localizationChanges,
                  tx,
                  {
                    targetId: orgId,
                    targetLabel,
                    changes: locDiffs,
                    skipSse: true,
                  },
                );
                auditWritten = true;
              }
            }
          }
        });
      } catch (error: unknown) {
        if (isPrismaUniqueConstraintError(error) && normalizedSlug) {
          throw new AppConflictException(
            APP_ERROR_CODES.ORG_SLUG_ALREADY_EXISTS,
            `Organization with slug '${normalizedSlug}' already exists. Please choose a different slug.`,
            { slug: normalizedSlug },
          );
        }
        throw error;
      }
    }

    const updatedOrg = await this.prisma.organization.findFirst({
      where: { id: orgId },
      select: ORG_CORE_SELECT,
    });

    if (Object.keys(updateData).length > 0) {
      this.eventsService?.emit({
        type: "ORG_UPDATED",
        organizationId: orgId,
        data: { updatedBy: userId },
      });
      if (auditWritten) {
        this.eventsService?.emit({
          type: "AUDIT_LOGS_CHANGED",
          organizationId: orgId,
        });
      }
    }

    return updatedOrg ? this.withLocalization(updatedOrg) : null;
  }

  async uploadMyOrgLogo(
    userId: string,
    file: Express.Multer.File | undefined,
    activeOrgId?: string | null,
  ) {
    const { orgId, currentOrg } = await this.resolveAndAuthorizeOrgUpdate(
      userId,
      activeOrgId,
    );

    const validated = validateUploadedLogoFile(file);

    if (!this.minioService) {
      throw new AppServiceUnavailableException(
        APP_ERROR_CODES.DOCUMENT_UPLOAD_FAILED,
        "Storage service is unavailable",
      );
    }

    let uploadResult: UploadResult;
    try {
      await this.abuseGuard?.assertOrgStorageQuota(orgId, file!.size);
      uploadResult = await this.minioService.uploadFile(
        file!,
        "logos",
        orgId,
        ALLOWED_LOGO_EXTENSIONS,
      );
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }
      throw new AppServiceUnavailableException(
        APP_ERROR_CODES.DOCUMENT_UPLOAD_FAILED,
        "Failed to upload organization logo to storage service",
      );
    }

    const updatedOrg = await runInTransaction(this.prisma, async (tx) => {
      return tx.organization.update({
        where: { id: orgId },
        data: {
          logoObjectKey: uploadResult.fileName,
          logoMimeType: validated.mimeType,
          logoUpdatedAt: toInstant(),
        },
        select: ORG_CORE_SELECT,
      });
    }).catch(async (dbError) => {
      await this.minioService!.deleteFile(uploadResult.fileName).catch(
        (err) => {
          this.logger.warn(
            `Failed to compensate uploaded logo '${uploadResult.fileName}': ${String(err)}`,
          );
        },
      );
      throw dbError;
    });

    if (
      currentOrg.logoObjectKey &&
      currentOrg.logoObjectKey !== uploadResult.fileName
    ) {
      await this.minioService
        .deleteFile(currentOrg.logoObjectKey)
        .catch((err) => {
          this.logger.warn(
            `Failed to remove previous logo '${currentOrg.logoObjectKey}': ${String(err)}`,
          );
        });
    }

    const cleanName = sanitizeFilename(
      fixUtf8String(file!.originalname || `logo${validated.ext}`),
    );
    await this.auditLog?.logOrg(
      orgId,
      userId,
      "ORG_LOGO_UPDATED",
      "ORGANIZATION",
      {
        fileName: cleanName,
        mimeType: validated.mimeType,
        sizeBytes: file!.size ?? file!.buffer?.length ?? 0,
      },
      undefined,
      {
        targetId: orgId,
        targetLabel: updatedOrg?.name ?? currentOrg.name ?? orgId,
        changes: [
          {
            field: "logoObjectKey",
            before: currentOrg.logoObjectKey ?? null,
            after: uploadResult.fileName,
          },
        ],
      },
    );

    this.eventsService?.emit({
      type: "ORG_UPDATED",
      organizationId: orgId,
      data: { updatedBy: userId },
    });
    this.eventsService?.emit({
      type: "AUDIT_LOGS_CHANGED",
      organizationId: orgId,
    });

    return this.withLocalization(updatedOrg);
  }

  async deleteMyOrgLogo(userId: string, activeOrgId?: string | null) {
    const { orgId, currentOrg } = await this.resolveAndAuthorizeOrgUpdate(
      userId,
      activeOrgId,
    );

    const updatedOrg = await this.prisma.organization.update({
      where: { id: orgId },
      data: {
        logoObjectKey: null,
        logoMimeType: null,
        logoUpdatedAt: null,
      },
      select: ORG_CORE_SELECT,
    });

    if (currentOrg.logoObjectKey) {
      await this.minioService
        ?.deleteFile(currentOrg.logoObjectKey)
        .catch((err) => {
          this.logger.warn(
            `Failed to delete logo '${currentOrg.logoObjectKey}' from storage: ${String(err)}`,
          );
        });

      await this.auditLog?.logOrg(
        orgId,
        userId,
        "ORG_LOGO_REMOVED",
        "ORGANIZATION",
        null,
        undefined,
        {
          targetId: orgId,
          targetLabel: updatedOrg?.name ?? currentOrg.name ?? orgId,
          changes: [
            {
              field: "logoObjectKey",
              before: currentOrg.logoObjectKey ?? null,
              after: null,
            },
          ],
        },
      );

      this.eventsService?.emit({
        type: "ORG_UPDATED",
        organizationId: orgId,
        data: { updatedBy: userId },
      });
      this.eventsService?.emit({
        type: "AUDIT_LOGS_CHANGED",
        organizationId: orgId,
      });
    }

    return this.withLocalization(updatedOrg);
  }

  async preparePublicOrgLogo(orgId: string) {
    const org = await this.prisma.organization.findFirst({
      where: { id: orgId, deletedAt: null },
      select: {
        id: true,
        logoObjectKey: true,
        logoMimeType: true,
      },
    });

    if (!org || !org.logoObjectKey) {
      throw new AppNotFoundException(
        APP_ERROR_CODES.DOCUMENT_NOT_FOUND,
        "Organization logo not found",
      );
    }

    if (!this.minioService) {
      throw new AppServiceUnavailableException(
        APP_ERROR_CODES.DOCUMENT_RETRIEVE_FAILED,
        "Storage service is unavailable",
      );
    }

    const normalizedKey = this.minioService.extractObjectName(
      org.logoObjectKey,
    );
    const safeTenant = org.id.trim().replace(/[^a-zA-Z0-9_-]/g, "");
    if (!normalizedKey.startsWith(`tenants/${safeTenant}/logos/`)) {
      throw new AppNotFoundException(
        APP_ERROR_CODES.DOCUMENT_NOT_FOUND,
        "Organization logo not found",
      );
    }

    const ext = extname(normalizedKey).toLowerCase();
    const fallbackMime =
      ext === ".png"
        ? "image/png"
        : ext === ".webp"
          ? "image/webp"
          : "image/jpeg";
    const normalizedMime = org.logoMimeType?.trim().toLowerCase();
    const mimeType =
      normalizedMime && ALLOWED_LOGO_MIME_TYPES.has(normalizedMime)
        ? normalizedMime
        : fallbackMime;

    try {
      const stream = await this.minioService.getObjectStream(
        normalizedKey,
        org.id,
      );
      return { stream, mimeType };
    } catch {
      throw new AppNotFoundException(
        APP_ERROR_CODES.DOCUMENT_NOT_FOUND,
        "Organization logo not found",
      );
    }
  }

  async deleteMyOrg(userId: string, activeOrgId?: string | null) {
    let orgId = activeOrgId || null;
    let fallbackRole: string | undefined;

    if (!orgId) {
      const resolvedFallback = await runWithSystemRlsBypass(
        this.prisma,
        async (tx) => {
          const userMember = await tx.organizationMember.findFirst({
            where: { userId, organization: { deletedAt: null } },
            orderBy: getPreferredMembershipOrderBy(),
            select: {
              organizationId: true,
              role: true,
              organization: { select: { deletedAt: true } },
            },
          });
          const ownedOrg = await tx.organization.findFirst({
            where: { ownerId: userId, deletedAt: null },
            orderBy: getPreferredOwnedOrgOrderBy(),
            select: { id: true, name: true, ownerId: true },
          });
          const user = await tx.user.findFirst({
            where: { id: userId },
          });
          const legacyOrgId = (user as unknown as { organizationId?: string })
            ?.organizationId;
          const activeMemberOrgId = !(
            userMember as {
              organization?: { deletedAt?: Date | string | null } | null;
            } | null
          )?.organization?.deletedAt
            ? userMember?.organizationId
            : undefined;
          return {
            orgId: ownedOrg?.id || activeMemberOrgId || legacyOrgId || null,
            role:
              userMember?.role || (user as unknown as { role?: string })?.role,
          };
        },
      );

      orgId = resolvedFallback.orgId;
      fallbackRole = resolvedFallback.role;
    }

    if (!orgId) {
      throw new AppNotFoundException(
        APP_ERROR_CODES.ORG_USER_NO_ORG,
        "User is not associated with an organization",
      );
    }

    const currentOrg = await this.prisma.organization.findFirst({
      where: { id: orgId, deletedAt: null },
      select: {
        id: true,
        ownerId: true,
        name: true,
        logoObjectKey: true,
        deletedAt: true,
      },
    });

    if (!currentOrg || currentOrg.deletedAt) {
      throw new AppNotFoundException(
        APP_ERROR_CODES.ORG_NOT_FOUND,
        "Organization not found",
      );
    }

    if (currentOrg.ownerId !== userId) {
      let role = fallbackRole || "MEMBER";
      if (typeof this.prisma.organizationMember?.findFirst === "function") {
        const activeMember = await this.prisma.organizationMember.findFirst({
          where: { organizationId: orgId, userId },
          select: { role: true },
        });
        if (activeMember?.role) {
          role = activeMember.role;
        }
      }
      if (role === "MEMBER") {
        throw new AppForbiddenException(
          APP_ERROR_CODES.FORBIDDEN_READ_ONLY,
          "Members have read-only access. Only the Organization Owner can perform this action.",
        );
      }
      throw new AppForbiddenException(
        APP_ERROR_CODES.ORG_FORBIDDEN_ACTION,
        "Only the organization owner can delete this organization.",
      );
    }

    const orgMembers =
      (await this.prisma.organizationMember?.findMany?.({
        where: { organizationId: orgId },
        select: { userId: true },
      })) ?? [];
    const affectedUserIds = new Set<string>([
      userId,
      ...orgMembers.map((m) => m.userId),
    ]);

    const deletedAt = toInstant();
    // Execute atomic soft delete + platform audit log within single transaction (M-07)
    await runInTransaction(this.prisma, async (tx) => {
      const locked = await tx.organization.updateMany({
        where: { id: orgId, ownerId: userId, deletedAt: null },
        data: {
          deletedAt,
          deletedById: userId,
          updatedAt: deletedAt,
        },
      });
      if (locked.count !== 1) {
        throw new AppForbiddenException(
          APP_ERROR_CODES.ORG_FORBIDDEN_ACTION,
          "Organization ownership changed; only the current owner can delete it.",
        );
      }

      await this.auditLog?.logOrg(
        orgId,
        userId,
        "ORG_DELETED",
        "ORGANIZATION",
        { organizationName: currentOrg.name },
        tx as unknown as PrismaService,
        { targetId: orgId, targetLabel: currentOrg.name },
      );

      await this.auditLog?.logPlatform(
        orgId,
        userId,
        "ORG_DELETED",
        "ORGANIZATION",
        { organizationName: currentOrg.name },
        tx as unknown as PrismaService,
      );
    });

    for (const targetUserId of affectedUserIds) {
      this.eventsService?.emit({
        type: "MEMBER_REMOVED",
        targetUserId,
        organizationId: orgId,
      });
    }

    return {
      success: true,
      message: "Organization moved to deleted organizations",
    };
  }

  async getDeletedOrgs(userId: string): Promise<DeletedOrganizationItem[]> {
    const cutoff = getSoftDeleteRecoveryCutoff();
    const deletedOrgs = await this.prisma.organization.findMany({
      where: {
        ownerId: userId,
        deletedAt: { not: null, gte: cutoff },
      },
      orderBy: [{ deletedAt: "desc" }],
      select: {
        id: true,
        name: true,
        slug: true,
        logoObjectKey: true,
        logoUpdatedAt: true,
        deletedAt: true,
      },
    });

    if (deletedOrgs.length === 0) {
      return [];
    }

    const slugs = [...new Set(deletedOrgs.map((o) => o.slug))];
    const conflictingOrgs = await this.prisma.organization.findMany({
      where: {
        slug: { in: slugs },
        OR: [{ deletedAt: null }, { deletedAt: { gte: cutoff } }],
      },
      select: { id: true, slug: true },
    });

    return deletedOrgs.map((org) => {
      const deletedAt = org.deletedAt!;
      const slugTakenByOther = conflictingOrgs.some(
        (other) => other.slug === org.slug && other.id !== org.id,
      );
      const { logoUrl } = attachOrganizationLogoUrl(org);
      return {
        id: org.id,
        name: org.name,
        slug: org.slug,
        logoUrl,
        deletedAt:
          deletedAt instanceof Date
            ? deletedAt.toISOString()
            : String(deletedAt),
        expiresAt: getSoftDeleteExpiresAt(deletedAt).toISOString(),
        daysRemaining: getSoftDeleteDaysRemaining(deletedAt),
        slugAvailable: !slugTakenByOther,
      };
    });
  }

  async restoreOrg(userId: string, orgId: string, newSlug?: string) {
    const org = await this.prisma.organization.findFirst({
      where: { id: orgId },
      select: {
        ...ORG_CORE_SELECT,
        deletedAt: true,
      },
    });

    if (!org || !org.deletedAt) {
      throw new AppNotFoundException(
        APP_ERROR_CODES.ORG_NOT_FOUND,
        "Deleted organization not found",
      );
    }

    if (org.ownerId !== userId) {
      throw new AppForbiddenException(
        APP_ERROR_CODES.ORG_FORBIDDEN_ACTION,
        "Only the organization owner can restore this organization.",
      );
    }

    if (!isWithinSoftDeleteRecoveryWindow(org.deletedAt)) {
      throw new AppForbiddenException(
        APP_ERROR_CODES.RECOVERY_WINDOW_EXPIRED,
        "The 30-day self-service recovery window has expired. Please contact Support to recover this organization.",
        { entityType: "organization", id: org.id },
      );
    }

    const targetSlug = newSlug ? newSlug.toLowerCase().trim() : org.slug;
    const recoveryCutoff = getSoftDeleteRecoveryCutoff();
    const slugConflict = await this.prisma.organization.findFirst({
      where: {
        id: { not: org.id },
        slug: targetSlug,
        OR: [{ deletedAt: null }, { deletedAt: { gte: recoveryCutoff } }],
      },
      select: { id: true, slug: true },
    });

    if (slugConflict) {
      throw new AppConflictException(
        APP_ERROR_CODES.RESTORE_CONFLICT_SLUG,
        `Slug '${targetSlug}' is already in use by another organization.`,
        { slug: targetSlug, existingId: slugConflict.id },
      );
    }

    const now = toInstant();
    let restoredOrg;
    try {
      const executeRestoreTx =
        typeof this.prisma.withTenantRls === "function"
          ? <T>(fn: (tx: PrismaService) => Promise<T>) =>
              this.prisma.withTenantRls(org.id, fn)
          : <T>(fn: (tx: PrismaService) => Promise<T>) =>
              runInTransaction(this.prisma, fn);
      restoredOrg = await executeRestoreTx(async (tx) => {
        await this.abuseGuard?.assertCanCreateOrganization(userId, tx, {
          skipEmailVerificationCheck: true,
        });
        const result = await tx.organization.updateMany({
          where: {
            id: org.id,
            ownerId: userId,
            deletedAt: org.deletedAt,
          },
          data: {
            deletedAt: null,
            deletedById: null,
            slug: targetSlug,
            updatedAt: now,
          },
        });
        if (result.count !== 1) {
          throw new AppNotFoundException(
            APP_ERROR_CODES.ORG_NOT_FOUND,
            "Organization deletion snapshot is no longer valid.",
          );
        }

        const updated = await tx.organization.findFirst({
          where: { id: org.id },
          select: ORG_CORE_SELECT,
        });
        if (!updated) {
          throw new AppNotFoundException(
            APP_ERROR_CODES.ORG_NOT_FOUND,
            "Organization not found after restore.",
          );
        }

        await tx.organizationMember.upsert({
          where: {
            organizationId_userId: {
              organizationId: org.id,
              userId,
            },
          },
          create: {
            id: crypto.randomUUID(),
            organizationId: org.id,
            userId,
            role: "ADMIN",
            lastAccessedAt: now,
            updatedAt: now,
          },
          update: {
            role: "ADMIN",
            lastAccessedAt: now,
            updatedAt: now,
          },
        });

        await this.auditLog?.logOrg(
          org.id,
          userId,
          "ORG_RESTORED",
          "ORGANIZATION",
          { organizationName: updated.name, slug: updated.slug },
          tx,
          { targetId: org.id, targetLabel: updated.name },
        );

        await this.auditLog?.logPlatform(
          org.id,
          userId,
          "ORG_RESTORED",
          "ORGANIZATION",
          { organizationName: updated.name, slug: updated.slug },
          tx,
        );

        return updated;
      });
    } catch (error: unknown) {
      if (isPrismaUniqueConstraintError(error)) {
        throw new AppConflictException(
          APP_ERROR_CODES.RESTORE_CONFLICT_SLUG,
          `Slug '${targetSlug}' is already in use by another organization.`,
          { slug: targetSlug },
        );
      }
      throw error;
    }

    this.eventsService?.emit({
      type: "ORG_UPDATED",
      targetUserId: userId,
      organizationId: org.id,
    });

    return {
      success: true,
      organization: this.withLocalization(restoredOrg),
    };
  }

  async transferOwnership(
    userId: string,
    newOwnerUserId: string,
    activeOrgId?: string | null,
  ) {
    if (userId === newOwnerUserId) {
      throw new AppBadRequestException(
        APP_ERROR_CODES.ORG_CANNOT_TRANSFER_TO_SELF,
        "Cannot transfer organization ownership to yourself",
      );
    }

    const ownerRequired = () =>
      new AppForbiddenException(
        APP_ERROR_CODES.ORG_FORBIDDEN_ACTION,
        "Only the organization owner can transfer ownership.",
      );
    const memberRequired = () =>
      new AppBadRequestException(
        APP_ERROR_CODES.ORG_TRANSFER_TARGET_NOT_MEMBER,
        "Target user must be a member of the organization",
      );

    const orgId = await runInTransaction(this.prisma, async (tx) => {
      const ownedOrg = activeOrgId
        ? await tx.organization.findFirst({
            where: { id: activeOrgId, ownerId: userId, deletedAt: null },
            select: { id: true, ownerId: true, name: true },
          })
        : await tx.organization.findFirst({
            where: { ownerId: userId, deletedAt: null },
            select: { id: true, ownerId: true, name: true },
          });

      if (!ownedOrg) {
        if (activeOrgId) {
          const targetOrg = await tx.organization.findFirst({
            where: { id: activeOrgId, deletedAt: null },
            select: { id: true },
          });
          if (targetOrg) {
            throw ownerRequired();
          }
        }
        const member = await tx.organizationMember.findFirst({
          where: { userId },
          select: { organizationId: true },
        });
        if (member) {
          throw ownerRequired();
        }
        throw new AppNotFoundException(
          APP_ERROR_CODES.ORG_USER_NO_ORG,
          "User is not associated with an organization",
        );
      }
      const organizationId = ownedOrg.id;

      const targetMembership = await tx.organizationMember.findFirst({
        where: { organizationId, userId: newOwnerUserId },
        select: { id: true },
      });

      if (!targetMembership) {
        throw memberRequired();
      }

      await this.abuseGuard?.assertCanCreateOrganization(newOwnerUserId, tx, {
        skipEmailVerificationCheck: true,
      });

      const now = toInstant();
      const transferred = await tx.organization.updateMany({
        where: { id: organizationId, ownerId: userId },
        data: { ownerId: newOwnerUserId, updatedAt: now },
      });
      if (transferred.count === 0) {
        throw ownerRequired();
      }

      await tx.organizationMember.updateMany({
        where: { id: targetMembership.id, organizationId },
        data: { role: "ADMIN", updatedAt: now },
      });

      await this.auditLog?.logOrg(
        organizationId,
        userId,
        "OWNERSHIP_TRANSFERRED",
        "ORGANIZATION",
        { previousOwnerId: userId, newOwnerId: newOwnerUserId },
        tx,
        {
          targetId: organizationId,
          targetLabel: ownedOrg.name ?? organizationId,
          changes: [
            {
              field: "ownerId",
              before: userId,
              after: newOwnerUserId,
            },
          ],
        },
      );

      return organizationId;
    });

    this.logger.log(
      `Transferred ownership of organization ${orgId} from ${userId} to ${newOwnerUserId}`,
    );

    this.eventsService?.emit({
      type: "ORG_UPDATED",
      organizationId: orgId,
      data: { previousOwnerId: userId, newOwnerId: newOwnerUserId },
    });
    this.eventsService?.emit({
      type: "MEMBERS_CHANGED",
      organizationId: orgId,
      data: { previousOwnerId: userId, newOwnerId: newOwnerUserId },
    });
    this.eventsService?.emit({
      type: "MEMBER_ROLE_UPDATED",
      targetUserId: userId,
      organizationId: orgId,
      role: "ADMIN",
    });
    this.eventsService?.emit({
      type: "MEMBER_ROLE_UPDATED",
      targetUserId: newOwnerUserId,
      organizationId: orgId,
      role: "ADMIN",
    });
    this.eventsService?.emit({
      type: "AUDIT_LOGS_CHANGED",
      organizationId: orgId,
    });

    return {
      success: true,
      newOwnerId: newOwnerUserId,
    };
  }

  async getPublicOrg(slug: string) {
    const org = await this.prisma.organization.findFirst({
      where: { slug, deletedAt: null },
      select: ORG_PUBLIC_SELECT,
    });

    if (!org) {
      throw new AppNotFoundException(
        APP_ERROR_CODES.ORG_NOT_FOUND,
        `Organization '${slug}' not found`,
        { slug },
      );
    }

    return this.withLocalization(org);
  }
}
