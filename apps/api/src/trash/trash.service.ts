import { Inject, Injectable, Optional } from "@nestjs/common";
import { type ApplicationStage, Prisma } from "@prisma/client";
import {
  APP_ERROR_CODES,
  AUDIT_ACTIONS,
  AUDIT_RESOURCES,
  formatCandidateDisplayName,
  formatUserDisplayName,
  getSoftDeleteDaysRemaining,
  getSoftDeleteExpiresAt,
  getSoftDeleteRecoveryCutoff,
  hasPermission,
  isWithinSoftDeleteRecoveryWindow,
  TRASH_ENTITY_PERMISSION_MAP,
  TRASH_ENTITY_TYPES,
  type NameDisplayOrder,
  type Permission,
  type RestoreTrashResult,
  type Role,
  type TrashEntityType,
  type TrashItem,
  type TrashItemInterviewMeta,
  type TrashListResponse,
  type TrashParentBlocker,
} from "@haihire/shared";
import { PermissionResolverService } from "../auth/permission-resolver.service";
import { ActivitiesService } from "../activities/activities.service";
import {
  AppBadRequestException,
  AppConflictException,
  AppForbiddenException,
  AppNotFoundException,
} from "../common/app-exception";
import { resolveOrgNameDisplayOrder } from "../common/candidate-name.util";
import { toInstant } from "../common/date.util";
import { calculateTotalPages } from "../common/pagination.util";
import { isPrismaUniqueConstraintError } from "../common/prisma-error.util";
import { EventsService } from "../events/events.service";
import { OrganizationsAuditLogService } from "../organizations/services/organizations-audit-log.service";
import { PrismaService, runInTransaction } from "../prisma/prisma.service";

const TRASH_ENTITY_TABLES: Record<TrashEntityType, string> = {
  job: "job",
  candidate: "candidate",
  application: "application",
  interview: "interview",
  tracking_link: "tracking_link",
};

@Injectable()
export class TrashService {
  constructor(
    @Inject(PrismaService)
    private readonly prisma: PrismaService,
    @Optional()
    @Inject(PermissionResolverService)
    private readonly permissions?: PermissionResolverService,
    @Optional()
    @Inject(EventsService)
    private readonly eventsService?: EventsService,
    @Optional()
    @Inject(OrganizationsAuditLogService)
    private readonly auditLog?: OrganizationsAuditLogService,
    @Optional()
    @Inject(ActivitiesService)
    private readonly activitiesService?: ActivitiesService,
  ) {}

  private async checkPermission(
    organizationId: string,
    role: string,
    isOwner: boolean,
    permission: Permission,
  ): Promise<boolean> {
    if (isOwner) return true;
    const normalizedRole = (role || "MEMBER") as Role;
    if (this.permissions) {
      return this.permissions.resolvePermission(
        organizationId,
        normalizedRole,
        permission,
      );
    }
    return hasPermission(normalizedRole, permission);
  }

  private async resolveAllowedTypes(
    organizationId: string,
    role: string,
    isOwner: boolean,
  ): Promise<TrashEntityType[]> {
    if (isOwner) {
      return [...TRASH_ENTITY_TYPES];
    }
    const checks = await Promise.all(
      TRASH_ENTITY_TYPES.map(async (entityType) => ({
        entityType,
        allowed: await this.checkPermission(
          organizationId,
          role,
          isOwner,
          TRASH_ENTITY_PERMISSION_MAP[entityType],
        ),
      })),
    );
    return checks.filter((c) => c.allowed).map((c) => c.entityType);
  }

  private async getNameOrder(
    organizationId: string,
    options?: { throwOnError?: boolean },
  ): Promise<NameDisplayOrder> {
    return resolveOrgNameDisplayOrder(this.prisma, organizationId, options);
  }

  private createEmptyCounts(): Record<TrashEntityType, number> {
    return {
      job: 0,
      candidate: 0,
      application: 0,
      interview: 0,
      tracking_link: 0,
    };
  }

  private toIsoString(value: Date | string): string {
    return value instanceof Date ? value.toISOString() : String(value);
  }

  private buildTrashItemEnvelope(params: {
    id: string;
    entityType: TrashEntityType;
    title: string;
    subtitle?: string | null;
    interviewMeta?: TrashItemInterviewMeta | null;
    deletedAt: Date | string;
    deletedById?: string | null;
    actorMap: Map<string, string>;
    now: Date;
    blockedByParent?: TrashParentBlocker | null;
  }): TrashItem {
    return {
      id: params.id,
      entityType: params.entityType,
      title: params.title,
      subtitle: params.subtitle ?? null,
      ...(params.interviewMeta ? { interviewMeta: params.interviewMeta } : {}),
      deletedAt: this.toIsoString(params.deletedAt),
      expiresAt: getSoftDeleteExpiresAt(params.deletedAt).toISOString(),
      daysRemaining: getSoftDeleteDaysRemaining(params.deletedAt, params.now),
      deletedById: params.deletedById ?? null,
      deletedByName: params.deletedById
        ? (params.actorMap.get(params.deletedById) ?? null)
        : null,
      blockedByParent: params.blockedByParent ?? null,
    };
  }

  private throwParentDeleted(
    parentType: "job" | "candidate" | "application",
    parentId: string,
  ): never {
    throw new AppConflictException(
      APP_ERROR_CODES.RESTORE_PARENT_DELETED,
      `Parent ${parentType} is still deleted. Please restore the ${parentType} first.`,
      { parentType, parentId },
    );
  }

