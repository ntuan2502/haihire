import { Inject, Injectable, Optional } from "@nestjs/common";
import crypto from "node:crypto";
import {
  PrismaService,
  runInTransaction,
  runWithSystemRlsBypass,
} from "../../prisma/prisma.service";
import { EventsService } from "../../events/events.service";
import { toInstant, toTimestamp } from "../../common/date.util";
import {
  AppBadRequestException,
  AppForbiddenException,
  AppNotFoundException,
} from "../../common/app-exception";
import {
  APP_ERROR_CODES,
  Role,
  formatUserDisplayName,
  hasPermission,
  resolveNameDisplayOrder,
  type NameDisplayOrder,
} from "@haihire/shared";
import {
  getPreferredMembershipOrderBy,
  getPreferredOwnedOrgOrderBy,
} from "../organization-logo.util";
import { OrganizationsAuditLogService } from "./organizations-audit-log.service";

@Injectable()
export class OrganizationsMembersService {
  constructor(
    @Inject(PrismaService)
    private readonly prisma: PrismaService,
    @Optional()
    @Inject(EventsService)
    private readonly eventsService?: EventsService,
    @Optional()
    @Inject(OrganizationsAuditLogService)
    private readonly auditLog?: OrganizationsAuditLogService,
  ) {}

  async getInterviewers(userId: string, activeOrgId?: string | null) {
    const members = await this.getMembers(userId, activeOrgId);
    return members.map((member) => ({
      id: member.id,
      firstName: member.firstName,
      lastName: member.lastName,
      name: member.name,
      email: member.email,
      role: member.role,
    }));
  }

  private async resolveMemberLabel(
    client: Pick<PrismaService, "user">,
    userId: string,
    fallback?: {
      firstName?: string | null;
      lastName?: string | null;
      email?: string | null;
    },
  ): Promise<string> {
    if (
      fallback &&
      (fallback.firstName || fallback.lastName || fallback.email)
    ) {
      return (
        formatUserDisplayName(fallback, "LAST_FIRST") ||
        fallback.email ||
        userId
      );
    }
    if (typeof client.user?.findFirst === "function") {
      try {
        const found = await client.user.findFirst({
          where: { id: userId },
          select: { firstName: true, lastName: true, email: true },
        });
        if (found) {
          return (
            formatUserDisplayName(found, "LAST_FIRST") || found.email || userId
          );
        }
      } catch {
        // Fallback to userId if lookup unavailable in isolated mocks
      }
    }
    return userId;
  }

  private async resolveTargetOrgId(
    client: Pick<PrismaService, "organizationMember" | "organization" | "user">,
    userId: string,
    activeOrgId?: string | null,
  ): Promise<{ orgId: string | null; legacyRole?: string }> {
    if (activeOrgId) {
      return { orgId: activeOrgId };
    }
    return runWithSystemRlsBypass(client as PrismaService, async (tx) => {
      if (typeof tx.organizationMember?.findFirst === "function") {
        const userMember = await tx.organizationMember.findFirst({
          where: { userId, organization: { deletedAt: null } },
          orderBy: getPreferredMembershipOrderBy(),
          select: {
            organizationId: true,
            role: true,
            organization: { select: { deletedAt: true } },
          },
        });
        const memberOrg = (
          userMember as {
            organization?: { deletedAt?: Date | string | null } | null;
          } | null
        )?.organization;
        if (userMember?.organizationId && !memberOrg?.deletedAt) {
          return {
            orgId: userMember.organizationId,
            legacyRole: userMember.role,
          };
        }
      }
      if (typeof tx.organization?.findFirst === "function") {
        const ownedOrg = await tx.organization.findFirst({
          where: { ownerId: userId, deletedAt: null },
          orderBy: getPreferredOwnedOrgOrderBy(),
          select: { id: true },
        });
        if (ownedOrg?.id) {
          return { orgId: ownedOrg.id, legacyRole: "ADMIN" };
        }
      }
      return { orgId: null };
    });
  }

