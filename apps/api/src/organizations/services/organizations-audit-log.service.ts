import { Inject, Injectable, Optional } from "@nestjs/common";
import crypto from "node:crypto";
import { Prisma } from "@prisma/client";
import {
  AUDIT_ACTIONS,
  AUDIT_RESOURCES,
  AUDIT_SYSTEM_ACTOR_FILTER,
  SENSITIVE_AUDIT_ACTIONS,
  escapeCsvCell,
  formatUserDisplayName,
  getAuditActionMeta,
  type AuditAction,
  type AuditChangeEntry,
  type AuditLogEnvelopeInput,
  type AuditResource,
} from "@haihire/shared";
import { computeAuditDiff } from "../../common/audit-diff.util";
import { resolveOrgNameDisplayOrder } from "../../common/candidate-name.util";
import { PrismaService } from "../../prisma/prisma.service";
import { toInstant } from "../../common/date.util";
import { correlationStorage } from "../../common/middleware/correlation-id.middleware";
import { EventsService } from "../../events/events.service";

export interface OrgAuditLogFilter {
  action?: string;
  resource?: string;
  actorId?: string;
  targetId?: string;
  search?: string;
  from?: string;
  to?: string;
  limit?: number;
  offset?: number;
}

export interface PlatformAuditLogFilter {
  organizationId?: string;
  action?: string;
  resource?: string;
  limit?: number;
  offset?: number;
}

export interface LogOrgChangeInput {
  organizationId: string;
  actorId?: string | null;
  action: AuditAction | string;
  resource?: AuditResource | string;
  targetId?: string | null;
  targetLabel?: string | null;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
  fields?: string[];
  redactFields?: string[];
  changes?: AuditChangeEntry[] | null;
  metadata?: Record<string, unknown> | null;
  tx?: PrismaService;
  skipIfEmptyChanges?: boolean;
  skipSse?: boolean;
}

const EXPORT_MAX_ROWS = 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

