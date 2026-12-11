import { Inject, Injectable, Optional } from "@nestjs/common";
import {
  APP_ERROR_CODES,
  Role,
  hasPermission,
  type OrganizationNavCounts,
  type Permission,
} from "@haihire/shared";
import { PermissionResolverService } from "../../auth/permission-resolver.service";
import {
  buildApplicationScopeWhere,
  buildInterviewScopeWhere,
  resolveUserWorkspacePermission,
  resolveWorkspaceReadScope,
} from "../../auth/workspace-permission.util";
import { AppForbiddenException } from "../../common/app-exception";
import { PrismaService } from "../../prisma/prisma.service";

export interface NavCountsUserContext {
  id: string;
  role?: string;
  isOwner?: boolean;
  organizationId?: string | null;
  organization?: { id?: string; ownerId?: string | null } | null;
}

@Injectable()
export class OrganizationsNavCountsService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Optional()
    @Inject(PermissionResolverService)
    private readonly permissionResolver?: PermissionResolverService,
  ) {}

  private async hasWorkspacePermission(
    user: NavCountsUserContext,
    organizationId: string,
    permission: Permission,
  ): Promise<boolean> {
    const isOwner = Boolean(
      user.isOwner ||
      ((!user.organization?.id || user.organization.id === organizationId) &&
        user.organization?.ownerId === user.id),
    );
    if (isOwner) return true;
    const role = user.role;
    if (!role || !Object.values(Role).includes(role as Role)) {
      return false;
    }
    const validRole = role as Role;
    return this.permissionResolver
      ? this.permissionResolver.resolvePermission(
          organizationId,
          validRole,
          permission,
        )
      : hasPermission(validRole, permission);
  }

  async getNavCounts(
    user: NavCountsUserContext,
  ): Promise<OrganizationNavCounts> {
    const organizationId = user?.organizationId;
    if (!organizationId) {
      throw new AppForbiddenException(
        APP_ERROR_CODES.FORBIDDEN,
        "Active organization context is required.",
      );
    }

    const [canViewJobs, canViewCandidates, canViewSourcing, readScope] =
      await Promise.all([
        this.hasWorkspacePermission(user, organizationId, "job:view"),
        this.hasWorkspacePermission(user, organizationId, "candidate:view"),
        this.hasWorkspacePermission(user, organizationId, "sourcing:view"),
        resolveWorkspaceReadScope(
          this.permissionResolver,
          user,
          organizationId,
        ),
      ]);

    const appCountWhere = readScope.canViewApplications
      ? {
          organizationId,
          deletedAt: null,
          job: { deletedAt: null },
          candidate: { deletedAt: null },
          ...buildApplicationScopeWhere(readScope),
        }
      : undefined;

    const interviewCountWhere = readScope.canViewInterviews
      ? {
          organizationId,
          deletedAt: null,
          ...buildInterviewScopeWhere(
            readScope.canViewAllInterviews ? undefined : readScope,
          ),
          application: {
            deletedAt: null,
            candidate: { deletedAt: null },
            job: { deletedAt: null },
          },
        }
      : undefined;

    const [jobs, candidates, applications, interviews, sourcing] =
      await Promise.all([
        canViewJobs
          ? this.prisma.job.count({
              where: { organizationId, deletedAt: null },
            })
          : Promise.resolve(undefined),
        canViewCandidates
          ? this.prisma.candidate.count({
              where: { organizationId, deletedAt: null },
            })
          : Promise.resolve(undefined),
        appCountWhere
          ? this.prisma.application.count({ where: appCountWhere })
          : Promise.resolve(undefined),
        interviewCountWhere
          ? this.prisma.interview.count({ where: interviewCountWhere })
          : Promise.resolve(undefined),
        canViewSourcing
          ? this.prisma.trackingLink.count({
              where: { organizationId, deletedAt: null },
            })
          : Promise.resolve(undefined),
      ]);

    return {
      ...(jobs !== undefined ? { jobs } : {}),
      ...(candidates !== undefined ? { candidates } : {}),
      ...(applications !== undefined ? { applications } : {}),
      ...(interviews !== undefined ? { interviews } : {}),
      ...(sourcing !== undefined ? { sourcing } : {}),
    };
  }
}