  async getMembers(userId: string, activeOrgId?: string | null) {
    let currentOrgId = activeOrgId || null;
    if (!currentOrgId) {
      currentOrgId = await runWithSystemRlsBypass(this.prisma, async (tx) => {
        const userMember = await tx.organizationMember.findFirst({
          where: { userId, organization: { deletedAt: null } },
          orderBy: getPreferredMembershipOrderBy(),
          select: {
            organizationId: true,
            organization: { select: { deletedAt: true } },
          },
        });
        const memberOrg = (
          userMember as {
            organization?: { deletedAt?: Date | string | null } | null;
          } | null
        )?.organization;
        const ownedOrg = await tx.organization.findFirst({
          where: { ownerId: userId, deletedAt: null },
          orderBy: getPreferredOwnedOrgOrderBy(),
          select: { id: true },
        });
        return (
          (!memberOrg?.deletedAt ? userMember?.organizationId : undefined) ||
          ownedOrg?.id ||
          null
        );
      });
    }

    if (!currentOrgId) {
      return [];
    }

    const org = await this.prisma.organization.findFirst({
      where: { id: currentOrgId, deletedAt: null },
      select: {
        id: true,
        ownerId: true,
        nameDisplayOrder: true,
      },
    });
    if (!org) {
      return [];
    }
    const nameOrder: NameDisplayOrder = resolveNameDisplayOrder(
      org?.nameDisplayOrder,
    );

    const memberships = await this.prisma.organizationMember.findMany({
      where: { organizationId: currentOrgId },
      select: {
        id: true,
        userId: true,
        role: true,
        createdAt: true,
      },
    });

    const memberUserIds = new Set(memberships.map((m) => m.userId));
    if (org?.ownerId) {
      memberUserIds.add(org.ownerId);
    }

    const allUsers =
      memberUserIds.size > 0
        ? await this.prisma.user.findMany({
            where: { id: { in: Array.from(memberUserIds) } },
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true,
              avatarUrl: true,
              createdAt: true,
            },
          })
        : [];

    const roleMap = new Map<string, string>();
    const joinedAtMap = new Map<string, Date>();
    for (const m of memberships) {
      roleMap.set(m.userId, m.role);
      if (m.createdAt) {
        joinedAtMap.set(m.userId, m.createdAt);
      }
    }
    if (org?.ownerId) {
      roleMap.set(org.ownerId, "ADMIN");
    }

    const members = allUsers.map((u) => {
      const isOwner = Boolean(org && org.ownerId === u.id);
      const role = isOwner ? "ADMIN" : roleMap.get(u.id) || "MEMBER";
      return {
        id: u.id,
        userId: u.id,
        firstName: u.firstName,
        lastName: u.lastName,
        name: formatUserDisplayName(u, nameOrder),
        email: u.email,
        role,
        avatarUrl: u.avatarUrl,
        createdAt: joinedAtMap.get(u.id) ?? u.createdAt,
        isOwner,
      };
    });

    // Ensure deterministic stable ordering: Owner first, then joined time (createdAt ASC), tie-breaker by id ASC
    members.sort((a, b) => {
      if (a.isOwner && !b.isOwner) return -1;
      if (!a.isOwner && b.isOwner) return 1;
      const timeA = toTimestamp(a.createdAt);
      const timeB = toTimestamp(b.createdAt);
      if (timeA !== timeB) return timeA - timeB;
      return a.id.localeCompare(b.id);
    });