  private async lockActiveParentInTx(
    tx: Prisma.TransactionClient,
    organizationId: string,
    parentType: "job" | "candidate" | "application",
    parentId: string,
  ): Promise<void> {
    const hasQueryRaw =
      typeof (tx as { $queryRaw?: unknown }).$queryRaw === "function";

    switch (parentType) {
      case "job": {
        if (hasQueryRaw) {
          const locked = await tx.$queryRaw<Array<{ id: string }>>(Prisma.sql`
            SELECT "id"
            FROM "job"
            WHERE "id" = ${parentId}
              AND "organizationId" = ${organizationId}
              AND "deletedAt" IS NULL
            FOR SHARE
          `);
          if (Array.isArray(locked) && locked.length === 0) {
            this.throwParentDeleted("job", parentId);
          }
        }
        const row = await tx.job.findFirst({
          where: { id: parentId, organizationId, deletedAt: null },
          select: { id: true },
        });
        if (!row) {
          this.throwParentDeleted("job", parentId);
        }
        return;
      }
      case "candidate": {
        if (hasQueryRaw) {
          const locked = await tx.$queryRaw<Array<{ id: string }>>(Prisma.sql`
            SELECT "id"
            FROM "candidate"
            WHERE "id" = ${parentId}
              AND "organizationId" = ${organizationId}
              AND "deletedAt" IS NULL
            FOR SHARE
          `);
          if (Array.isArray(locked) && locked.length === 0) {
            this.throwParentDeleted("candidate", parentId);
          }
        }
        const row = await tx.candidate.findFirst({
          where: { id: parentId, organizationId, deletedAt: null },
          select: { id: true },
        });
        if (!row) {
          this.throwParentDeleted("candidate", parentId);
        }
        return;
      }
      case "application": {
        if (hasQueryRaw) {
          const locked = await tx.$queryRaw<Array<{ id: string }>>(Prisma.sql`
            SELECT "id"
            FROM "application"
            WHERE "id" = ${parentId}
              AND "organizationId" = ${organizationId}
              AND "deletedAt" IS NULL
            FOR SHARE
          `);
          if (Array.isArray(locked) && locked.length === 0) {
            this.throwParentDeleted("application", parentId);
          }
        }
        const row = await tx.application.findFirst({
          where: { id: parentId, organizationId, deletedAt: null },
          select: { id: true },
        });
        if (!row) {
          this.throwParentDeleted("application", parentId);
        }
        return;
      }
    }
  }

