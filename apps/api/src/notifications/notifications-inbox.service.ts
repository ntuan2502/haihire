import { Inject, Injectable, Optional } from "@nestjs/common";
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  formatCandidateDisplayName,
  notificationKinds,
  type ListNotificationsQuery,
  type NotificationPreferences,
  type Role,
} from "@haihire/shared";
import { PermissionResolverService } from "../auth/permission-resolver.service";
import {
  buildApplicationScopeWhere,
  resolveWorkspaceReadScope,
} from "../auth/workspace-permission.util";
import { resolveOrgNameDisplayOrder } from "../common/candidate-name.util";
import { calculateTotalPages } from "../common/pagination.util";
import { EventsService } from "../events/events.service";
import { PrismaService } from "../prisma/prisma.service";

export interface NotificationActor {
  id: string;
  organizationId: string;
  role: Role;
  isOwner?: boolean;
}

const PREFERENCES_SELECT = {
  applicationWebsite: true,
  interviewWebsite: true,
  applicationEmail: true,
  interviewEmail: true,
} as const;

@Injectable()
export class NotificationsInboxService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(PermissionResolverService)
    private readonly permissions: PermissionResolverService,
    @Optional()
    @Inject(EventsService)
    private readonly events?: EventsService,
  ) {}

  private emitChanged(user: NotificationActor) {
    this.events?.emit({
      type: "NOTIFICATIONS_CHANGED",
      targetUserId: user.id,
      organizationId: user.organizationId,
    });
  }

  async list(user: NotificationActor, query: ListNotificationsQuery = {}) {
    const readScope = await resolveWorkspaceReadScope(this.permissions, {
      id: user.id,
      role: user.role,
      isOwner: user.isOwner,
      organizationId: user.organizationId,
    });
    const applications = readScope.canViewApplications;
    const interviews = readScope.canViewInterviews;
    const allowedKinds = notificationKinds.filter((kind) =>
      kind === "applicationReceived" ? applications : interviews,
    );
    const filteredKinds =
      query.kind && query.kind !== "all"
        ? allowedKinds.includes(query.kind)
          ? [query.kind]
          : []
        : allowedKinds;

    const hasQueryParams =
      query.page !== undefined ||
      query.limit !== undefined ||
      query.status !== undefined ||
      query.kind !== undefined;
    const page = query.page ?? 1;
    const limit = query.limit ?? (hasQueryParams ? 20 : 30);
    const skip = (page - 1) * limit;

    return this.prisma.withTenantRls(user.organizationId, async (tx) => {
      const needsAppScope = readScope.canViewAssignedApplications;
      const needsInterviewScope =
        !readScope.canViewAllInterviews && readScope.canViewOwnInterviews;

      const [scopedAppIds, scopedInterviewIds] = await Promise.all([
        needsAppScope && tx.application?.findMany
          ? tx.application
              .findMany({
                where: {
                  organizationId: user.organizationId,
                  deletedAt: null,
                  ...buildApplicationScopeWhere(readScope),
                },
                select: { id: true },
              })
              .then((rows) => rows.map((r) => r.id))
          : Promise.resolve<string[] | undefined>(undefined),
        needsInterviewScope && tx.interview?.findMany
          ? tx.interview
              .findMany({
                where: {
                  organizationId: user.organizationId,
                  deletedAt: null,
                  interviewerId: user.id,
                },
                select: { id: true },
              })
              .then((rows) => rows.map((r) => r.id))
          : Promise.resolve<string[] | undefined>(undefined),
      ]);

      const buildKindScopeOr = (kinds: readonly string[]) =>
        kinds.map((kind) => {
          if (kind === "applicationReceived" && scopedAppIds) {
            return { kind, resourceId: { in: scopedAppIds } };
          }
          if (
            (kind === "interviewScheduled" || kind === "interviewChanged") &&
            scopedInterviewIds
          ) {
            return { kind, resourceId: { in: scopedInterviewIds } };
          }
          return { kind };
        });

      const hasScopedResourceFilter = Boolean(
        scopedAppIds || scopedInterviewIds,
      );
      const buildKindScopeWhere = (kinds: string[]) =>
        hasScopedResourceFilter && kinds.length > 0
          ? { OR: buildKindScopeOr(kinds) }
          : { kind: { in: kinds } };

      const baseWhere = {
        organizationId: user.organizationId,
        userId: user.id,
        ...buildKindScopeWhere(allowedKinds),
      };
      const filteredWhere = {
        organizationId: user.organizationId,
        userId: user.id,
        ...buildKindScopeWhere(filteredKinds),
        ...(query.status === "unread"
          ? { readAt: null }
          : query.status === "read"
            ? { readAt: { not: null } }
            : {}),
      };

      const [rawItems, unreadCount, total] = await Promise.all([
        tx.notification.findMany({
          where: filteredWhere,
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          skip,
          take: limit,
          select: {
            id: true,
            kind: true,
            resourceId: true,
            createdAt: true,
            readAt: true,
          },
        }),
        tx.notification.count({
          where: { ...baseWhere, readAt: null },
        }),
        tx.notification.count({
          where: filteredWhere,
        }),
      ]);

      const totalPages = calculateTotalPages(total, limit);

      if (rawItems.length === 0) {
        return {
          items: rawItems,
          unreadCount,
          total,
          page,
          limit,
          totalPages,
        };
      }

      const directAppIds = rawItems
        .filter((item) => item.kind === "applicationReceived")
        .map((item) => item.resourceId);
      const interviewIds = rawItems
        .filter((item) => item.kind !== "applicationReceived")
        .map((item) => item.resourceId);
      const cancelledFallbackAppIds = rawItems
        .filter(
          (item) =>
            item.kind === "interviewCancelled" && item.resourceId.includes("|"),
        )
        .map((item) => item.resourceId.split("|")[1])
        .filter((appId): appId is string => Boolean(appId));

      const allAppIds = Array.from(
        new Set([...directAppIds, ...cancelledFallbackAppIds]),
      );

      const nameOrder = await resolveOrgNameDisplayOrder(
        tx,
        user.organizationId,
      );
      const appRows =
        allAppIds.length > 0 && tx.application?.findMany
          ? await tx.application.findMany({
              where: {
                id: { in: allAppIds },
                organizationId: user.organizationId,
                deletedAt: null,
                candidate: { deletedAt: null },
                job: { deletedAt: null },
                ...buildApplicationScopeWhere(readScope),
              },
              select: {
                id: true,
                candidate: {
                  select: {
                    displayName: true,
                    firstName: true,
                    lastName: true,
                  },
                },
                job: { select: { title: true } },
              },
            })
          : [];

      const interviewRows =
        interviewIds.length > 0 && tx.interview?.findMany
          ? await tx.interview.findMany({
              where: {
                id: { in: interviewIds },
                organizationId: user.organizationId,
                deletedAt: null,
                ...(readScope.interviewerFilterId
                  ? { interviewerId: readScope.interviewerFilterId }
                  : {}),
                application: {
                  deletedAt: null,
                  candidate: { deletedAt: null },
                  job: { deletedAt: null },
                },
              },
              select: {
                id: true,
                scheduledAt: true,
                round: true,
                application: {
                  select: {
                    candidate: {
                      select: {
                        displayName: true,
                        firstName: true,
                        lastName: true,
                      },
                    },
                    job: { select: { title: true } },
                  },
                },
              },
            })
          : [];

      const appMap = new Map(appRows.map((row) => [row.id, row]));
      const interviewMap = new Map(interviewRows.map((row) => [row.id, row]));

      const enriched = rawItems.map((item) => {
        if (item.kind === "applicationReceived") {
          const app = appMap.get(item.resourceId);
          if (!app) return item;
          return {
            ...item,
            candidateName:
              formatCandidateDisplayName(app.candidate, nameOrder) || null,
            jobTitle: app.job?.title ?? null,
          };
        }
        const intv = interviewMap.get(item.resourceId);
        if (intv) {
          return {
            ...item,
            candidateName:
              formatCandidateDisplayName(
                intv.application?.candidate,
                nameOrder,
              ) || null,
            jobTitle: intv.application?.job?.title ?? null,
            scheduledAt:
              (intv.scheduledAt as Date | string) instanceof Date
                ? (intv.scheduledAt as Date).toISOString()
                : String(intv.scheduledAt),
            round: intv.round ?? null,
          };
        }
        if (
          item.kind === "interviewCancelled" &&
          item.resourceId.includes("|")
        ) {
          const [origId, fallbackAppId, fallbackScheduledAt, fallbackRound] =
            item.resourceId.split("|");
          const fallbackApp = fallbackAppId
            ? appMap.get(fallbackAppId)
            : undefined;
          return {
            ...item,
            resourceId: origId || item.resourceId,
            candidateName: fallbackApp
              ? formatCandidateDisplayName(fallbackApp.candidate, nameOrder) ||
                null
              : null,
            jobTitle: fallbackApp?.job?.title ?? null,
            scheduledAt: fallbackScheduledAt || null,
            round:
              fallbackRound && !Number.isNaN(Number(fallbackRound))
                ? Number(fallbackRound)
                : null,
          };
        }
        return item;
      });

      return {
        items: enriched,
        unreadCount,
        total,
        page,
        limit,
        totalPages,
      };
    });
  }

  async markReadState(
    user: NotificationActor,
    read: boolean,
    id?: string,
  ): Promise<void> {
    const res = await this.prisma.withTenantRls(user.organizationId, (tx) =>
      tx.notification.updateMany({
        where: {
          ...(id ? { id } : {}),
          organizationId: user.organizationId,
          userId: user.id,
          readAt: read ? null : { not: null },
        },
        data: { readAt: read ? new Date() : null },
      }),
    );
    if (res?.count !== 0) {
      this.emitChanged(user);
    }
  }

  async getPreferences(user: NotificationActor) {
    return (
      (await this.prisma.withTenantRls(user.organizationId, (tx) =>
        tx.notificationPreference.findUnique({
          where: {
            organizationId_userId: {
              organizationId: user.organizationId,
              userId: user.id,
            },
          },
          select: PREFERENCES_SELECT,
        }),
      )) ?? DEFAULT_NOTIFICATION_PREFERENCES
    );
  }

  async updatePreferences(
    user: NotificationActor,
    body: NotificationPreferences,
  ) {
    const identity = { organizationId: user.organizationId, userId: user.id };
    const updated = await this.prisma.withTenantRls(user.organizationId, (tx) =>
      tx.notificationPreference.upsert({
        where: { organizationId_userId: identity },
        create: { ...identity, ...body },
        update: body,
        select: PREFERENCES_SELECT,
      }),
    );
    this.emitChanged(user);
    return updated;
  }
}