    return members;
  }

  async updateMemberRole(
    callerId: string,
    targetMemberId: string,
    newRole: Role,
    activeOrgId?: string | null,
  ) {
    const caller = await this.prisma.user.findFirst({
      where: { id: callerId },
      select: { id: true },
    });

    const resolved = caller
      ? await this.resolveTargetOrgId(this.prisma, callerId, activeOrgId)
      : { orgId: null };

    if (!caller || !resolved.orgId) {
      throw new AppNotFoundException(
        APP_ERROR_CODES.ORG_USER_NO_ORG,
        "User is not associated with an organization",
      );
    }

    const targetOrgId = resolved.orgId;
    const org = await this.prisma.organization.findFirst({
      where: { id: targetOrgId, deletedAt: null },
      select: {
        id: true,
        ownerId: true,
      },
    });
    if (!org) {
      throw new AppNotFoundException(
        APP_ERROR_CODES.ORG_NOT_FOUND,
        "Organization not found",
      );
    }

    const callerMembership =
      typeof this.prisma.organizationMember?.findFirst === "function"
        ? await this.prisma.organizationMember.findFirst({
            where: { organizationId: targetOrgId, userId: caller.id },
            select: { role: true },
          })
        : null;

    const isCallerOwner = Boolean(org && org.ownerId === caller.id);
    const effectiveCallerRole = isCallerOwner
      ? "ADMIN"
      : callerMembership?.role || resolved.legacyRole || "MEMBER";
    const canManageMembers = await this.resolveCanManageMembers(
      this.prisma,
      targetOrgId,
      effectiveCallerRole,
      isCallerOwner,
    );

    if (!canManageMembers) {
      throw new AppForbiddenException(
        APP_ERROR_CODES.ORG_FORBIDDEN_ACTION,
        "Only organization owners and administrators can change member roles.",
      );
    }

    // Cannot change own role
    if (callerId === targetMemberId) {
      throw new AppBadRequestException(
        APP_ERROR_CODES.ORG_CANNOT_CHANGE_SELF_ROLE,
        "You cannot change your own role",
      );
    }

    // Cannot change role of Owner
    if (org && org.ownerId === targetMemberId) {
      throw new AppBadRequestException(
        APP_ERROR_CODES.ORG_CANNOT_CHANGE_OWNER_ROLE,
        "Cannot change the role of the organization owner",
      );
    }

    const orgMembers = await this.prisma.organizationMember.findMany({
      where: { organizationId: targetOrgId },
      select: {
        id: true,
        userId: true,
        role: true,
      },
    });

    const membership = orgMembers.find((m) => m.userId === targetMemberId);

    const oldRole = membership?.role || null;

    if (!membership) {
      throw new AppNotFoundException(
        APP_ERROR_CODES.ORG_MEMBER_NOT_FOUND,
        "Member not found in this organization",
      );
    }

    if (
      !isCallerOwner &&
      effectiveCallerRole !== "ADMIN" &&
      (newRole === "ADMIN" || membership.role === "ADMIN")
    ) {
      throw new AppForbiddenException(
        APP_ERROR_CODES.ORG_FORBIDDEN_ACTION,
        "Only organization owners and administrators can assign or modify the ADMIN role.",
      );
    }

    const persistedOldRole = await runInTransaction(this.prisma, async (tx) => {
      if (membership) {
        if (typeof (tx as { $queryRaw?: unknown }).$queryRaw === "function") {
          await tx.$queryRaw`SELECT "id" FROM "organization_member" WHERE "id" = ${membership.id} AND "organizationId" = ${targetOrgId} FOR UPDATE`;
        }
        const current = await tx.organizationMember.findFirst({
          where: { id: membership.id, organizationId: targetOrgId },
          select: { role: true },
        });
        await tx.organizationMember.update({
          where: { id: membership.id },
          data: { role: newRole },
        });
        return current?.role ?? oldRole;
      }
      await tx.organizationMember.upsert({
        where: {
          organizationId_userId: {
            organizationId: targetOrgId,
            userId: targetMemberId,
          },
        },
        create: {
          id: crypto.randomUUID(),
          organizationId: targetOrgId,
          userId: targetMemberId,
          role: newRole,
          updatedAt: toInstant(),
        },
        update: {
          role: newRole,
          updatedAt: toInstant(),
        },
      });
      return oldRole;
    });

    // Broadcast SSE event
    this.eventsService?.emit({
      type: "MEMBER_ROLE_UPDATED",
      targetUserId: targetMemberId,
      organizationId: targetOrgId,
      role: newRole,
    });
    this.eventsService?.emit({
      type: "MEMBERS_CHANGED",
      organizationId: targetOrgId,
      data: { memberId: targetMemberId, role: newRole },
    });

    if (persistedOldRole !== newRole) {
      const memberTargetLabel = await this.resolveMemberLabel(
        this.prisma,
        targetMemberId,
      );

      await this.auditLog?.logOrg(
        targetOrgId,
        callerId,
        "MEMBER_ROLE_CHANGED",
        "MEMBER",
        { memberId: targetMemberId, oldRole: persistedOldRole, newRole },
        undefined,
        {
          targetId: targetMemberId,
          targetLabel: memberTargetLabel,
          changes: [
            {
              field: "role",
              before: persistedOldRole,
              after: newRole,
            },
          ],
        },
      );
    }

    return {
      success: true,
      role: newRole,
      message: `Member role updated to ${newRole}`,
    };
  }

  async removeMember(
    callerId: string,
    targetMemberId: string,
    activeOrgId?: string | null,
  ) {
    const { result, targetOrgId } = await runInTransaction(
      this.prisma,
      async (tx) => {
        const caller = await tx.user.findFirst({
          where: { id: callerId },
          select: { id: true, firstName: true, lastName: true, email: true },
        });

        const resolved = caller
          ? await this.resolveTargetOrgId(tx, callerId, activeOrgId)
          : { orgId: null };

        if (!caller || !resolved.orgId) {
          throw new AppNotFoundException(
            APP_ERROR_CODES.ORG_USER_NO_ORG,
            "User is not associated with an organization",
          );
        }

        const targetOrgId = resolved.orgId;
        const org = await tx.organization.findFirst({
          where: { id: targetOrgId, deletedAt: null },
          select: {
            id: true,
            ownerId: true,
          },
        });

        if (!org) {
          throw new AppNotFoundException(
            APP_ERROR_CODES.ORG_NOT_FOUND,
            "Organization not found",
          );
        }
        // Serialize membership removal with ownership transfer on the organization row.
        const locked = await tx.organization.updateMany({
          where: { id: targetOrgId, ownerId: org.ownerId },
          data: { ownerId: org.ownerId },
        });
        if (locked.count !== 1) {
          throw new AppForbiddenException(
            APP_ERROR_CODES.ORG_FORBIDDEN_ACTION,
            "Organization ownership changed; retry the request.",
          );
        }

        const callerMembership =
          typeof tx.organizationMember?.findFirst === "function"
            ? await tx.organizationMember.findFirst({
                where: { organizationId: targetOrgId, userId: caller.id },
                select: { role: true },
              })
            : null;

        const isCallerOwner = Boolean(org && org.ownerId === caller.id);
        const effectiveCallerRole = isCallerOwner
          ? "ADMIN"
          : callerMembership?.role || resolved.legacyRole || "MEMBER";
        const canManageMembers = await this.resolveCanManageMembers(
          tx,
          targetOrgId,
          effectiveCallerRole,
          isCallerOwner,
        );

        if (!canManageMembers) {
          throw new AppForbiddenException(
            APP_ERROR_CODES.ORG_FORBIDDEN_ACTION,
            "Only organization owners and administrators can remove members.",
          );
        }

        if (callerId === targetMemberId) {
          throw new AppBadRequestException(
            APP_ERROR_CODES.ORG_CANNOT_REMOVE_SELF,
            "You cannot remove yourself from the organization",
          );
        }

        // Cannot remove Owner
        if (org && org.ownerId === targetMemberId) {
          throw new AppBadRequestException(
            APP_ERROR_CODES.ORG_CANNOT_REMOVE_OWNER,
            "Cannot remove the organization owner",
          );
        }

        const targetMembership =
          typeof tx.organizationMember?.findFirst === "function"
            ? await tx.organizationMember.findFirst({
                where: {
                  organizationId: targetOrgId,
                  userId: targetMemberId,
                },
                select: { role: true },
              })
            : null;

        if (!isCallerOwner && effectiveCallerRole !== "ADMIN") {
          if (targetMembership?.role === "ADMIN") {
            throw new AppForbiddenException(
              APP_ERROR_CODES.ORG_FORBIDDEN_ACTION,
              "Only organization owners and administrators can remove an administrator.",
            );
          }
        }

        const memberTargetLabel = await this.resolveMemberLabel(
          tx,
          targetMemberId,
        );

        // Remove from OrganizationMember
        await tx.organizationMember.deleteMany({
          where: {
            organizationId: targetOrgId,
            userId: targetMemberId,
          },
        });

        await this.auditLog?.logOrg(
          targetOrgId,
          caller.id,
          "MEMBER_REMOVED",
          "MEMBER",
          { memberId: targetMemberId },
          tx as unknown as PrismaService,
          {
            targetId: targetMemberId,
            targetLabel: memberTargetLabel,
            changes: [
              {
                field: "membership",
                before: targetMembership?.role ?? "MEMBER",
                after: null,
              },
            ],
          },
        );

        return {
          targetOrgId,
          result: {
            success: true,
            message: "Member successfully removed from organization",
          },
        };
      },
    );

    // Broadcast SSE events only after transaction commits cleanly (M-07)
    this.eventsService?.emit({
      type: "MEMBER_REMOVED",
      targetUserId: targetMemberId,
      organizationId: targetOrgId,
    });
    this.eventsService?.emit({
      type: "MEMBERS_CHANGED",
      organizationId: targetOrgId,
      data: { memberId: targetMemberId },
    });
    this.eventsService?.emit({
      type: "AUDIT_LOGS_CHANGED",
      organizationId: targetOrgId,
    });

    return result;
  }

  async leaveOrganization(callerId: string, activeOrgId?: string | null) {
    const result = await runInTransaction(this.prisma, async (tx) => {
      const caller = await tx.user.findFirst({
        where: { id: callerId },
        select: { id: true, firstName: true, lastName: true, email: true },
      });

      const resolved = caller
        ? await this.resolveTargetOrgId(tx, callerId, activeOrgId)
        : { orgId: null };

      if (!caller || !resolved.orgId) {
        throw new AppNotFoundException(
          APP_ERROR_CODES.ORG_USER_NO_ORG,
          "User is not associated with an organization",
        );
      }

      const targetOrgId = resolved.orgId;
      const org = await tx.organization.findFirst({
        where: { id: targetOrgId, deletedAt: null },
        select: {
          id: true,
          ownerId: true,
          name: true,
        },
      });

      if (!org) {
        throw new AppNotFoundException(
          APP_ERROR_CODES.ORG_NOT_FOUND,
          "Organization not found",
        );
      }

      // Serialize membership departure with ownership transfer on the organization row.
      const locked = await tx.organization.updateMany({
        where: { id: targetOrgId, ownerId: org.ownerId },
        data: { ownerId: org.ownerId },
      });
      if (locked.count !== 1) {
        throw new AppForbiddenException(
          APP_ERROR_CODES.ORG_FORBIDDEN_ACTION,
          "Organization ownership changed; retry the request.",
        );
      }

      if (org.ownerId === callerId) {
        throw new AppBadRequestException(
          APP_ERROR_CODES.ORG_OWNER_CANNOT_LEAVE,
          "Organization owner must transfer ownership or delete the organization before leaving.",
        );
      }

      const callerMembership =
        typeof tx.organizationMember?.findFirst === "function"
          ? await tx.organizationMember.findFirst({
              where: { organizationId: targetOrgId, userId: callerId },
              select: { role: true },
            })
          : null;
      const callerRole =
        callerMembership?.role || resolved.legacyRole || "MEMBER";
      const callerTargetLabel = await this.resolveMemberLabel(
        tx,
        caller.id,
        caller,
      );

      const deleted = await tx.organizationMember.deleteMany({
        where: {
          organizationId: targetOrgId,
          userId: callerId,
        },
      });

      if (deleted.count === 0) {
        throw new AppNotFoundException(
          APP_ERROR_CODES.ORG_MEMBER_NOT_FOUND,
          "Member not found in this organization",
        );
      }

      const txWithPrefs = tx as unknown as {
        notificationPreference?: {
          deleteMany?: (args: {
            where: { organizationId: string; userId: string };
          }) => Promise<unknown>;
        };
      };
      if (
        typeof txWithPrefs.notificationPreference?.deleteMany === "function"
      ) {
        await txWithPrefs.notificationPreference.deleteMany({
          where: {
            organizationId: targetOrgId,
            userId: callerId,
          },
        });
      }

      await this.auditLog?.logOrg(
        targetOrgId,
        caller.id,
        "MEMBER_LEFT",
        "MEMBER",
        { memberId: callerId },
        tx as unknown as PrismaService,
        {
          targetId: caller.id,
          targetLabel: callerTargetLabel,
          changes: [
            {
              field: "membership",
              before: callerRole,
              after: null,
            },
          ],
        },
      );

      return {
        success: true,
        organizationId: targetOrgId,
        organizationName: org.name,
        message: "Successfully left the organization",
      };
    });

    // Broadcast SSE events only after transaction commits cleanly (M-07)
    this.eventsService?.emit({
      type: "MEMBERS_CHANGED",
      organizationId: result.organizationId,
      data: { memberId: callerId },
    });
    this.eventsService?.emit({
      type: "AUDIT_LOGS_CHANGED",
      organizationId: result.organizationId,
    });

    return result;
  }

  private async resolveCanManageMembers(
    client: {
      organizationRolePermission?: {
        findFirst?: (args: {
          where: {
            organizationId: string;
            role: Role;
            permission: string;
          };
          select: { granted: true };
        }) => Promise<{ granted: boolean } | null>;
      };
    },
    organizationId: string,
    effectiveRole: string,
    isOwner: boolean,
  ): Promise<boolean> {
    if (isOwner || effectiveRole === "ADMIN") {
      return true;
    }
    const rolePermOverride =
      typeof client.organizationRolePermission?.findFirst === "function"
        ? await client.organizationRolePermission.findFirst({
            where: {
              organizationId,
              role: effectiveRole as Role,
              permission: "org:manage_members",
            },
            select: { granted: true },
          })
        : null;
    return rolePermOverride
      ? rolePermOverride.granted
      : hasPermission(effectiveRole as Role, "org:manage_members");
  }
}