  async listTrash(
    organizationId: string,
    role: string,
    isOwner: boolean,
    typeFilter?: "all" | TrashEntityType,
    page = 1,
    limit = 100,
  ): Promise<TrashListResponse> {
    const counts = this.createEmptyCounts();
    if (!organizationId) {
      return {
        items: [],
        counts,
        allowedTypes: [],
        total: 0,
        page: 1,
        limit: 100,
        totalPages: 1,
      };
    }

    const allowedTypes = await this.resolveAllowedTypes(
      organizationId,
      role,
      isOwner,
    );
    if (allowedTypes.length === 0) {
      return {
        items: [],
        counts,
        allowedTypes: [],
        total: 0,
        page: 1,
        limit: 100,
        totalPages: 1,
      };
    }

    const safePage = page > 0 ? Math.floor(page) : 1;
    const safeLimit = Math.min(100, limit > 0 ? Math.floor(limit) : 100);
    const activeFilter =
      typeFilter && typeFilter !== "all" ? typeFilter : "all";
    const allowedSet = new Set<TrashEntityType>(allowedTypes);
    const cutoff = getSoftDeleteRecoveryCutoff();
    const now = new Date();
    const nameOrder = await this.getNameOrder(organizationId);
    const countWhere = {
      organizationId,
      deletedAt: { not: null, gte: cutoff },
    };
    const shouldFetch = (entity: TrashEntityType) =>
      allowedSet.has(entity) &&
      (activeFilter === "all" || activeFilter === entity);

    const hasQueryRaw =
      typeof (this.prisma as { $queryRaw?: unknown }).$queryRaw === "function";
    let sqlPagedIdsByType: Map<TrashEntityType, string[]> | null = null;
    if (activeFilter === "all" && hasQueryRaw && allowedTypes.length > 0) {
      const unionQueries = allowedTypes.map(
        (entity) =>
          Prisma.sql`SELECT ${entity} AS "entityType", "id", "deletedAt" FROM ${Prisma.raw(`"${TRASH_ENTITY_TABLES[entity]}"`)} WHERE "organizationId" = ${organizationId} AND "deletedAt" IS NOT NULL AND "deletedAt" >= ${cutoff}`,
      );
      const offset = (safePage - 1) * safeLimit;
      const pageRefs = await this.prisma.$queryRaw<
        Array<{ entityType: TrashEntityType; id: string }>
      >(Prisma.sql`
        SELECT "entityType", "id"
        FROM (${Prisma.join(unionQueries, " UNION ALL ")}) AS combined
        ORDER BY "deletedAt" DESC, "entityType" ASC, "id" DESC
        LIMIT ${safeLimit}
        OFFSET ${offset}
      `);
      sqlPagedIdsByType = new Map<TrashEntityType, string[]>();
      for (const ref of pageRefs) {
        const list = sqlPagedIdsByType.get(ref.entityType);
        if (list) {
          list.push(ref.id);
        } else {
          sqlPagedIdsByType.set(ref.entityType, [ref.id]);
        }
      }
    }

    const sliceWhere = (entity: TrashEntityType) =>
      sqlPagedIdsByType
        ? {
            organizationId,
            id: { in: sqlPagedIdsByType.get(entity) ?? [] },
          }
        : { ...countWhere, organizationId };
    const sliceOrderBy = [
      { deletedAt: "desc" as const },
      { id: "desc" as const },
    ];
    const sliceSkip: number | undefined = sqlPagedIdsByType
      ? undefined
      : activeFilter === "all"
        ? undefined
        : (safePage - 1) * safeLimit;
    const sliceTake: number | undefined = sqlPagedIdsByType
      ? undefined
      : activeFilter === "all"
        ? safePage * safeLimit
        : safeLimit;
    const shouldQueryEntity = (entity: TrashEntityType) =>
      shouldFetch(entity) &&
      (!sqlPagedIdsByType || (sqlPagedIdsByType.get(entity)?.length ?? 0) > 0);

    const [
      jobCount,
      candCount,
      appCount,
      intvCount,
      linkCount,
      jobs,
      candidates,
      applications,
      interviews,
      trackingLinks,
    ] = await Promise.all([
      allowedSet.has("job")
        ? this.prisma.job.count({ where: { ...countWhere, organizationId } })
        : Promise.resolve(0),
      allowedSet.has("candidate")
        ? this.prisma.candidate.count({
            where: { ...countWhere, organizationId },
          })
        : Promise.resolve(0),
      allowedSet.has("application")
        ? this.prisma.application.count({
            where: { ...countWhere, organizationId },
          })
        : Promise.resolve(0),
      allowedSet.has("interview")
        ? this.prisma.interview.count({
            where: { ...countWhere, organizationId },
          })
        : Promise.resolve(0),
      allowedSet.has("tracking_link")
        ? this.prisma.trackingLink.count({
            where: { ...countWhere, organizationId },
          })
        : Promise.resolve(0),
      shouldQueryEntity("job")
        ? this.prisma.job.findMany({
            where: sliceWhere("job"),
            orderBy: sliceOrderBy,
            skip: sliceSkip,
            take: sliceTake,
            select: {
              id: true,
              title: true,
              department: true,
              status: true,
              deletedAt: true,
              deletedById: true,
            },
          })
        : Promise.resolve([]),
      shouldQueryEntity("candidate")
        ? this.prisma.candidate.findMany({
            where: sliceWhere("candidate"),
            orderBy: sliceOrderBy,
            skip: sliceSkip,
            take: sliceTake,
            select: {
              id: true,
              firstName: true,
              lastName: true,
              displayName: true,
              email: true,
              deletedAt: true,
              deletedById: true,
            },
          })
        : Promise.resolve([]),
      shouldQueryEntity("application")
        ? this.prisma.application.findMany({
            where: sliceWhere("application"),
            orderBy: sliceOrderBy,
            skip: sliceSkip,
            take: sliceTake,
            select: {
              id: true,
              stage: true,
              jobId: true,
              candidateId: true,
              deletedAt: true,
              deletedById: true,
              job: {
                select: { id: true, title: true, deletedAt: true },
              },
              candidate: {
                select: {
                  id: true,
                  firstName: true,
                  lastName: true,
                  displayName: true,
                  email: true,
                  deletedAt: true,
                },
              },
            },
          })
        : Promise.resolve([]),
      shouldQueryEntity("interview")
        ? this.prisma.interview.findMany({
            where: sliceWhere("interview"),
            orderBy: sliceOrderBy,
            skip: sliceSkip,
            take: sliceTake,
            select: {
              id: true,
              type: true,
              round: true,
              format: true,
              scheduledAt: true,
              interviewer: true,
              applicationId: true,
              deletedAt: true,
              deletedById: true,
              application: {
                select: {
                  id: true,
                  deletedAt: true,
                  job: {
                    select: { id: true, title: true, deletedAt: true },
                  },
                  candidate: {
                    select: {
                      id: true,
                      firstName: true,
                      lastName: true,
                      displayName: true,
                      email: true,
                      deletedAt: true,
                    },
                  },
                },
              },
            },
          })
        : Promise.resolve([]),
      shouldQueryEntity("tracking_link")
        ? this.prisma.trackingLink.findMany({
            where: sliceWhere("tracking_link"),
            orderBy: sliceOrderBy,
            skip: sliceSkip,
            take: sliceTake,
            select: {
              id: true,
              name: true,
              source: true,
              token: true,
              jobId: true,
              deletedAt: true,
              deletedById: true,
              job: {
                select: { id: true, title: true, deletedAt: true },
              },
            },
          })
        : Promise.resolve([]),
    ]);

    counts.job = jobCount;
    counts.candidate = candCount;
    counts.application = appCount;
    counts.interview = intvCount;
    counts.tracking_link = linkCount;

    const actorIds = new Set<string>();
    for (const row of [
      ...jobs,
      ...candidates,
      ...applications,
      ...interviews,
      ...trackingLinks,
    ]) {
      if (row.deletedById) {
        actorIds.add(row.deletedById);
      }
    }

    const actorMap = new Map<string, string>();
    if (actorIds.size > 0 && typeof this.prisma.user?.findMany === "function") {
      const actors = await this.prisma.user.findMany({
        where: { id: { in: Array.from(actorIds) } },
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
        },
      });
      for (const actor of actors) {
        const display =
          formatUserDisplayName(actor, nameOrder) || actor.email || actor.id;
        actorMap.set(actor.id, display);
      }
    }

    const missingAppIds = new Set<string>();
    for (const intv of interviews) {
      if (!intv.application && intv.applicationId) {
        missingAppIds.add(intv.applicationId);
      }
    }
    const fallbackApps =
      missingAppIds.size > 0
        ? await this.prisma.application.findMany({
            where: {
              organizationId,
              id: { in: Array.from(missingAppIds) },
            },
            select: {
              id: true,
              jobId: true,
              candidateId: true,
              deletedAt: true,
            },
          })
        : [];
    const fallbackAppMap = new Map(fallbackApps.map((a) => [a.id, a]));

    const missingJobIds = new Set<string>();
    const missingCandIds = new Set<string>();
    for (const app of applications) {
      if (!app.job && app.jobId) missingJobIds.add(app.jobId);
      if (!app.candidate && app.candidateId)
        missingCandIds.add(app.candidateId);
    }
    for (const app of fallbackApps) {
      if (app.jobId) missingJobIds.add(app.jobId);
      if (app.candidateId) missingCandIds.add(app.candidateId);
    }
    for (const link of trackingLinks) {
      if (!link.job && link.jobId) missingJobIds.add(link.jobId);
    }