function parseOptionalDate(raw?: string): Date | null {
  if (!raw?.trim()) return null;
  const parsed = new Date(raw.trim());
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

@Injectable()
export class OrganizationsAuditLogService {
  constructor(
    @Inject(PrismaService)
    private readonly prisma: PrismaService,
    @Optional()
    @Inject(EventsService)
    private readonly eventsService?: EventsService,
  ) {}

  private safeParse(value: unknown): unknown {
    if (!value) return null;
    if (typeof value === "string") {
      try {
        return JSON.parse(value);
      } catch {
        return value;
      }
    }
    return value;
  }

  private parseChanges(value: unknown): AuditChangeEntry[] | null {
    const parsed = this.safeParse(value);
    if (!Array.isArray(parsed)) return null;
    return parsed as AuditChangeEntry[];
  }

  private buildOrgWhere(
    organizationId: string,
    filter: OrgAuditLogFilter,
  ): Record<string, unknown> {
    const where: Record<string, unknown> = { organizationId };
    if (filter.action?.trim()) where.action = filter.action.trim();
    if (filter.resource?.trim()) where.resource = filter.resource.trim();
    if (filter.actorId?.trim()) {
      where.actorId =
        filter.actorId.trim() === AUDIT_SYSTEM_ACTOR_FILTER
          ? null
          : filter.actorId.trim();
    }
    const andClauses: Record<string, unknown>[] = [];
    if (filter.targetId?.trim()) {
      const tid = filter.targetId.trim();
      andClauses.push({
        OR: [{ targetId: tid }, { metadata: { path: ["jobId"], equals: tid } }],
      });
    }

    const fromDate = parseOptionalDate(filter.from);
    const toDate = parseOptionalDate(filter.to);
    if (fromDate || toDate) {
      const createdAtRange: Record<string, Date> = {};
      if (fromDate) createdAtRange.gte = fromDate;
      if (toDate) createdAtRange.lte = toDate;
      where.createdAt = createdAtRange;
    }

    const term = filter.search?.trim();
    if (term) {
      andClauses.push({
        OR: [
          { targetLabel: { contains: term, mode: "insensitive" } },
          { actorNameSnapshot: { contains: term, mode: "insensitive" } },
          { actorEmailSnapshot: { contains: term, mode: "insensitive" } },
          { action: { contains: term, mode: "insensitive" } },
          { resource: { contains: term, mode: "insensitive" } },
          { requestId: { contains: term, mode: "insensitive" } },
        ],
      });
    }

    if (andClauses.length > 0) {
      where.AND = andClauses;
    }

    return where;
  }

  private async queryAndEnrichOrgLogs(
    organizationId: string,
    where: Record<string, unknown>,
    options: { skip?: number; take: number },
  ) {
    const pagedLogs = await this.prisma.organizationAuditLog.findMany({
      where: { ...where, organizationId },
      orderBy: { createdAt: "desc" },
      skip: options.skip,
      take: options.take,
    });

    const actorIds = Array.from(
      new Set(pagedLogs.map((l) => l.actorId).filter(Boolean)),
    ) as string[];

    const nameOrder = await resolveOrgNameDisplayOrder(
      this.prisma,
      organizationId,
    );

    const actors =
      actorIds.length > 0
        ? await this.prisma.user.findMany({
            where: { id: { in: actorIds } },
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true,
              avatarUrl: true,
            },
          })
        : [];

    const actorMap = new Map(
      actors.map((u) => [
        u.id,
        {
          ...u,
          name: formatUserDisplayName(u, nameOrder),
        },
      ]),
    );

    return pagedLogs.map((log) => {
      const liveActor = log.actorId ? actorMap.get(log.actorId) || null : null;
      const snapshotFallback =
        !liveActor && (log.actorNameSnapshot || log.actorEmailSnapshot)
          ? {
              id: log.actorId ?? "deleted-user",
              firstName: null,
              lastName: null,
              name: log.actorNameSnapshot || log.actorEmailSnapshot || "",
              email: log.actorEmailSnapshot || "",
              avatarUrl: null,
            }
          : null;

      return {
        id: log.id,
        organizationId: log.organizationId,
        actorId: log.actorId,
        action: log.action,
        resource: log.resource,
        targetId: log.targetId ?? null,
        targetLabel: log.targetLabel ?? null,
        actorNameSnapshot: log.actorNameSnapshot ?? null,
        actorEmailSnapshot: log.actorEmailSnapshot ?? null,
        changes: this.parseChanges(log.changes),
        metadata: this.safeParse(log.metadata),
        ipAddress: log.ipAddress ?? null,
        userAgent: log.userAgent ?? null,
        requestId: log.requestId ?? null,
        createdAt: log.createdAt,
        actor: liveActor ?? snapshotFallback,
      };
    });
  }

  async logOrg(
    organizationId: string,
    actorId: string | null,
    action: string,
    resource: string,
    metadata?: Record<string, unknown> | null,
    tx?: PrismaService,
    envelope?: AuditLogEnvelopeInput,
  ) {
    const id = crypto.randomUUID();
    const meta = metadata ? (metadata as Prisma.InputJsonValue) : Prisma.DbNull;
    const changesVal =
      envelope?.changes && envelope.changes.length > 0
        ? (envelope.changes as unknown as Prisma.InputJsonValue)
        : Prisma.DbNull;
    const client = tx ?? this.prisma;
    const correlation = correlationStorage.getStore();

    let actorNameSnapshot = envelope?.actorNameSnapshot ?? null;
    let actorEmailSnapshot = envelope?.actorEmailSnapshot ?? null;

    if (
      actorId &&
      envelope?.actorNameSnapshot === undefined &&
      envelope?.actorEmailSnapshot === undefined
    ) {
      try {
        const actor = await client.user.findUnique({
          where: { id: actorId },
          select: { firstName: true, lastName: true, email: true },
        });
        if (actor) {
          actorNameSnapshot =
            formatUserDisplayName(actor, "LAST_FIRST") || actor.email || null;
          actorEmailSnapshot = actor.email ?? null;
        }
      } catch {
        // Best-effort snapshot only; preserve primary write path on lookup error
      }
    }

    const created = await client.organizationAuditLog.create({
      data: {
        id,
        organizationId,
        actorId: actorId || null,
        action,
        resource,
        targetId: envelope?.targetId ?? null,
        targetLabel: envelope?.targetLabel ?? null,
        actorNameSnapshot,
        actorEmailSnapshot,
        changes: changesVal,
        metadata: meta,
        ipAddress: correlation?.ipAddress ?? null,
        userAgent: correlation?.userAgent ?? null,
        requestId: correlation?.requestId ?? null,
        createdAt: toInstant(),
      },
    });

    if (!envelope?.skipSse) {
      const emitAuditEvent = () => {
        try {
          this.eventsService?.emit({
            type: "AUDIT_LOGS_CHANGED",
            organizationId,
          });
        } catch {
          // Best-effort SSE broadcast
        }
      };
      const registerFn = (
        this.prisma as unknown as {
          registerAfterCommit?: (cb: () => void, tx?: PrismaService) => boolean;
        }
      ).registerAfterCommit;
      const deferred =
        typeof registerFn === "function" &&
        registerFn.call(this.prisma, emitAuditEvent, tx);
      if (!deferred) {
        emitAuditEvent();
      }
    }

    return created;
  }

  /**
   * High-level audit helper that resolves resource metadata from AUDIT_ACTION_REGISTRY
   * and computes normalized Before -> After diffs (with secret redaction) automatically.
   */
  async logOrgChange(input: LogOrgChangeInput) {
    const resource =
      input.resource ??
      getAuditActionMeta(input.action)?.resource ??
      AUDIT_RESOURCES.ORGANIZATION;

    const changes =
      input.changes !== undefined
        ? input.changes
        : input.before !== undefined || input.after !== undefined
          ? computeAuditDiff(input.before, input.after, {
              fields: input.fields,
              redactFields: input.redactFields,
            })
          : null;

    if (input.skipIfEmptyChanges && (!changes || changes.length === 0)) {
      return null;
    }

    return this.logOrg(
      input.organizationId,
      input.actorId ?? null,
      input.action,
      resource,
      input.metadata ?? null,
      input.tx,
      {
        targetId: input.targetId ?? null,
        targetLabel: input.targetLabel ?? null,
        changes,
        skipSse: input.skipSse,
      },
    );
  }

  async getAuditActors(organizationId: string) {
    if (typeof this.prisma.organizationAuditLog?.findMany !== "function") {
      return [];
    }
    const rows = await this.prisma.organizationAuditLog.findMany({
      where: { organizationId, actorId: { not: null } },
      distinct: ["actorId"],
      select: {
        actorId: true,
        actorNameSnapshot: true,
        actorEmailSnapshot: true,
      },
      orderBy: { createdAt: "desc" },
      take: 200,
    });

    const actorIds = rows
      .map((r) => r.actorId)
      .filter((id): id is string => Boolean(id));
    if (actorIds.length === 0) return [];

    const nameOrder = await resolveOrgNameDisplayOrder(
      this.prisma,
      organizationId,
    );
    const liveUsers =
      typeof this.prisma.user?.findMany === "function"
        ? await this.prisma.user.findMany({
            where: { id: { in: actorIds } },
            select: { id: true, firstName: true, lastName: true, email: true },
          })
        : [];
    const liveMap = new Map(
      liveUsers.map((u) => [
        u.id,
        {
          id: u.id,
          name: formatUserDisplayName(u, nameOrder) || u.email || u.id,
          email: u.email ?? "",
        },
      ]),
    );

    return rows
      .filter((r): r is typeof r & { actorId: string } => Boolean(r.actorId))
      .map((r) => {
        const live = liveMap.get(r.actorId);
        if (live) return live;
        return {
          id: r.actorId,
          name: r.actorNameSnapshot || r.actorEmailSnapshot || r.actorId,
          email: r.actorEmailSnapshot || "",
        };
      });
  }

  async logPlatform(
    organizationId: string,
    actorId: string,
    action: string,
    resource: string,
    metadata?: Record<string, unknown> | null,
    tx?: PrismaService,
  ) {
    const id = crypto.randomUUID();
    const meta = metadata ? (metadata as Prisma.InputJsonValue) : Prisma.DbNull;
    const client = tx ?? this.prisma;
    return client.platformAuditLog.create({
      data: {
        id,
        organizationId,
        actorId,
        action,
        resource,
        metadata: meta,
        createdAt: toInstant(),
      },
    });
  }

  async findAllOrg(organizationId: string, filter: OrgAuditLogFilter = {}) {
    const limit = Math.min(Math.max(filter.limit ?? 50, 1), 100);
    const offset = Math.max(filter.offset ?? 0, 0);
    const where = this.buildOrgWhere(organizationId, filter);

    const [total, data] = await Promise.all([
      this.prisma.organizationAuditLog.count({
        where: { ...where, organizationId },
      }),
      this.queryAndEnrichOrgLogs(organizationId, where, {
        skip: offset,
        take: limit,
      }),
    ]);

    return {
      data,
      total,
      limit,
      offset,
    };
  }

  async exportOrgLogs(
    organizationId: string,
    filter: OrgAuditLogFilter = {},
    format: "csv" | "json" = "csv",
  ) {
    const where = this.buildOrgWhere(organizationId, filter);
    const rows = await this.queryAndEnrichOrgLogs(organizationId, where, {
      take: EXPORT_MAX_ROWS,
    });
    const timestamp = toInstant().toISOString().slice(0, 10);

    if (format === "json") {
      return {
        filename: `audit-log-${timestamp}.json`,
        mimeType: "application/json; charset=utf-8",
        content: JSON.stringify(rows, null, 2),
      };
    }

    const headers = [
      "id",
      "createdAt",
      "actorName",
      "actorEmail",
      "action",
      "resource",
      "targetId",
      "targetLabel",
      "changes",
      "metadata",
      "ipAddress",
      "userAgent",
      "requestId",
    ];
    const lines = [
      headers.join(","),
      ...rows.map((row) =>
        [
          row.id,
          row.createdAt instanceof Date
            ? row.createdAt.toISOString()
            : row.createdAt,
          row.actor?.name ?? row.actorNameSnapshot ?? "",
          row.actor?.email ?? row.actorEmailSnapshot ?? "",
          row.action,
          row.resource,
          row.targetId ?? "",
          row.targetLabel ?? "",
          row.changes ?? "",
          row.metadata ?? "",
          row.ipAddress ?? "",
          row.userAgent ?? "",
          row.requestId ?? "",
        ]
          .map((cell) => escapeCsvCell(cell, { quoteFormulaPrefixed: true }))
          .join(","),
      ),
    ];

    return {
      filename: `audit-log-${timestamp}.csv`,
      mimeType: "text/csv; charset=utf-8",
      content: `\uFEFF${lines.join("\r\n")}`,
    };
  }

  async findAllPlatform(filter: PlatformAuditLogFilter = {}) {
    const limit = Math.min(Math.max(filter.limit ?? 50, 1), 100);
    const offset = Math.max(filter.offset ?? 0, 0);

    const where: Record<string, unknown> = {};
    if (filter.organizationId) where.organizationId = filter.organizationId;
    if (filter.action) where.action = filter.action;
    if (filter.resource) where.resource = filter.resource;

    const [total, pagedLogs] = await Promise.all([
      this.prisma.platformAuditLog.count({ where }),
      this.prisma.platformAuditLog.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: offset,
        take: limit,
      }),
    ]);

    const data = pagedLogs.map((log) => ({
      id: log.id,
      organizationId: log.organizationId,
      actorId: log.actorId,
      action: log.action,
      resource: log.resource,
      metadata: this.safeParse(log.metadata),
      createdAt: log.createdAt,
    }));

    return {
      data,
      total,
      limit,
      offset,
    };
  }

  async getOrgLogStats(organizationId: string) {
    const now = toInstant();
    const since24h = new Date(now.getTime() - DAY_MS);
    const since7d = new Date(now.getTime() - 7 * DAY_MS);

    const [total24h, sensitive7d, org] = await Promise.all([
      this.prisma.organizationAuditLog.count({
        where: {
          organizationId,
          createdAt: { gte: since24h },
        },
      }),
      this.prisma.organizationAuditLog.count({
        where: {
          organizationId,
          action: { in: Array.from(SENSITIVE_AUDIT_ACTIONS) },
          createdAt: { gte: since7d },
        },
      }),
      this.prisma.organization.findUnique({
        where: { id: organizationId },
        select: { auditLogRetentionDays: true },
      }),
    ]);

    return {
      total24h,
      sensitive7d,
      retentionDays: org?.auditLogRetentionDays ?? null,
    };
  }

  async updateRetentionPolicy(
    organizationId: string,
    actorId: string | null,
    retentionDays: number | null,
  ) {
    const org = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: {
        id: true,
        name: true,
        auditLogRetentionDays: true,
      },
    });

    const previousRetentionDays = org?.auditLogRetentionDays ?? null;

    await this.prisma.organization.update({
      where: { id: organizationId },
      data: { auditLogRetentionDays: retentionDays },
    });

    if (previousRetentionDays !== retentionDays) {
      await this.logOrg(
        organizationId,
        actorId,
        AUDIT_ACTIONS.ORG_AUDIT_RETENTION_UPDATED,
        AUDIT_RESOURCES.ORGANIZATION,
        {
          previousRetentionDays,
          retentionDays,
        },
        undefined,
        {
          targetId: organizationId,
          targetLabel: org?.name ?? organizationId,
          changes: [
            {
              field: "auditLogRetentionDays",
              before: previousRetentionDays,
              after: retentionDays,
            },
          ],
        },
      );
    }

    return { retentionDays };
  }

  async purgeExpiredOrgLogs(): Promise<{
    scannedOrgs: number;
    deletedCount: number;
  }> {
    if (
      typeof this.prisma.organization?.findMany !== "function" ||
      typeof this.prisma.organizationAuditLog?.deleteMany !== "function"
    ) {
      return { scannedOrgs: 0, deletedCount: 0 };
    }

    const runWithBypass =
      typeof this.prisma.withSystemRlsBypass === "function"
        ? <T>(fn: (db: PrismaService) => Promise<T>) =>
            this.prisma.withSystemRlsBypass(fn)
        : <T>(fn: (db: PrismaService) => Promise<T>) => fn(this.prisma);

    return runWithBypass(async (db) => {
      const orgs = await db.organization.findMany({
        where: { auditLogRetentionDays: { not: null } },
        select: { id: true, auditLogRetentionDays: true },
      });

      const nowMs = toInstant().getTime();
      let deletedCount = 0;

      for (const org of orgs) {
        const days = org.auditLogRetentionDays;
        if (!days || days <= 0) continue;
        const cutoff = new Date(nowMs - days * DAY_MS);
        const res = await db.organizationAuditLog.deleteMany({
          where: {
            organizationId: org.id,
            createdAt: { lt: cutoff },
          },
        });
        deletedCount += res?.count ?? 0;
      }

      return { scannedOrgs: orgs.length, deletedCount };
    });
  }

  async purgeExpiredOperationalData(): Promise<{
    expiredSessions: number;
    oldSecurityLogs: number;
    oldNotifications: number;
    processedOutboxEvents: number;
  }> {
    const runWithBypass =
      typeof this.prisma.withSystemRlsBypass === "function"
        ? <T>(fn: (db: PrismaService) => Promise<T>) =>
            this.prisma.withSystemRlsBypass(fn)
        : <T>(fn: (db: PrismaService) => Promise<T>) => fn(this.prisma);

    const nowMs = toInstant().getTime();
    const sessionGraceCutoff = new Date(nowMs - 30 * DAY_MS);
    const securityLogCutoff = new Date(nowMs - 180 * DAY_MS);
    const notificationReadCutoff = new Date(nowMs - 90 * DAY_MS);
    const notificationUnreadCutoff = new Date(nowMs - 180 * DAY_MS);
    const outboxCutoff = new Date(nowMs - 30 * DAY_MS);
    const nowDate = new Date(nowMs);
    const actionTokenConsumedCutoff = new Date(nowMs - 7 * DAY_MS);

    return runWithBypass(async (db) => {
      const [sessionsRes, secLogsRes, notifsRes, outboxRes, actionTokensRes] =
        await Promise.all([
          typeof db.userSession?.deleteMany === "function"
            ? db.userSession.deleteMany({
                where: {
                  OR: [
                    { expiresAt: { lt: sessionGraceCutoff } },
                    { revokedAt: { lt: sessionGraceCutoff } },
                  ],
                },
              })
            : Promise.resolve({ count: 0 }),
          typeof db.userSecurityLog?.deleteMany === "function"
            ? db.userSecurityLog.deleteMany({
                where: { createdAt: { lt: securityLogCutoff } },
              })
            : Promise.resolve({ count: 0 }),
          typeof db.notification?.deleteMany === "function"
            ? db.notification.deleteMany({
                where: {
                  OR: [
                    { readAt: { lt: notificationReadCutoff } },
                    { createdAt: { lt: notificationUnreadCutoff } },
                  ],
                },
              })
            : Promise.resolve({ count: 0 }),
          typeof db.outboxEvent?.deleteMany === "function"
            ? db.outboxEvent.deleteMany({
                where: {
                  status: "PROCESSED",
                  processedAt: { lt: outboxCutoff },
                },
              })
            : Promise.resolve({ count: 0 }),
          typeof db.userActionToken?.deleteMany === "function"
            ? db.userActionToken.deleteMany({
                where: {
                  OR: [
                    { expiresAt: { lt: nowDate } },
                    { consumedAt: { lt: actionTokenConsumedCutoff } },
                  ],
                },
              })
            : Promise.resolve({ count: 0 }),
        ]);

      return {
        expiredSessions: sessionsRes?.count ?? 0,
        oldSecurityLogs: secLogsRes?.count ?? 0,
        oldNotifications: notifsRes?.count ?? 0,
        processedOutboxEvents: outboxRes?.count ?? 0,
        expiredActionTokens: actionTokensRes?.count ?? 0,
      };
    });
  }
}
