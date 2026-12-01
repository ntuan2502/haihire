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
  type TrashListResponse,
  type TrashParentBlocker,
} from "@haihire/shared";
import { PermissionResolverService } from "../auth/permission-resolver.service";
import {
  AppBadRequestException,
  AppConflictException,
  AppForbiddenException,
  AppNotFoundException,
} from "../common/app-exception";
import { toInstant } from "../common/date.util";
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
  ): Promise<NameDisplayOrder> {
    const org = await this.prisma.organization.findFirst({
      where: { id: organizationId },
      select: { nameDisplayOrder: true },
    });
    return org?.nameDisplayOrder === "LAST_FIRST" ? "LAST_FIRST" : "FIRST_LAST";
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
              scheduledAt: true,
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
      allItems.push({
        id: job.id,
        entityType: "job",
        title: job.title,
        subtitle: job.department || job.status,
        deletedAt: this.toIsoString(job.deletedAt),
        expiresAt: getSoftDeleteExpiresAt(job.deletedAt).toISOString(),
        daysRemaining: getSoftDeleteDaysRemaining(job.deletedAt, now),
        deletedById: job.deletedById ?? null,
        deletedByName: job.deletedById
          ? (actorMap.get(job.deletedById) ?? null)
          : null,
        blockedByParent: null,
      });
    }

    for (const cand of candidates) {
      if (!cand.deletedAt) continue;
      const candName =
        formatCandidateDisplayName(cand, nameOrder) || cand.email;
      allItems.push({
        id: cand.id,
        entityType: "candidate",
        title: candName,
        subtitle: cand.email,
        deletedAt: this.toIsoString(cand.deletedAt),
        expiresAt: getSoftDeleteExpiresAt(cand.deletedAt).toISOString(),
        daysRemaining: getSoftDeleteDaysRemaining(cand.deletedAt, now),
        deletedById: cand.deletedById ?? null,
        deletedByName: jobOrCandActor(cand.deletedById, actorMap),
        blockedByParent: null,
      });
    }

    function jobOrCandActor(
      deletedById: string | null | undefined,
      actors: Map<string, string>,
    ): string | null {
      return deletedById ? (actors.get(deletedById) ?? null) : null;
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
      allItems.push({
        id: app.id,
        entityType: "application",
        title: `${candLabel} — ${jobTitle}`,
        subtitle: app.stage,
        deletedAt: this.toIsoString(app.deletedAt),
        expiresAt: getSoftDeleteExpiresAt(app.deletedAt).toISOString(),
        daysRemaining: getSoftDeleteDaysRemaining(app.deletedAt, now),
        deletedById: app.deletedById ?? null,
        deletedByName: jobOrCandActor(app.deletedById, actorMap),
        blockedByParent,
      });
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
      allItems.push({
        id: intv.id,
        entityType: "interview",
        title: `${candLabel} — ${jobTitle}`,
        subtitle: subtitleParts.join(" • "),
        deletedAt: this.toIsoString(intv.deletedAt),
        expiresAt: getSoftDeleteExpiresAt(intv.deletedAt).toISOString(),
        daysRemaining: getSoftDeleteDaysRemaining(intv.deletedAt, now),
        deletedById: intv.deletedById ?? null,
        deletedByName: jobOrCandActor(intv.deletedById, actorMap),
        blockedByParent,
      });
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
      allItems.push({
        id: link.id,
        entityType: "tracking_link",
        title: link.name,
        subtitle: linkJobRel?.title
          ? `${link.source} • ${linkJobRel.title}`
          : link.source,
        deletedAt: this.toIsoString(link.deletedAt),
        expiresAt: getSoftDeleteExpiresAt(link.deletedAt).toISOString(),
        daysRemaining: getSoftDeleteDaysRemaining(link.deletedAt, now),
        deletedById: link.deletedById ?? null,
        deletedByName: jobOrCandActor(link.deletedById, actorMap),
        blockedByParent,
      });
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
      totalPages: Math.max(1, Math.ceil(total / safeLimit)),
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

    const nameOrder = await this.getNameOrder(organizationId);
    const now = toInstant();

    if (entityType === "job") {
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

    if (entityType === "candidate") {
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
          formatCandidateDisplayName(conflicting, nameOrder) ||
          conflicting.email;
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

    if (entityType === "application") {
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
        throw new AppConflictException(
          APP_ERROR_CODES.RESTORE_PARENT_DELETED,
          "Parent job is still deleted. Please restore the job first.",
          { parentType: "job", parentId: app.jobId },
        );
      }
      if (!candidate || candidate.deletedAt) {
        throw new AppConflictException(
          APP_ERROR_CODES.RESTORE_PARENT_DELETED,
          "Parent candidate is still deleted. Please restore the candidate first.",
          { parentType: "candidate", parentId: app.candidateId },
        );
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
          const hasQueryRaw =
            typeof (tx as { $queryRaw?: unknown }).$queryRaw === "function";
          if (hasQueryRaw) {
            const lockedJobs = await tx.$queryRaw<Array<{ id: string }>>(
              Prisma.sql`
                SELECT "id"
                FROM "job"
                WHERE "id" = ${app.jobId}
                  AND "organizationId" = ${organizationId}
                  AND "deletedAt" IS NULL
                FOR SHARE
              `,
            );
            if (Array.isArray(lockedJobs) && lockedJobs.length === 0) {
              throw new AppConflictException(
                APP_ERROR_CODES.RESTORE_PARENT_DELETED,
                "Parent job is still deleted. Please restore the job first.",
                { parentType: "job", parentId: app.jobId },
              );
            }
            const lockedCandidates = await tx.$queryRaw<Array<{ id: string }>>(
              Prisma.sql`
                SELECT "id"
                FROM "candidate"
                WHERE "id" = ${app.candidateId}
                  AND "organizationId" = ${organizationId}
                  AND "deletedAt" IS NULL
                FOR SHARE
              `,
            );
            if (
              Array.isArray(lockedCandidates) &&
              lockedCandidates.length === 0
            ) {
              throw new AppConflictException(
                APP_ERROR_CODES.RESTORE_PARENT_DELETED,
                "Parent candidate is still deleted. Please restore the candidate first.",
                { parentType: "candidate", parentId: app.candidateId },
              );
            }
          }

          const [jobInTx, candidateInTx] = await Promise.all([
            tx.job.findFirst({
              where: { id: app.jobId, organizationId, deletedAt: null },
              select: { id: true },
            }),
            tx.candidate.findFirst({
              where: {
                id: app.candidateId,
                organizationId,
                deletedAt: null,
              },
              select: { id: true },
            }),
          ]);
          if (!jobInTx) {
            throw new AppConflictException(
              APP_ERROR_CODES.RESTORE_PARENT_DELETED,
              "Parent job is still deleted. Please restore the job first.",
              { parentType: "job", parentId: app.jobId },
            );
          }
          if (!candidateInTx) {
            throw new AppConflictException(
              APP_ERROR_CODES.RESTORE_PARENT_DELETED,
              "Parent candidate is still deleted. Please restore the candidate first.",
              { parentType: "candidate", parentId: app.candidateId },
            );
          }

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

    if (entityType === "interview") {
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
        throw new AppConflictException(
          APP_ERROR_CODES.RESTORE_PARENT_DELETED,
          "Parent application is still deleted. Please restore the application first.",
          { parentType: "application", parentId: interview.applicationId },
        );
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
        throw new AppConflictException(
          APP_ERROR_CODES.RESTORE_PARENT_DELETED,
          "Parent job is still deleted. Please restore the job first.",
          { parentType: "job", parentId: app.jobId },
        );
      }
      if (!candidate || candidate.deletedAt) {
        throw new AppConflictException(
          APP_ERROR_CODES.RESTORE_PARENT_DELETED,
          "Parent candidate is still deleted. Please restore the candidate first.",
          { parentType: "candidate", parentId: app.candidateId },
        );
      }

      const candLabel =
        formatCandidateDisplayName(candidate, nameOrder) || candidate.email;
      await runInTransaction(this.prisma, async (tx) => {
        if (typeof (tx as { $queryRaw?: unknown }).$queryRaw === "function") {
          const lockedApps = await tx.$queryRaw<Array<{ id: string }>>(
            Prisma.sql`
              SELECT "id"
              FROM "application"
              WHERE "id" = ${interview.applicationId}
                AND "organizationId" = ${organizationId}
                AND "deletedAt" IS NULL
              FOR SHARE
            `,
          );
          if (Array.isArray(lockedApps) && lockedApps.length === 0) {
            throw new AppConflictException(
              APP_ERROR_CODES.RESTORE_PARENT_DELETED,
              "Parent application is still deleted. Please restore the application first.",
              { parentType: "application", parentId: interview.applicationId },
            );
          }
          const lockedJobs = await tx.$queryRaw<Array<{ id: string }>>(
            Prisma.sql`
              SELECT "id"
              FROM "job"
              WHERE "id" = ${app.jobId}
                AND "organizationId" = ${organizationId}
                AND "deletedAt" IS NULL
              FOR SHARE
            `,
          );
          if (Array.isArray(lockedJobs) && lockedJobs.length === 0) {
            throw new AppConflictException(
              APP_ERROR_CODES.RESTORE_PARENT_DELETED,
              "Parent job is still deleted. Please restore the job first.",
              { parentType: "job", parentId: app.jobId },
            );
          }
          const lockedCandidates = await tx.$queryRaw<Array<{ id: string }>>(
            Prisma.sql`
              SELECT "id"
              FROM "candidate"
              WHERE "id" = ${app.candidateId}
                AND "organizationId" = ${organizationId}
                AND "deletedAt" IS NULL
              FOR SHARE
            `,
          );
          if (
            Array.isArray(lockedCandidates) &&
            lockedCandidates.length === 0
          ) {
            throw new AppConflictException(
              APP_ERROR_CODES.RESTORE_PARENT_DELETED,
              "Parent candidate is still deleted. Please restore the candidate first.",
              { parentType: "candidate", parentId: app.candidateId },
            );
          }
        }

        const [appInTx, jobInTx, candidateInTx] = await Promise.all([
          tx.application.findFirst({
            where: {
              id: interview.applicationId,
              organizationId,
              deletedAt: null,
            },
            select: { id: true },
          }),
          tx.job.findFirst({
            where: { id: app.jobId, organizationId, deletedAt: null },
            select: { id: true },
          }),
          tx.candidate.findFirst({
            where: { id: app.candidateId, organizationId, deletedAt: null },
            select: { id: true },
          }),
        ]);
        if (!appInTx) {
          throw new AppConflictException(
            APP_ERROR_CODES.RESTORE_PARENT_DELETED,
            "Parent application is still deleted. Please restore the application first.",
            { parentType: "application", parentId: interview.applicationId },
          );
        }
        if (!jobInTx) {
          throw new AppConflictException(
            APP_ERROR_CODES.RESTORE_PARENT_DELETED,
            "Parent job is still deleted. Please restore the job first.",
            { parentType: "job", parentId: app.jobId },
          );
        }
        if (!candidateInTx) {
          throw new AppConflictException(
            APP_ERROR_CODES.RESTORE_PARENT_DELETED,
            "Parent candidate is still deleted. Please restore the candidate first.",
            { parentType: "candidate", parentId: app.candidateId },
          );
        }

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

      return { success: true, entityType, id };
    }

    // entityType === "tracking_link"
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
        throw new AppConflictException(
          APP_ERROR_CODES.RESTORE_PARENT_DELETED,
          "Parent job is still deleted. Please restore the job first.",
          { parentType: "job", parentId: link.jobId },
        );
      }
    }

    try {
      await runInTransaction(this.prisma, async (tx) => {
        if (link.jobId) {
          if (typeof (tx as { $queryRaw?: unknown }).$queryRaw === "function") {
            const lockedJobs = await tx.$queryRaw<Array<{ id: string }>>(
              Prisma.sql`
                SELECT "id"
                FROM "job"
                WHERE "id" = ${link.jobId}
                  AND "organizationId" = ${organizationId}
                  AND "deletedAt" IS NULL
                FOR SHARE
              `,
            );
            if (Array.isArray(lockedJobs) && lockedJobs.length === 0) {
              throw new AppConflictException(
                APP_ERROR_CODES.RESTORE_PARENT_DELETED,
                "Parent job is still deleted. Please restore the job first.",
                { parentType: "job", parentId: link.jobId },
              );
            }
          }
          const jobInTx = await tx.job.findFirst({
            where: { id: link.jobId, organizationId, deletedAt: null },
            select: { id: true },
          });
          if (!jobInTx) {
            throw new AppConflictException(
              APP_ERROR_CODES.RESTORE_PARENT_DELETED,
              "Parent job is still deleted. Please restore the job first.",
              { parentType: "job", parentId: link.jobId },
            );
          }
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