    const [fallbackJobs, fallbackCands] = await Promise.all([
      missingJobIds.size > 0
        ? this.prisma.job.findMany({
            where: { organizationId, id: { in: Array.from(missingJobIds) } },
            select: { id: true, title: true, deletedAt: true },
          })
        : Promise.resolve([]),
      missingCandIds.size > 0
        ? this.prisma.candidate.findMany({
            where: { organizationId, id: { in: Array.from(missingCandIds) } },
            select: {
              id: true,
              firstName: true,
              lastName: true,
              displayName: true,
              email: true,
              deletedAt: true,
            },
          })
        : Promise.resolve([]),
    ]);
    const fallbackJobMap = new Map(fallbackJobs.map((j) => [j.id, j]));
    const fallbackCandMap = new Map(fallbackCands.map((c) => [c.id, c]));

    const allItems: TrashItem[] = [];

    for (const job of jobs) {
      if (!job.deletedAt) continue;
      allItems.push(
        this.buildTrashItemEnvelope({
          id: job.id,
          entityType: "job",
          title: job.title,
          subtitle: job.department || job.status,
          deletedAt: job.deletedAt,
          deletedById: job.deletedById,
          actorMap,
          now,
        }),
      );
    }

    for (const cand of candidates) {
      if (!cand.deletedAt) continue;
      allItems.push(
        this.buildTrashItemEnvelope({
          id: cand.id,
          entityType: "candidate",
          title: formatCandidateDisplayName(cand, nameOrder) || cand.email,
          subtitle: cand.email,
          deletedAt: cand.deletedAt,
          deletedById: cand.deletedById,
          actorMap,
          now,
        }),
      );
    }

    for (const app of applications) {
      if (!app.deletedAt) continue;
      const jobRel = app.job ?? fallbackJobMap.get(app.jobId) ?? null;
      const candRel =
        app.candidate ?? fallbackCandMap.get(app.candidateId) ?? null;
      const candLabel = candRel
        ? formatCandidateDisplayName(candRel, nameOrder) || candRel.email
        : "Candidate";
      const jobTitle = jobRel?.title || "Job";
      let blockedByParent: TrashParentBlocker | null = null;
      if (jobRel?.deletedAt) {
        blockedByParent = {
          type: "job",
          id: jobRel.id,
          label: jobRel.title,
        };
      } else if (candRel?.deletedAt) {
        blockedByParent = {
          type: "candidate",
          id: candRel.id,
          label: candLabel,
        };
      }
      allItems.push(
        this.buildTrashItemEnvelope({
          id: app.id,
          entityType: "application",
          title: `${candLabel} — ${jobTitle}`,
          subtitle: app.stage,
          deletedAt: app.deletedAt,
          deletedById: app.deletedById,
          actorMap,
          now,
          blockedByParent,
        }),
      );
    }

    for (const intv of interviews) {
      if (!intv.deletedAt) continue;
      const fallbackApp = fallbackAppMap.get(intv.applicationId);
      const appRel = intv.application
        ? intv.application
        : fallbackApp
          ? {
              id: fallbackApp.id,
              deletedAt: fallbackApp.deletedAt,
              job: fallbackJobMap.get(fallbackApp.jobId) ?? null,
              candidate: fallbackCandMap.get(fallbackApp.candidateId) ?? null,
            }
          : null;
      const candLabel = appRel?.candidate
        ? formatCandidateDisplayName(appRel.candidate, nameOrder) ||
          appRel.candidate.email
        : "Candidate";
      const jobTitle = appRel?.job?.title || "Job";
      let blockedByParent: TrashParentBlocker | null = null;
      if (appRel?.deletedAt) {
        blockedByParent = {
          type: "application",
          id: appRel.id,
          label: `${candLabel} — ${jobTitle}`,
        };
      } else if (appRel?.job?.deletedAt) {
        blockedByParent = {
          type: "job",
          id: appRel.job.id,
          label: appRel.job.title,
        };
      } else if (appRel?.candidate?.deletedAt) {
        blockedByParent = {
          type: "candidate",
          id: appRel.candidate.id,
          label: candLabel,
        };
      }
      const subtitleParts: string[] = [String(intv.type)];
      if (intv.round != null) subtitleParts.push(String(intv.round));
      allItems.push(
        this.buildTrashItemEnvelope({
          id: intv.id,
          entityType: "interview",
          title: `${candLabel} — ${jobTitle}`,
          subtitle: subtitleParts.join(" • "),
          interviewMeta: {
            type: intv.type ? String(intv.type) : null,
            round: intv.round ?? null,
            format: intv.format ? String(intv.format) : null,
            scheduledAt: intv.scheduledAt
              ? this.toIsoString(intv.scheduledAt)
              : null,
            interviewer: intv.interviewer ?? null,
          },
          deletedAt: intv.deletedAt,
          deletedById: intv.deletedById,
          actorMap,
          now,
          blockedByParent,
        }),
      );
    }

    for (const link of trackingLinks) {
      if (!link.deletedAt) continue;
      const linkJobRel =
        link.job ??
        (link.jobId ? (fallbackJobMap.get(link.jobId) ?? null) : null);
      const blockedByParent: TrashParentBlocker | null = linkJobRel?.deletedAt
        ? {
            type: "job",
            id: linkJobRel.id,
            label: linkJobRel.title,
          }
        : null;
      allItems.push(
        this.buildTrashItemEnvelope({
          id: link.id,
          entityType: "tracking_link",
          title: link.name,
          subtitle: linkJobRel?.title
            ? `${link.source} • ${linkJobRel.title}`
            : link.source,
          deletedAt: link.deletedAt,
          deletedById: link.deletedById,
          actorMap,
          now,
          blockedByParent,
        }),
      );
    }

    allItems.sort((a, b) => {
      const timeDiff =
        new Date(b.deletedAt).getTime() - new Date(a.deletedAt).getTime();
      if (timeDiff !== 0) return timeDiff;
      if (a.entityType !== b.entityType) {
        return a.entityType < b.entityType ? -1 : 1;
      }
      if (b.id !== a.id) {
        return b.id < a.id ? -1 : 1;
      }
      return 0;
    });

    const pagedItems =
      activeFilter === "all" && !sqlPagedIdsByType
        ? allItems.slice((safePage - 1) * safeLimit, safePage * safeLimit)
        : allItems;
    const total =
      activeFilter === "all"
        ? TRASH_ENTITY_TYPES.reduce((sum, type) => sum + counts[type], 0)
        : counts[activeFilter];

    return {
      items: pagedItems,
      counts,
      allowedTypes,
      total,
      page: safePage,
      limit: safeLimit,
      totalPages: calculateTotalPages(total, safeLimit, 1),
    };
  }

  private assertRecoveryWindow(
    entityType: TrashEntityType,
    id: string,
    deletedAt: Date | string | null | undefined,
  ): void {
    if (!deletedAt) {
      throw new AppNotFoundException(
        APP_ERROR_CODES.RESOURCE_NOT_FOUND,
        `Deleted ${entityType} '${id}' not found`,
        { entityType, id },
      );
    }
    if (!isWithinSoftDeleteRecoveryWindow(deletedAt)) {
      throw new AppForbiddenException(
        APP_ERROR_CODES.RECOVERY_WINDOW_EXPIRED,
        "The 30-day self-service recovery window has expired. Please contact Support to recover this item.",
        { entityType, id },
      );
    }
  }

  async restoreItem(
    organizationId: string,
    userId: string,
    role: string,
    isOwner: boolean,
    entityTypeRaw: string,
    id: string,
    actorName?: string,
  ): Promise<RestoreTrashResult> {
    if (!TRASH_ENTITY_TYPES.includes(entityTypeRaw as TrashEntityType)) {
      throw new AppBadRequestException(
        APP_ERROR_CODES.VALIDATION_ERROR,
        `Unsupported trash entity type '${entityTypeRaw}'.`,
      );
    }
    const entityType = entityTypeRaw as TrashEntityType;

    const permitted = await this.checkPermission(
      organizationId,
      role,
      isOwner,
      TRASH_ENTITY_PERMISSION_MAP[entityType],
    );
    if (!permitted) {
      throw new AppForbiddenException(
        APP_ERROR_CODES.FORBIDDEN,
        "You do not have permission to restore this item.",
      );
    }

    const nameOrder = await this.getNameOrder(organizationId, {
      throwOnError: true,
    });
    const now = toInstant();

    const restoreHandlers: Record<
      TrashEntityType,
      () => Promise<RestoreTrashResult>
    > = {
      job: () => this.restoreJob(organizationId, userId, id, now),
      candidate: () =>
        this.restoreCandidate(
          organizationId,
          userId,
          id,
          nameOrder,
          now,
          role,
          actorName,
        ),
      application: () =>
        this.restoreApplication(
          organizationId,
          userId,
          id,
          nameOrder,
          now,
          role,
          actorName,
        ),
      interview: () =>
        this.restoreInterview(
          organizationId,
          userId,
          actorName,
          role,
          id,
          nameOrder,
          now,
        ),
      tracking_link: () =>
        this.restoreTrackingLink(organizationId, userId, id, now),
    };

    return restoreHandlers[entityType]();
  }

  private async restoreJob(
    organizationId: string,
    userId: string,
    id: string,
    now: Date,
  ): Promise<RestoreTrashResult> {
    const entityType: TrashEntityType = "job";
    const job = await this.prisma.job.findFirst({
      where: { id, organizationId },
      select: { id: true, title: true, deletedAt: true },
    });
    if (!job || !job.deletedAt) {
      throw new AppNotFoundException(
        APP_ERROR_CODES.JOB_NOT_FOUND,
        `Deleted job '${id}' not found`,
        { id },
      );
    }
    this.assertRecoveryWindow(entityType, id, job.deletedAt);

    await runInTransaction(this.prisma, async (tx) => {
      const updated = await tx.job.updateMany({
        where: { id, organizationId, deletedAt: job.deletedAt },
        data: { deletedAt: null, deletedById: null, updatedAt: now },
      });
      if (updated.count !== 1) {
        throw new AppNotFoundException(
          APP_ERROR_CODES.JOB_NOT_FOUND,
          `Deleted job '${id}' not found`,
          { id },
        );
      }
      await this.auditLog?.logOrg(
        organizationId,
        userId,
        AUDIT_ACTIONS.JOB_RESTORED,
        AUDIT_RESOURCES.JOB,
        { jobId: id, title: job.title },
        tx,
        { targetId: id, targetLabel: job.title },
      );
    });

    this.eventsService?.emit({
      type: "JOBS_CHANGED",
      organizationId,
      data: { jobId: id },
    });
    this.eventsService?.emit({
      type: "APPLICATIONS_CHANGED",
      organizationId,
      data: { jobId: id },
    });
    this.eventsService?.emit({
      type: "INTERVIEWS_CHANGED",
      organizationId,
      data: { jobId: id },
    });

    return { success: true, entityType, id };
  }

  private async restoreCandidate(
    organizationId: string,
    userId: string,
    id: string,
    nameOrder: NameDisplayOrder,
    now: Date,
    role?: string,
    actorName?: string,
  ): Promise<RestoreTrashResult> {
    const entityType: TrashEntityType = "candidate";
    const candidate = await this.prisma.candidate.findFirst({
      where: { id, organizationId },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        displayName: true,
        email: true,
        deletedAt: true,
      },
    });
    if (!candidate || !candidate.deletedAt) {
      throw new AppNotFoundException(
        APP_ERROR_CODES.CANDIDATE_NOT_FOUND,
        `Deleted candidate '${id}' not found`,
        { id },
      );
    }
    this.assertRecoveryWindow(entityType, id, candidate.deletedAt);

    const candLabel =
      formatCandidateDisplayName(candidate, nameOrder) || candidate.email;
    const conflicting = await this.prisma.candidate.findFirst({
      where: {
        organizationId,
        deletedAt: null,
        id: { not: id },
        email: { equals: candidate.email, mode: "insensitive" },
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        displayName: true,
        email: true,
      },
    });
    if (conflicting) {
      const existingLabel =
        formatCandidateDisplayName(conflicting, nameOrder) || conflicting.email;
      throw new AppConflictException(
        APP_ERROR_CODES.RESTORE_CONFLICT_EMAIL,
        `An active candidate with email '${candidate.email}' already exists.`,
        {
          email: candidate.email,
          existingId: conflicting.id,
          existingLabel,
        },
      );
    }

    try {
      await runInTransaction(this.prisma, async (tx) => {
        const updated = await tx.candidate.updateMany({
          where: { id, organizationId, deletedAt: candidate.deletedAt },
          data: { deletedAt: null, deletedById: null, updatedAt: now },
        });
        if (updated.count !== 1) {
          throw new AppNotFoundException(
            APP_ERROR_CODES.CANDIDATE_NOT_FOUND,
            `Deleted candidate '${id}' not found`,
            { id },
          );
        }
        await this.auditLog?.logOrg(
          organizationId,
          userId,
          AUDIT_ACTIONS.CANDIDATE_RESTORED,
          AUDIT_RESOURCES.CANDIDATE,
          { candidateId: id, email: candidate.email },
          tx,
          { targetId: id, targetLabel: candLabel },
        );
      });
    } catch (error: unknown) {
      if (isPrismaUniqueConstraintError(error)) {
        throw new AppConflictException(
          APP_ERROR_CODES.RESTORE_CONFLICT_EMAIL,
          `An active candidate with email '${candidate.email}' already exists.`,
          { email: candidate.email },
        );
      }
      throw error;
    }

    if (this.activitiesService) {
      try {
        await this.activitiesService.createActivity({
          organizationId,
          candidateId: id,
          applicationId: null,
          type: "NOTE_ADDED",
          title: "Candidate Profile Restored",
          description: `Candidate profile for ${candLabel} was restored from trash.`,
          actorId: userId,
          actorName: actorName?.trim() || "HR Team",
          actorRole: role || null,
          metadata: {
            action: "CANDIDATE_RESTORED",
            subType: "CANDIDATE_RESTORED",
            candidateName: candLabel,
          },
        });
        this.eventsService?.emit({
          type: "ACTIVITIES_CHANGED",
          organizationId,
          data: { candidateId: id },
        });
      } catch {
        // Fail-open activity logging
      }
    }

    this.eventsService?.emit({
      type: "CANDIDATES_CHANGED",
      organizationId,
      data: { candidateId: id },
    });
    this.eventsService?.emit({
      type: "APPLICATIONS_CHANGED",
      organizationId,
      data: { candidateId: id },
    });
    this.eventsService?.emit({
      type: "INTERVIEWS_CHANGED",
      organizationId,
      data: { candidateId: id },
    });
    this.eventsService?.emit({
      type: "SOURCING_CHANGED",
      organizationId,
      data: { candidateId: id },
    });

    return { success: true, entityType, id };
  }

  private async restoreApplication(
    organizationId: string,
    userId: string,
    id: string,
    nameOrder: NameDisplayOrder,
    now: Date,
    role?: string,
    actorName?: string,
  ): Promise<RestoreTrashResult> {
    const entityType: TrashEntityType = "application";
    const app = await this.prisma.application.findFirst({
      where: { id, organizationId },
      select: {
        id: true,
        jobId: true,
        candidateId: true,
        stage: true,
        stageId: true,
        deletedAt: true,
      },
    });
    if (!app || !app.deletedAt) {
      throw new AppNotFoundException(
        APP_ERROR_CODES.APPLICATION_NOT_FOUND,
        `Deleted application '${id}' not found`,
        { id },
      );
    }
    this.assertRecoveryWindow(entityType, id, app.deletedAt);

    const [job, candidate] = await Promise.all([
      this.prisma.job.findFirst({
        where: { id: app.jobId, organizationId },
        select: { id: true, title: true, deletedAt: true },
      }),
      this.prisma.candidate.findFirst({
        where: { id: app.candidateId, organizationId },
        select: {
          id: true,
          firstName: true,
          lastName: true,
          displayName: true,
          email: true,
          deletedAt: true,
        },
      }),
    ]);

    if (!job || job.deletedAt) {
      this.throwParentDeleted("job", app.jobId);
    }
    if (!candidate || candidate.deletedAt) {
      this.throwParentDeleted("candidate", app.candidateId);
    }

    const duplicate = await this.prisma.application.findFirst({
      where: {
        organizationId,
        candidateId: app.candidateId,
        jobId: app.jobId,
        deletedAt: null,
        id: { not: id },
      },
      select: { id: true },
    });
    if (duplicate) {
      throw new AppConflictException(
        APP_ERROR_CODES.RESTORE_CONFLICT_APPLICATION,
        "An active application for this candidate and job already exists.",
        {
          existingId: duplicate.id,
          candidateId: app.candidateId,
          jobId: app.jobId,
        },
      );
    }

    const candLabel =
      formatCandidateDisplayName(candidate, nameOrder) || candidate.email;

    try {
      await runInTransaction(this.prisma, async (tx) => {
        await this.lockActiveParentInTx(tx, organizationId, "job", app.jobId);
        await this.lockActiveParentInTx(
          tx,
          organizationId,
          "candidate",
          app.candidateId,
        );

        const duplicateInTx = await tx.application.findFirst({
          where: {
            organizationId,
            candidateId: app.candidateId,
            jobId: app.jobId,
            deletedAt: null,
            id: { not: id },
          },
          select: { id: true },
        });
        if (duplicateInTx) {
          throw new AppConflictException(
            APP_ERROR_CODES.RESTORE_CONFLICT_APPLICATION,
            "An active application for this candidate and job already exists.",
            {
              existingId: duplicateInTx.id,
              candidateId: app.candidateId,
              jobId: app.jobId,
            },
          );
        }

        let currentStage: { category: ApplicationStage } | null = null;
        if (app.stageId) {
          const hasQueryRaw =
            typeof (tx as { $queryRaw?: unknown }).$queryRaw === "function";
          if (hasQueryRaw) {
            const lockedStages = await tx.$queryRaw<
              Array<{ category: ApplicationStage }>
            >(Prisma.sql`
              SELECT "category"
              FROM "pipeline_stage"
              WHERE "id" = ${app.stageId}
                AND "organizationId" = ${organizationId}
              FOR SHARE
            `);
            currentStage = lockedStages[0] ?? null;
          } else {
            currentStage = await tx.pipelineStage.findFirst({
              where: { id: app.stageId, organizationId },
              select: { category: true },
            });
          }
        }
        const updated = await tx.application.updateMany({
          where: { id, organizationId, deletedAt: app.deletedAt },
          data: {
            deletedAt: null,
            deletedById: null,
            ...(currentStage ? { stage: currentStage.category } : {}),
            updatedAt: now,
          },
        });
        if (updated.count !== 1) {
          throw new AppNotFoundException(
            APP_ERROR_CODES.APPLICATION_NOT_FOUND,
            `Deleted application '${id}' not found`,
            { id },
          );
        }
        await this.auditLog?.logOrg(
          organizationId,
          userId,
          AUDIT_ACTIONS.APPLICATION_RESTORED,
          AUDIT_RESOURCES.APPLICATION,
          {
            applicationId: id,
            jobId: app.jobId,
            candidateId: app.candidateId,
          },
          tx,
          { targetId: id, targetLabel: `${candLabel} — ${job.title}` },
        );
      });
    } catch (error: unknown) {
      if (isPrismaUniqueConstraintError(error)) {
        throw new AppConflictException(
          APP_ERROR_CODES.RESTORE_CONFLICT_APPLICATION,
          "An active application for this candidate and job already exists.",
          { candidateId: app.candidateId, jobId: app.jobId },
        );
      }
      throw error;
    }

    if (this.activitiesService) {
      try {
        await this.activitiesService.createActivity({
          organizationId,
          candidateId: app.candidateId,
          applicationId: id,
          type: "NOTE_ADDED",
          title: `Application Restored: ${job.title}`,
          description: `Application for job '${job.title}' was restored from trash.`,
          actorId: userId,
          actorName: actorName?.trim() || "HR Team",
          actorRole: role || null,
          metadata: {
            action: "APPLICATION_RESTORED",
            subType: "APPLICATION_RESTORED",
            applicationId: id,
            jobId: app.jobId,
            jobTitle: job.title,
            candidateName: candLabel,
          },
        });
        this.eventsService?.emit({
          type: "ACTIVITIES_CHANGED",
          organizationId,
          data: { candidateId: app.candidateId, applicationId: id },
        });
      } catch {
        // Fail-open activity logging
      }
    }

    this.eventsService?.emit({
      type: "CANDIDATES_CHANGED",
      organizationId,
      data: { candidateId: app.candidateId },
    });
    this.eventsService?.emit({
      type: "APPLICATIONS_CHANGED",
      organizationId,
      data: { applicationId: id },
    });
    this.eventsService?.emit({
      type: "INTERVIEWS_CHANGED",
      organizationId,
      data: { applicationId: id },
    });
    this.eventsService?.emit({
      type: "JOBS_CHANGED",
      organizationId,
      data: { jobId: app.jobId },
    });
    this.eventsService?.emit({
      type: "SOURCING_CHANGED",
      organizationId,
      data: { applicationId: id },
    });

    return { success: true, entityType, id };
  }

  private async restoreInterview(
    organizationId: string,
    userId: string,
    actorName: string | undefined,
    role: string | undefined,
    id: string,
    nameOrder: NameDisplayOrder,
    now: Date,
  ): Promise<RestoreTrashResult> {
    const entityType: TrashEntityType = "interview";
    const interview = await this.prisma.interview.findFirst({
      where: { id, organizationId },
      select: {
        id: true,
        applicationId: true,
        type: true,
        round: true,
        deletedAt: true,
      },
    });
    if (!interview || !interview.deletedAt) {
      throw new AppNotFoundException(
        APP_ERROR_CODES.INTERVIEW_NOT_FOUND,
        `Deleted interview '${id}' not found`,
        { id },
      );
    }
    this.assertRecoveryWindow(entityType, id, interview.deletedAt);

    const app = await this.prisma.application.findFirst({
      where: { id: interview.applicationId, organizationId },
      select: { id: true, jobId: true, candidateId: true, deletedAt: true },
    });
    if (!app || app.deletedAt) {
      this.throwParentDeleted("application", interview.applicationId);
    }

    const [job, candidate] = await Promise.all([
      this.prisma.job.findFirst({
        where: { id: app.jobId, organizationId },
        select: { id: true, title: true, deletedAt: true },
      }),
      this.prisma.candidate.findFirst({
        where: { id: app.candidateId, organizationId },
        select: {
          id: true,
          firstName: true,
          lastName: true,
          displayName: true,
          email: true,
          deletedAt: true,
        },
      }),
    ]);

    if (!job || job.deletedAt) {
      this.throwParentDeleted("job", app.jobId);
    }
    if (!candidate || candidate.deletedAt) {
      this.throwParentDeleted("candidate", app.candidateId);
    }

    const candLabel =
      formatCandidateDisplayName(candidate, nameOrder) || candidate.email;
    await runInTransaction(this.prisma, async (tx) => {
      await this.lockActiveParentInTx(
        tx,
        organizationId,
        "application",
        interview.applicationId,
      );
      await this.lockActiveParentInTx(tx, organizationId, "job", app.jobId);
      await this.lockActiveParentInTx(
        tx,
        organizationId,
        "candidate",
        app.candidateId,
      );

      const updated = await tx.interview.updateMany({
        where: { id, organizationId, deletedAt: interview.deletedAt },
        data: { deletedAt: null, deletedById: null, updatedAt: now },
      });
      if (updated.count !== 1) {
        throw new AppNotFoundException(
          APP_ERROR_CODES.INTERVIEW_NOT_FOUND,
          `Deleted interview '${id}' not found`,
          { id },
        );
      }
      await this.auditLog?.logOrg(
        organizationId,
        userId,
        AUDIT_ACTIONS.INTERVIEW_RESTORED,
        AUDIT_RESOURCES.INTERVIEW,
        { interviewId: id, applicationId: interview.applicationId },
        tx,
        { targetId: id, targetLabel: `${candLabel} — ${job.title}` },
      );
      if (typeof tx.activityLog?.create === "function") {
        await tx.activityLog.create({
          data: {
            id: crypto.randomUUID(),
            organizationId,
            candidateId: app.candidateId,
            applicationId: interview.applicationId,
            type: "NOTE_ADDED",
            title: "Interview Restored",
            description: `Interview round ${interview.round ?? 1} was restored from trash.`,
            actorId: userId,
            actorName: actorName?.trim() || "HR Team",
            actorRole: role || null,
            metadata: {
              action: "INTERVIEW_RESTORED",
              subType: "INTERVIEW_RESTORED",
              interviewId: id,
              round: interview.round ?? 1,
            },
            updatedAt: now,
          },
        });
      }
    });

    this.eventsService?.emit({
      type: "INTERVIEWS_CHANGED",
      organizationId,
      data: { interviewId: id, applicationId: interview.applicationId },
    });
    this.eventsService?.emit({
      type: "APPLICATIONS_CHANGED",
      organizationId,
      data: { applicationId: interview.applicationId },
    });
    this.eventsService?.emit({
      type: "ACTIVITIES_CHANGED",
      organizationId,
      data: {
        candidateId: app.candidateId,
        applicationId: interview.applicationId,
      },
    });

    return { success: true, entityType, id };
  }

  private async restoreTrackingLink(
    organizationId: string,
    userId: string,
    id: string,
    now: Date,
  ): Promise<RestoreTrashResult> {
    const entityType: TrashEntityType = "tracking_link";
    const link = await this.prisma.trackingLink.findFirst({
      where: { id, organizationId },
      select: {
        id: true,
        name: true,
        source: true,
        token: true,
        jobId: true,
        deletedAt: true,
      },
    });
    if (!link || !link.deletedAt) {
      throw new AppNotFoundException(
        APP_ERROR_CODES.TRACKING_LINK_NOT_FOUND,
        `Deleted tracking link '${id}' not found`,
        { id },
      );
    }
    this.assertRecoveryWindow(entityType, id, link.deletedAt);

    if (link.jobId) {
      const job = await this.prisma.job.findFirst({
        where: { id: link.jobId, organizationId },
        select: { id: true, deletedAt: true },
      });
      if (!job || job.deletedAt) {
        this.throwParentDeleted("job", link.jobId);
      }
    }

    try {
      await runInTransaction(this.prisma, async (tx) => {
        if (link.jobId) {
          await this.lockActiveParentInTx(
            tx,
            organizationId,
            "job",
            link.jobId,
          );
        }

        const duplicateToken = await tx.trackingLink.findFirst({
          where: {
            organizationId,
            token: link.token,
            deletedAt: null,
            id: { not: id },
          },
          select: { id: true },
        });
        if (duplicateToken) {
          throw new AppConflictException(
            APP_ERROR_CODES.VALIDATION_ERROR,
            `An active tracking link with token '${link.token}' already exists.`,
            { token: link.token },
          );
        }

        const updated = await tx.trackingLink.updateMany({
          where: { id, organizationId, deletedAt: link.deletedAt },
          data: {
            deletedAt: null,
            deletedById: null,
            updatedAt: now,
          },
        });
        if (updated.count !== 1) {
          throw new AppNotFoundException(
            APP_ERROR_CODES.TRACKING_LINK_NOT_FOUND,
            `Deleted tracking link '${id}' not found`,
            { id },
          );
        }
        await this.auditLog?.logOrg(
          organizationId,
          userId,
          AUDIT_ACTIONS.SOURCING_LINK_RESTORED,
          AUDIT_RESOURCES.SOURCING_LINK,
          { linkId: id, source: link.source, token: link.token },
          tx,
          { targetId: id, targetLabel: link.name },
        );
      });
    } catch (error: unknown) {
      if (isPrismaUniqueConstraintError(error)) {
        throw new AppConflictException(
          APP_ERROR_CODES.VALIDATION_ERROR,
          `An active tracking link with token '${link.token}' already exists.`,
          { token: link.token },
        );
      }
      throw error;
    }

    this.eventsService?.emit({
      type: "SOURCING_CHANGED",
      organizationId,
      data: { linkId: id },
    });

    return { success: true, entityType, id };
  }
}
