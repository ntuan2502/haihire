import { Inject, Injectable, Logger, Optional } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import {
  APP_ERROR_CODES,
  APPLICATION_STAGES,
  AUDIT_ACTIONS,
  AUDIT_RESOURCES,
  DEFAULT_ORG_LOCALIZATION,
  combineDateTimeInTimezone,
  extractDateTimeInTimezone,
  foldVietnameseAccents,
  formatCandidateDisplayName,
  normalizeNameInput,
  parseCandidatePhone,
  type ApplicationDailyTrendPoint,
  type ApplicationPeriodComparison,
  type ApplicationStage,
  type ApplicationStats,
  type TimeRangeFilter,
  type UpdateApplicationCandidateSchema,
} from "@haihire/shared";
import {
  AppBadRequestException,
  AppConflictException,
  AppForbiddenException,
  AppNotFoundException,
} from "../../common/app-exception";
import { resolveOrgNameDisplayOrder } from "../../common/candidate-name.util";
import { toInstant } from "../../common/date.util";
import { assertValidTenantResumeKey } from "../../common/document-ref";
import {
  buildPaginatedResult,
  calculateTotalPages,
  normalizePagination,
} from "../../common/pagination.util";
import { findMatchingCandidateIds } from "../../common/person-search.util";
import { isPrismaUniqueConstraintError } from "../../common/prisma-error.util";
import {
  PrismaService,
  runInTransaction,
  runWithSystemRlsBypass,
} from "../../prisma/prisma.service";
import { ActivitiesService } from "../../activities/activities.service";
import { formatInterviewRecord } from "../../interviews/constants";
import { EventsService } from "../../events/events.service";
import { OrganizationsAuditLogService } from "../../organizations/services/organizations-audit-log.service";
import {
  AI_SCORING_STALE_ERROR_MESSAGE,
  computeScoringInputHash,
  isAiEvaluationStale,
  mapAiEvaluationRecord,
} from "../../ai/ai-scoring.service";

function createEmptyStageCounts(): Record<ApplicationStage, number> {
  return APPLICATION_STAGES.reduce(
    (acc, stage) => {
      acc[stage] = 0;
      return acc;
    },
    {} as Record<ApplicationStage, number>,
  );
}

/**
 * Redacts personal identifying information and resume metadata when the caller
 * lacks `candidate:view` permission.
 */
function maskCandidateRecord<T extends Record<string, unknown>>(
  candidate: T,
): T & { name: string } {
  return {
    ...candidate,
    name: "[Masked]",
    firstName: "[Masked]",
    lastName: "[Masked]",
    displayName: "[Masked]",
    gender: null,
    dateOfBirth: null,
    email: "",
    phone: null,
    resumeUrl: null,
    resumeFileName: null,
    resumeFileSize: null,
    resumeMimeType: null,
    resumeFileId: null,
  };
}

function maskApplicationFields<
  TCandidate extends Record<string, unknown>,
  TApp extends Record<string, unknown>,
  TEmpty extends null | undefined,
>(
  app: TApp,
  candidate: TCandidate | null | undefined,
  emptyCandidateFallback: TEmpty,
) {
  return {
    ...app,
    candidate: candidate
      ? maskCandidateRecord(candidate)
      : emptyCandidateFallback,
    candidateName: "[Masked]",
    candidateEmail: "",
    candidatePhone: null as string | null,
    resumeUrl: "",
    resumeFileName: "",
    resumeFileSize: null as number | null,
    resumeMimeType: null as string | null,
    resumeFileId: null as string | null,
    coverLetter: null as string | null,
    screeningAnswers: null,
    interviews: [] as Array<Record<string, unknown>>,
  };
}

export interface ApplicationListOptions {
  page?: number;
  limit?: number;
  search?: string;
  jobId?: string;
  stage?: string;
  score?: "80" | "60" | "BELOW_60";
  sortBy?: "candidate" | "email" | "job" | "status" | "score" | "applied";
  sortOrder?: "asc" | "desc";
}

export interface ApplicationViewScopeOptions {
  assignedInterviewerId?: string | null;
  interviewerFilterId?: string | null;
}

@Injectable()
export class ApplicationsQueryService {
  private readonly logger = new Logger(ApplicationsQueryService.name);
  constructor(
    @Inject(PrismaService)
    private readonly prisma: PrismaService,
    @Optional()
    @Inject(ActivitiesService)
    private readonly activitiesService?: ActivitiesService,
    @Optional()
    @Inject(EventsService)
    private readonly eventsService?: EventsService,
    @Optional()
    @Inject(OrganizationsAuditLogService)
    private readonly auditLog?: OrganizationsAuditLogService,
  ) {}

  async findByJob(
    jobId: string,
    organizationId?: string,
    options?: { limit?: number; offset?: number },
    fullCandidateAccess = true,
    scope?: ApplicationViewScopeOptions,
  ) {
    const job = await this.prisma.job.findFirst({
      where: { id: jobId, deletedAt: null },
      select: {
        id: true,
        title: true,
        organizationId: true,
      },
    });

    if (!job) {
      throw new AppNotFoundException(
        APP_ERROR_CODES.JOB_NOT_FOUND,
        `Job with ID ${jobId} not found`,
      );
    }

    if (
      organizationId &&
      job.organizationId &&
      job.organizationId !== organizationId
    ) {
      throw new AppForbiddenException(
        APP_ERROR_CODES.JOB_INVALID_ORGANIZATION,
        "Access denied: job belongs to another organization.",
        { jobId, organizationId },
      );
    }

    // Pipeline Kanban loads all job applications unless caller explicitly limits pagination
    const take =
      options?.limit && options.limit > 0
        ? Math.min(options.limit, 1000)
        : undefined;
    const skip =
      options?.offset && options.offset > 0 ? options.offset : undefined;

    let applications = await this.prisma.application.findMany({
      where: {
        jobId,
        deletedAt: null,
        ...(job.organizationId ? { organizationId: job.organizationId } : {}),
        ...(scope?.assignedInterviewerId
          ? {
              interviews: {
                some: {
                  interviewerId: scope.assignedInterviewerId,
                  deletedAt: null,
                },
              },
            }
          : {}),
        candidate: {
          deletedAt: null,
        },
      },
      include: {
        candidate: true,
        interviews: {
          where: {
            deletedAt: null,
            ...(scope?.interviewerFilterId
              ? { interviewerId: scope.interviewerFilterId }
              : {}),
          },
        },
        applicationNotes: true,
      },
      orderBy: [{ orderIndex: "asc" }, { id: "asc" }],
      skip,
      take,
    });

    applications = applications.filter((app) => !app.candidate?.deletedAt);

    if (applications.length === 0) {
      return [];
    }

    const missingCandidates = applications.some((app) => !app.candidate);
    let candidateMap: Map<
      string,
      {
        name?: string | null;
        firstName?: string | null;
        lastName?: string | null;
        displayName?: string | null;
        email?: string | null;
        phone?: string | null;
        resumeUrl?: string | null;
        resumeFileName?: string | null;
        resumeFileSize?: number | null;
        resumeMimeType?: string | null;
        deletedAt?: Date | string | null;
      }
    > | null = null;

    if (missingCandidates && applications.length > 0) {
      const candidateIds = Array.from(
        new Set(applications.map((a) => a.candidateId).filter(Boolean)),
      );
      if (candidateIds.length > 0) {
        const cands = await this.prisma.candidate.findMany({
          where: { id: { in: candidateIds } },
        });
        candidateMap = new Map(cands.map((c) => [c.id, c]));
      }
    }

    if (missingCandidates && candidateMap) {
      applications = applications.filter((app) => {
        const c = candidateMap!.get(app.candidateId);
        return !c?.deletedAt;
      });
    }

    if (!fullCandidateAccess) {
      return applications.map((app) => {
        const candidate =
          app.candidate ||
          (candidateMap?.get(
            app.candidateId,
          ) as unknown as typeof app.candidate);
        return maskApplicationFields(app, candidate, undefined);
      });
    }

    const [nameOrder, evalRows] = await Promise.all([
      resolveOrgNameDisplayOrder(this.prisma, job.organizationId),
      applications.length > 0 &&
      job.organizationId &&
      typeof this.prisma.applicationAiEvaluation?.findMany === "function"
        ? this.prisma.applicationAiEvaluation.findMany({
            where: {
              organizationId: job.organizationId,
              applicationId: { in: applications.map((a) => a.id) },
            },
            select: { applicationId: true, status: true },
          })
        : Promise.resolve([]),
    ]);
    const evalStatusMap = new Map(
      evalRows.map((row) => [row.applicationId, row.status]),
    );

    return applications.map((app) => {
      const candidate =
        app.candidate ||
        (candidateMap?.get(app.candidateId) as unknown as typeof app.candidate);
      const fallbackCand = candidateMap?.get(app.candidateId);
      const resolvedCandidateName = candidate
        ? formatCandidateDisplayName(candidate, nameOrder) ||
          fallbackCand?.name ||
          "Unknown"
        : fallbackCand?.name || "Unknown";
      const interviews = (app.interviews || [])
        .filter(
          (intv) =>
            !(intv as { deletedAt?: Date | null }).deletedAt &&
            (!scope?.interviewerFilterId ||
              (intv as { interviewerId?: string | null }).interviewerId ===
                scope.interviewerFilterId),
        )
        .map((intv) => formatInterviewRecord(intv));
      return {
        ...app,
        candidate: candidate
          ? {
              ...candidate,
              name: resolvedCandidateName,
            }
          : undefined,
        candidateName: resolvedCandidateName,
        candidateEmail: candidate?.email || fallbackCand?.email || "",
        candidatePhone: candidate?.phone || fallbackCand?.phone || null,
        resumeUrl:
          app.resumeUrl ||
          candidate?.resumeUrl ||
          fallbackCand?.resumeUrl ||
          "",
        resumeFileName:
          app.resumeFileName ||
          candidate?.resumeFileName ||
          fallbackCand?.resumeFileName ||
          "Resume.pdf",
        resumeFileSize:
          app.resumeFileSize ??
          candidate?.resumeFileSize ??
          fallbackCand?.resumeFileSize ??
          null,
        resumeMimeType:
          app.resumeMimeType ??
          candidate?.resumeMimeType ??
          fallbackCand?.resumeMimeType ??
          "application/pdf",
        aiScoreStatus: evalStatusMap.get(app.id) ?? null,
        interviews,
      };
    });
  }

  async listPaginated(
    organizationId?: string,
    options?: ApplicationListOptions,
    tenantOrgId?: string | null,
    fullCandidateAccess = true,
    scope?: ApplicationViewScopeOptions,
  ) {
    if (organizationId && tenantOrgId && organizationId !== tenantOrgId) {
      throw new AppForbiddenException(
        APP_ERROR_CODES.APPLICATION_INVALID_ORGANIZATION,
        "Access denied: cannot access applications from another organization.",
        { organizationId },
      );
    }
    const targetOrgId = tenantOrgId || organizationId || undefined;
    const { page, limit, skip } = normalizePagination(
      options?.page,
      options?.limit,
      { defaultLimit: 20, maxLimit: 100 },
    );

    if (!targetOrgId) {
      return buildPaginatedResult([], 0, page, limit);
    }

    const appWhere: Prisma.ApplicationWhereInput = {
      organizationId: targetOrgId,
      deletedAt: null,
      job: { deletedAt: null },
      candidate: { deletedAt: null },
      ...(scope?.assignedInterviewerId
        ? {
            interviews: {
              some: {
                interviewerId: scope.assignedInterviewerId,
                deletedAt: null,
              },
            },
          }
        : {}),
    };

    if (options?.jobId) {
      appWhere.jobId = options.jobId;
    }

    if (options?.stage) {
      const stages = options.stage
        .split(",")
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean);
      if (stages.length > 0) {
        appWhere.stage = { in: stages as ApplicationStage[] };
      }
    }

    if (options?.score === "80") {
      appWhere.matchScore = { gte: 80 };
    } else if (options?.score === "60") {
      appWhere.matchScore = { gte: 60, lt: 80 };
    } else if (options?.score === "BELOW_60") {
      appWhere.matchScore = { not: null, lt: 60 };
    }

    if (options?.search && options.search.trim() !== "") {
      const q = foldVietnameseAccents(options.search);
      // Do not oracle-match candidate PII when the caller lacks candidate:view
      const [matchedCandidateIds, orgJobs] = await Promise.all([
        fullCandidateAccess
          ? findMatchingCandidateIds(this.prisma, {
              organizationId: targetOrgId,
              rawSearch: options.search,
            })
          : Promise.resolve([]),
        this.prisma.job.findMany({
          where: { organizationId: targetOrgId, deletedAt: null },
          select: { id: true, title: true },
        }),
      ]);

      const matchingJobIds = orgJobs
        .filter((j) => foldVietnameseAccents(j.title).includes(q))
        .map((j) => j.id);

      if (matchedCandidateIds.length === 0 && matchingJobIds.length === 0) {
        return buildPaginatedResult([], 0, page, limit);
      }

      appWhere.OR = [
        ...(matchedCandidateIds.length > 0
          ? [{ candidateId: { in: matchedCandidateIds } }]
          : []),
        ...(matchingJobIds.length > 0
          ? [{ jobId: { in: matchingJobIds } }]
          : []),
      ];
    }

    const nameOrder = fullCandidateAccess
      ? await resolveOrgNameDisplayOrder(this.prisma, targetOrgId)
      : "LAST_FIRST";

    const sortOrder: Prisma.SortOrder =
      options?.sortOrder === "asc" ? "asc" : "desc";

    let orderBy:
      | Prisma.ApplicationOrderByWithRelationInput
      | Prisma.ApplicationOrderByWithRelationInput[];

    switch (options?.sortBy) {
      case "score":
        orderBy = [
          { matchScore: { sort: sortOrder, nulls: "last" } },
          { createdAt: "desc" },
          { id: "asc" },
        ];
        break;
      case "status":
        orderBy = [{ stage: sortOrder }, { createdAt: "desc" }, { id: "asc" }];
        break;
      case "job":
        orderBy = [
          { job: { title: sortOrder } },
          { createdAt: "desc" },
          { id: "asc" },
        ];
        break;
      case "candidate":
        orderBy = fullCandidateAccess
          ? nameOrder === "LAST_FIRST"
            ? [
                { candidate: { lastName: { sort: sortOrder, nulls: "last" } } },
                {
                  candidate: { firstName: { sort: sortOrder, nulls: "last" } },
                },
                {
                  candidate: {
                    displayName: { sort: sortOrder, nulls: "last" },
                  },
                },
                { createdAt: "desc" },
              ]
            : [
                {
                  candidate: { firstName: { sort: sortOrder, nulls: "last" } },
                },
                { candidate: { lastName: { sort: sortOrder, nulls: "last" } } },
                {
                  candidate: {
                    displayName: { sort: sortOrder, nulls: "last" },
                  },
                },
                { createdAt: "desc" },
              ]
          : { createdAt: "desc" };
        break;
      case "email":
        orderBy = fullCandidateAccess
          ? [{ candidate: { email: sortOrder } }, { createdAt: "desc" }]
          : { createdAt: "desc" };
        break;
      case "applied":
        orderBy = [{ createdAt: sortOrder }, { id: "asc" }];
        break;
      default:
        orderBy = { createdAt: "desc" };
        break;
    }

    const [total, pagedApps] = await Promise.all([
      this.prisma.application.count({
        where: { ...appWhere, organizationId: targetOrgId },
      }),
      this.prisma.application.findMany({
        where: { ...appWhere, organizationId: targetOrgId },
        orderBy,
        skip,
        take: limit,
      }),
    ]);
    const totalPages = calculateTotalPages(total, limit, 1);

    if (total === 0) {
      return buildPaginatedResult([], 0, page, limit);
    }

    const neededCandidateIds = [
      ...new Set(pagedApps.map((a) => a.candidateId)),
    ];
    const neededJobIds = [...new Set(pagedApps.map((a) => a.jobId))];
    const appIds = pagedApps.map((a) => a.id);

    const [candidates, pagedJobs, allInterviews, evalStatusRows] =
      await Promise.all([
        neededCandidateIds.length > 0
          ? this.prisma.candidate.findMany({
              where: {
                id: { in: neededCandidateIds },
                organizationId: targetOrgId,
                deletedAt: null,
              },
            })
          : Promise.resolve([]),
        neededJobIds.length > 0
          ? this.prisma.job.findMany({
              where: {
                id: { in: neededJobIds },
                organizationId: targetOrgId,
                deletedAt: null,
              },
              select: {
                id: true,
                title: true,
                type: true,
                department: true,
                location: true,
              },
            })
          : Promise.resolve([]),
        fullCandidateAccess && appIds.length > 0
          ? this.prisma.interview.findMany({
              where: {
                applicationId: { in: appIds },
                organizationId: targetOrgId,
                deletedAt: null,
                ...(scope?.interviewerFilterId
                  ? { interviewerId: scope.interviewerFilterId }
                  : {}),
              },
            })
          : Promise.resolve([]),
        fullCandidateAccess &&
        appIds.length > 0 &&
        typeof this.prisma.applicationAiEvaluation?.findMany === "function"
          ? this.prisma.applicationAiEvaluation.findMany({
              where: {
                organizationId: targetOrgId,
                applicationId: { in: appIds },
              },
              select: { applicationId: true, status: true, updatedAt: true },
            })
          : Promise.resolve([]),
      ]);

    const candidateMap = new Map(candidates.map((c) => [c.id, c]));
    const jobMap = new Map(pagedJobs.map((j) => [j.id, j]));
    const evalStatusMap = new Map(
      evalStatusRows.map((row) => [
        row.applicationId,
        isAiEvaluationStale(row) ? "FAILED" : row.status,
      ]),
    );
    const interviewsByApp = new Map<string, Array<Record<string, unknown>>>();
    for (const intv of allInterviews) {
      const list = interviewsByApp.get(intv.applicationId) || [];
      list.push(formatInterviewRecord(intv));
      interviewsByApp.set(intv.applicationId, list);
    }

    if (!fullCandidateAccess) {
      const data = pagedApps.map((app) => {
        const candidate = candidateMap.get(app.candidateId);
        const job = jobMap.get(app.jobId);
        return {
          ...maskApplicationFields(app, candidate, undefined),
          job,
        };
      });
      return {
        data,
        total,
        page,
        limit,
        totalPages,
      };
    }

    const data = pagedApps.map((app) => {
      const candidate = candidateMap.get(app.candidateId);
      const job = jobMap.get(app.jobId);
      const resolvedCandidateName = candidate
        ? formatCandidateDisplayName(candidate, nameOrder) || "Unknown"
        : "Unknown";
      return {
        ...app,
        job,
        candidate: candidate
          ? {
              ...candidate,
              name: resolvedCandidateName,
            }
          : undefined,
        candidateName: resolvedCandidateName,
        candidateEmail: candidate?.email || "",
        candidatePhone: candidate?.phone || null,
        resumeUrl: app.resumeUrl || candidate?.resumeUrl || "",
        resumeFileName:
          app.resumeFileName || candidate?.resumeFileName || "Resume.pdf",
        resumeFileSize: app.resumeFileSize ?? candidate?.resumeFileSize ?? null,
        resumeMimeType:
          app.resumeMimeType ?? candidate?.resumeMimeType ?? "application/pdf",
        aiScoreStatus: evalStatusMap.get(app.id) ?? null,
        interviews: interviewsByApp.get(app.id) || [],
      };
    });

    return {
      data,
      total,
      page,
      limit,
      totalPages,
    };
  }

  private shiftYmd(ymd: string, deltaDays: number): string {
    const [y, m, d] = ymd.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
    const yy = String(dt.getUTCFullYear()).padStart(4, "0");
    const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
    const dd = String(dt.getUTCDate()).padStart(2, "0");
    return `${yy}-${mm}-${dd}`;
  }

  private resolvePeriodBounds(
    now: number,
    timeRange: TimeRangeFilter,
    timezone: string,
  ): {
    days: number | null;
    todayYmd: string;
    currentStartMs: number | null;
    previousStartMs: number | null;
  } {
    const days =
      timeRange === "7d"
        ? 7
        : timeRange === "30d"
          ? 30
          : timeRange === "90d"
            ? 90
            : null;
    const todayYmd = extractDateTimeInTimezone(new Date(now), timezone).date;
    if (days === null) {
      return {
        days: null,
        todayYmd,
        currentStartMs: null,
        previousStartMs: null,
      };
    }
    const currentStartYmd = this.shiftYmd(todayYmd, -(days - 1));
    const previousStartYmd = this.shiftYmd(todayYmd, -(2 * days - 1));
    return {
      days,
      todayYmd,
      currentStartMs: Date.parse(
        combineDateTimeInTimezone(currentStartYmd, "00:00", timezone),
      ),
      previousStartMs: Date.parse(
        combineDateTimeInTimezone(previousStartYmd, "00:00", timezone),
      ),
    };
  }

  private computePeriodDeltaPercent(
    current: number,
    previous: number,
    isAllTime: boolean,
  ): number | null {
    if (isAllTime) return null;
    if (previous === 0) {
      return current > 0 ? 100 : null;
    }
    return Math.round(((current - previous) / previous) * 100);
  }

  private buildPeriodAnalytics(
    rows: Array<{
      stage: string;
      createdAt: Date | string;
      updatedAt: Date | string;
    }>,
    timeRange: TimeRangeFilter,
    timezone: string,
    bounds: {
      days: number | null;
      todayYmd: string;
      currentStartMs: number | null;
      previousStartMs: number | null;
    },
  ): {
    dailyTrend: ApplicationDailyTrendPoint[];
    periodComparison: ApplicationPeriodComparison;
  } {
    const currentRows: typeof rows = [];
    const previousRows: typeof rows = [];

    for (const row of rows) {
      const createdMs = new Date(row.createdAt).getTime();
      if (
        bounds.currentStartMs === null ||
        createdMs >= bounds.currentStartMs
      ) {
        currentRows.push(row);
      } else if (
        bounds.previousStartMs === null ||
        createdMs >= bounds.previousStartMs
      ) {
        previousRows.push(row);
      }
    }

    const dayMap = new Map<string, ApplicationDailyTrendPoint>();
    const seriesDays = bounds.days ?? 30;
    for (let i = seriesDays - 1; i >= 0; i--) {
      const date = this.shiftYmd(bounds.todayYmd, -i);
      dayMap.set(date, { date, applications: 0, interviews: 0, hired: 0 });
    }

    let currentHired = 0;
    let timeToHireSumMs = 0;
    let timeToHireCount = 0;
    const interviewedStages = new Set<string>(["INTERVIEW", "OFFER", "HIRED"]);

    for (const row of currentRows) {
      const createdDate = new Date(row.createdAt);
      const dayYmd = extractDateTimeInTimezone(createdDate, timezone).date;
      if (dayYmd && !dayMap.has(dayYmd) && timeRange === "all") {
        dayMap.set(dayYmd, {
          date: dayYmd,
          applications: 0,
          interviews: 0,
          hired: 0,
        });
      }
      const bucket = dayYmd ? dayMap.get(dayYmd) : undefined;
      if (bucket) {
        bucket.applications += 1;
        if (interviewedStages.has(row.stage)) {
          bucket.interviews += 1;
        }
        if (row.stage === "HIRED") {
          bucket.hired += 1;
        }
      }

      if (row.stage === "HIRED") {
        currentHired += 1;
        const durationMs =
          new Date(row.updatedAt).getTime() - createdDate.getTime();
        if (Number.isFinite(durationMs) && durationMs >= 0) {
          timeToHireSumMs += durationMs;
          timeToHireCount += 1;
        }
      }
    }

    const previousHired = previousRows.filter(
      (r) => r.stage === "HIRED",
    ).length;
    const avgTimeToHireDays =
      timeToHireCount > 0
        ? Math.round((timeToHireSumMs / timeToHireCount / 86_400_000) * 10) / 10
        : null;

    const dailyTrend = Array.from(dayMap.values()).sort((a, b) =>
      a.date.localeCompare(b.date),
    );

    return {
      dailyTrend,
      periodComparison: {
        timeRange,
        currentApplications: currentRows.length,
        previousApplications: previousRows.length,
        deltaPercent: this.computePeriodDeltaPercent(
          currentRows.length,
          previousRows.length,
          timeRange === "all",
        ),
        currentHired,
        previousHired,
        avgTimeToHireDays,
      },
    };
  }

  async getStats(
    organizationId?: string,
    tenantOrgId?: string | null,
    assignedInterviewerId?: string | null,
    timeRange?: TimeRangeFilter,
  ): Promise<ApplicationStats> {
    if (organizationId && tenantOrgId && organizationId !== tenantOrgId) {
      throw new AppForbiddenException(
        APP_ERROR_CODES.APPLICATION_INVALID_ORGANIZATION,
        "Access denied: cannot access applications from another organization.",
        { organizationId },
      );
    }

    const targetOrgId = tenantOrgId || organizationId || undefined;
    const byStage = createEmptyStageCounts();
    if (!targetOrgId) {
      return {
        totalApplications: 0,
        byStage,
        byJob: {},
        ...(timeRange
          ? {
              timeRange,
              dailyTrend: [],
              periodComparison: {
                timeRange,
                currentApplications: 0,
                previousApplications: 0,
                deltaPercent: null,
                currentHired: 0,
                previousHired: 0,
                avgTimeToHireDays: null,
              },
            }
          : {}),
      };
    }

    const interviewerScope = assignedInterviewerId
      ? {
          interviews: {
            some: {
              interviewerId: assignedInterviewerId,
              deletedAt: null,
            },
          },
        }
      : {};

    let bounds: ReturnType<
      ApplicationsQueryService["resolvePeriodBounds"]
    > | null = null;
    let orgTimezone = DEFAULT_ORG_LOCALIZATION.timezone;
    if (timeRange) {
      const org = this.prisma.organization?.findFirst
        ? await this.prisma.organization.findFirst({
            where: { id: targetOrgId, deletedAt: null },
            select: { timezone: true },
          })
        : null;
      orgTimezone = org?.timezone || DEFAULT_ORG_LOCALIZATION.timezone;
      bounds = this.resolvePeriodBounds(Date.now(), timeRange, orgTimezone);
    }

    const currentDateFilter =
      bounds?.currentStartMs !== null && bounds?.currentStartMs !== undefined
        ? { createdAt: { gte: new Date(bounds.currentStartMs) } }
        : {};

    const grouped = await this.prisma.application.groupBy({
      by: ["jobId", "stage"],
      where: {
        organizationId: targetOrgId,
        deletedAt: null,
        job: { deletedAt: null },
        candidate: { deletedAt: null },
        ...interviewerScope,
        ...currentDateFilter,
      },
      _count: { _all: true },
    });

    const byJob: ApplicationStats["byJob"] = {};
    let totalApplications = 0;

    for (const row of grouped) {
      const stageKey = row.stage as ApplicationStage;
      const count = row._count._all;
      if (!(stageKey in byStage)) continue;

      totalApplications += count;
      byStage[stageKey] += count;

      if (!byJob[row.jobId]) {
        byJob[row.jobId] = {
          total: 0,
          byStage: createEmptyStageCounts(),
        };
      }
      byJob[row.jobId].total += count;
      byJob[row.jobId].byStage[stageKey] += count;
    }

    if (!timeRange || !bounds) {
      return {
        totalApplications,
        byStage,
        byJob,
      };
    }

    const trendStartFilter =
      bounds.previousStartMs !== null
        ? { createdAt: { gte: new Date(bounds.previousStartMs) } }
        : {};

    const trendRows = await this.prisma.application.findMany({
      where: {
        organizationId: targetOrgId,
        deletedAt: null,
        job: { deletedAt: null },
        candidate: { deletedAt: null },
        ...interviewerScope,
        ...trendStartFilter,
      },
      select: {
        stage: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    const analytics = this.buildPeriodAnalytics(
      trendRows,
      timeRange,
      orgTimezone,
      bounds,
    );

    return {
      totalApplications,
      byStage,
      byJob,
      timeRange,
      dailyTrend: analytics.dailyTrend,
      periodComparison: analytics.periodComparison,
    };
  }

  async findOne(
    id: string,
    tenantOrgId?: string | null,
    fullCandidateAccess = true,
    scope?: ApplicationViewScopeOptions,
  ) {
    const where: { id: string; organizationId?: string; deletedAt: null } = {
      id,
      deletedAt: null,
    };
    if (tenantOrgId) {
      where.organizationId = tenantOrgId;
    }

    const app = await this.prisma.application.findFirst({
      where,
    });

    if (!app) {
      if (tenantOrgId) {
        const otherOrg = await runWithSystemRlsBypass(this.prisma, (tx) =>
          tx.application.findFirst({
            where: { id, deletedAt: null },
            select: { id: true, organizationId: true },
          }),
        );
        if (
          otherOrg &&
          otherOrg.organizationId &&
          otherOrg.organizationId !== tenantOrgId
        ) {
          throw new AppForbiddenException(
            APP_ERROR_CODES.APPLICATION_INVALID_ORGANIZATION,
            "Access denied: application belongs to another organization.",
            { id },
          );
        }
      }
      throw new AppNotFoundException(
        APP_ERROR_CODES.APPLICATION_NOT_FOUND,
        `Application with ID ${id} not found`,
        { id },
      );
    }

    if (
      tenantOrgId &&
      app.organizationId &&
      app.organizationId !== tenantOrgId
    ) {
      throw new AppForbiddenException(
        APP_ERROR_CODES.APPLICATION_INVALID_ORGANIZATION,
        "Access denied: application belongs to another organization.",
        { id },
      );
    }

    const [job, candidate] = await Promise.all([
      this.prisma.job.findFirst({
        where: {
          id: app.jobId,
          ...(tenantOrgId ? { organizationId: tenantOrgId } : {}),
          deletedAt: null,
        },
        select: {
          id: true,
          title: true,
          type: true,
          department: true,
          location: true,
          organizationId: true,
          description: true,
          experienceLevel: true,
          workplace: true,
          scoringConfig: true,
        },
      }),
      this.prisma.candidate.findFirst({
        where: {
          id: app.candidateId,
          ...(tenantOrgId ? { organizationId: tenantOrgId } : {}),
          deletedAt: null,
        },
      }),
    ]);

    const appOrgId = job?.organizationId || candidate?.organizationId;
    if (tenantOrgId && appOrgId && tenantOrgId !== appOrgId) {
      throw new AppForbiddenException(
        APP_ERROR_CODES.APPLICATION_INVALID_ORGANIZATION,
        "Access denied: application belongs to another organization.",
        { id },
      );
    }

    if (!job || !candidate) {
      throw new AppNotFoundException(
        APP_ERROR_CODES.APPLICATION_NOT_FOUND,
        `Application with ID ${id} not found`,
        { id },
      );
    }

    const resolvedOrgId = appOrgId || tenantOrgId || app.organizationId;

    if (scope?.assignedInterviewerId) {
      const assignedInterview = await this.prisma.interview.findFirst({
        where: {
          applicationId: id,
          interviewerId: scope.assignedInterviewerId,
          ...(resolvedOrgId ? { organizationId: resolvedOrgId } : {}),
          deletedAt: null,
        },
        select: { id: true },
      });
      if (!assignedInterview) {
        throw new AppForbiddenException(
          APP_ERROR_CODES.FORBIDDEN,
          "Access denied: you can only view applications assigned to your interviews.",
          { id },
        );
      }
    }

    if (!fullCandidateAccess) {
      return {
        ...maskApplicationFields(app, candidate, null),
        job: job || null,
      };
    }

    const [appInterviewsRaw, nameOrder, aiEvalRow] = await Promise.all([
      this.prisma.interview.findMany({
        where: {
          applicationId: id,
          ...(resolvedOrgId ? { organizationId: resolvedOrgId } : {}),
          ...(scope?.interviewerFilterId
            ? { interviewerId: scope.interviewerFilterId }
            : {}),
          deletedAt: null,
        },
      }),
      resolveOrgNameDisplayOrder(this.prisma, appOrgId || tenantOrgId),
      resolvedOrgId &&
      typeof this.prisma.applicationAiEvaluation?.findFirst === "function"
        ? this.prisma.applicationAiEvaluation.findFirst({
            where: {
              applicationId: id,
              organizationId: resolvedOrgId,
            },
          })
        : Promise.resolve(null),
    ]);
    const appInterviews = appInterviewsRaw.map((intv) =>
      formatInterviewRecord(intv),
    );

    const resolvedCandidateName = candidate
      ? formatCandidateDisplayName(candidate, nameOrder) || "Unknown"
      : "Unknown";

    const resolvedResumeUrl =
      app.resumeUrl !== undefined
        ? app.resumeUrl || ""
        : candidate?.resumeUrl || "";
    const resolvedResumeName =
      app.resumeUrl === null
        ? ""
        : app.resumeFileName || candidate?.resumeFileName || "Resume.pdf";

    const currentInputHash = aiEvalRow
      ? computeScoringInputHash({
          jobTitle: job.title,
          jobDescription: job.description,
          experienceLevel: job.experienceLevel,
          workplace: job.workplace,
          scoringConfig: (job as { scoringConfig?: unknown }).scoringConfig,
          resumeUrl: resolvedResumeUrl || null,
          resumeFileName: resolvedResumeName || null,
          coverLetter: app.coverLetter,
          screeningAnswers: app.screeningAnswers,
        })
      : null;

    const {
      description: _jobDescription,
      experienceLevel: _experienceLevel,
      workplace: _workplace,
      scoringConfig: _scoringConfig,
      ...publicJobFields
    } = job;

    const isStaleEval = Boolean(aiEvalRow && isAiEvaluationStale(aiEvalRow));
    if (isStaleEval && aiEvalRow && resolvedOrgId) {
      if (
        typeof this.prisma.applicationAiEvaluation?.updateMany === "function"
      ) {
        await this.prisma.applicationAiEvaluation
          .updateMany({
            where: {
              id: aiEvalRow.id,
              organizationId: resolvedOrgId,
              status: { in: ["PENDING", "PROCESSING"] },
            },
            data: {
              status: "FAILED",
              errorMessage: AI_SCORING_STALE_ERROR_MESSAGE,
            },
          })
          .catch(() => {});
      }
    }
    const effectiveAiEvalRow =
      isStaleEval && aiEvalRow
        ? {
            ...aiEvalRow,
            status: "FAILED",
            errorMessage: AI_SCORING_STALE_ERROR_MESSAGE,
          }
        : aiEvalRow;

    return {
      ...app,
      job: publicJobFields || null,
      candidate: candidate
        ? {
            ...candidate,
            name: resolvedCandidateName,
          }
        : null,
      candidateName: resolvedCandidateName,
      candidateEmail: candidate?.email || "",
      candidatePhone: candidate?.phone || null,
      resumeUrl: resolvedResumeUrl,
      resumeFileName: resolvedResumeName,
      resumeFileSize:
        app.resumeUrl === null
          ? null
          : (app.resumeFileSize ?? candidate?.resumeFileSize ?? null),
      resumeMimeType:
        app.resumeUrl === null
          ? null
          : (app.resumeMimeType ??
            candidate?.resumeMimeType ??
            "application/pdf"),
      aiScoreStatus: effectiveAiEvalRow?.status ?? null,
      aiEvaluation: effectiveAiEvalRow
        ? mapAiEvaluationRecord(effectiveAiEvalRow, currentInputHash)
        : null,
      interviews: appInterviews,
    };
  }

  async updateCandidate(
    id: string,
    dto: UpdateApplicationCandidateSchema,
    tenantOrgId?: string | null,
    actor?: {
      id?: string;
      name?: string;
      email?: string;
      role?: string;
    } | null,
  ) {
    const existing = await this.findOne(id, tenantOrgId);

    // Update candidate profile directly
    if (existing.candidateId) {
      const targetOrgId =
        existing.job?.organizationId ||
        existing.candidate?.organizationId ||
        tenantOrgId;
      const candidateUpdate: Record<string, unknown> = {};
      if (dto.firstName !== undefined) {
        const trimmed = normalizeNameInput(dto.firstName);
        if (!trimmed) {
          throw new AppBadRequestException(
            APP_ERROR_CODES.CANDIDATE_INFO_REQUIRED,
            "First name cannot be empty.",
          );
        }
        candidateUpdate.firstName = trimmed;
      }
      if (dto.lastName !== undefined) {
        const trimmed = normalizeNameInput(dto.lastName);
        if (!trimmed) {
          throw new AppBadRequestException(
            APP_ERROR_CODES.CANDIDATE_INFO_REQUIRED,
            "Last name cannot be empty.",
          );
        }
        candidateUpdate.lastName = trimmed;
      }
      if (dto.displayName !== undefined) {
        candidateUpdate.displayName = dto.displayName?.trim() || null;
      }
      const normalizedEmail =
        dto.candidateEmail !== undefined
          ? dto.candidateEmail.trim().toLowerCase()
          : undefined;
      if (normalizedEmail !== undefined) {
        candidateUpdate.email = normalizedEmail;
      }
      if (dto.candidatePhone !== undefined) {
        const parsedPhone = parseCandidatePhone(dto.candidatePhone);
        if (parsedPhone.invalid) {
          throw new AppBadRequestException(
            APP_ERROR_CODES.VALIDATION_ERROR,
            "Invalid phone number format.",
          );
        }
        candidateUpdate.phone = parsedPhone.value;
      }
      if (dto.resumeUrl !== undefined) {
        if (dto.resumeUrl && targetOrgId) {
          assertValidTenantResumeKey(
            dto.resumeUrl,
            targetOrgId,
            undefined,
            APP_ERROR_CODES.ORG_FORBIDDEN_ACTION,
            "Cross-tenant resume URL is not allowed.",
          );
        }
        candidateUpdate.resumeUrl = dto.resumeUrl;
      }
      if (dto.resumeFileName !== undefined)
        candidateUpdate.resumeFileName = dto.resumeFileName;

      try {
        await runInTransaction(this.prisma, async (tx) => {
          if (
            normalizedEmail !== undefined &&
            targetOrgId &&
            tx.candidate?.findFirst
          ) {
            const dup = await tx.candidate.findFirst({
              where: {
                organizationId: targetOrgId,
                email: normalizedEmail,
                id: { not: existing.candidateId },
                deletedAt: null,
              },
              select: { id: true, organizationId: true },
            });
            if (dup) {
              throw new AppConflictException(
                APP_ERROR_CODES.CANDIDATE_EMAIL_EXISTS,
                "A candidate with this email already exists in your organization.",
              );
            }
          }

          const updated = await tx.candidate.updateMany({
            where: {
              id: existing.candidateId,
              ...(targetOrgId ? { organizationId: targetOrgId } : {}),
              deletedAt: null,
            },
            data: candidateUpdate,
          });
          if (updated.count !== 1) {
            throw new AppNotFoundException(
              APP_ERROR_CODES.CANDIDATE_NOT_FOUND,
              "Candidate not found or deleted.",
              { id: existing.candidateId },
            );
          }
        });
      } catch (err: unknown) {
        if (isPrismaUniqueConstraintError(err)) {
          throw new AppConflictException(
            APP_ERROR_CODES.CANDIDATE_EMAIL_EXISTS,
            "A candidate with this email already exists in your organization.",
          );
        }
        throw err;
      }

      const orgId =
        existing.job?.organizationId ||
        existing.candidate?.organizationId ||
        tenantOrgId;
      if (orgId) {
        this.eventsService?.emit({
          type: "APPLICATIONS_CHANGED",
          organizationId: orgId,
          data: { applicationId: id, candidateId: existing.candidateId },
        });
        this.eventsService?.emit({
          type: "CANDIDATES_CHANGED",
          organizationId: orgId,
          data: { candidateId: existing.candidateId },
        });
        const beforeSnapshot = {
          firstName: existing.candidate?.firstName ?? null,
          lastName: existing.candidate?.lastName ?? null,
          displayName: existing.candidate?.displayName ?? null,
          email: existing.candidate?.email ?? null,
          phone: existing.candidate?.phone ?? null,
          resumeFileName: existing.candidate?.resumeFileName ?? null,
          resumeUrl: existing.candidate?.resumeUrl ?? null,
        };
        const afterSnapshot = {
          firstName:
            (candidateUpdate.firstName as string | undefined) ??
            existing.candidate?.firstName ??
            null,
          lastName:
            (candidateUpdate.lastName as string | undefined) ??
            existing.candidate?.lastName ??
            null,
          displayName:
            candidateUpdate.displayName !== undefined
              ? candidateUpdate.displayName
              : (existing.candidate?.displayName ?? null),
          email:
            (candidateUpdate.email as string | undefined) ??
            existing.candidate?.email ??
            null,
          phone:
            candidateUpdate.phone !== undefined
              ? candidateUpdate.phone
              : (existing.candidate?.phone ?? null),
          resumeFileName:
            candidateUpdate.resumeFileName !== undefined
              ? candidateUpdate.resumeFileName
              : (existing.candidate?.resumeFileName ?? null),
          resumeUrl:
            candidateUpdate.resumeUrl !== undefined
              ? candidateUpdate.resumeUrl
              : (existing.candidate?.resumeUrl ?? null),
        };
        const changedFields = Object.keys(beforeSnapshot).filter(
          (key) =>
            beforeSnapshot[key as keyof typeof beforeSnapshot] !==
            afterSnapshot[key as keyof typeof afterSnapshot],
        );
        const actorId = actor?.id ?? null;
        const actorName = actor?.name || actor?.email || "HR Team";
        const actorRole = actor?.role ?? null;
        if (changedFields.length > 0 && this.activitiesService) {
          try {
            await this.activitiesService.createActivity({
              organizationId: orgId,
              candidateId: existing.candidateId,
              applicationId: id,
              type: "NOTE_ADDED",
              title: "Candidate Updated",
              description: `Updated candidate fields via application (${changedFields.join(", ")}).`,
              actorId,
              actorName,
              actorRole,
              metadata: {
                action: "CANDIDATE_UPDATED",
                subType: "CANDIDATE_UPDATED",
                changedFields,
                applicationId: id,
              },
            });
            this.eventsService?.emit({
              type: "ACTIVITIES_CHANGED",
              organizationId: orgId,
              data: { candidateId: existing.candidateId, applicationId: id },
            });
          } catch {
            // Fail-open activity logging
          }
        }
        if (changedFields.length > 0) {
          try {
            await this.auditLog?.logOrgChange({
              organizationId: orgId,
              actorId,
              action: AUDIT_ACTIONS.APPLICATION_UPDATED,
              resource: AUDIT_RESOURCES.APPLICATION,
              targetId: id,
              targetLabel:
                existing.candidateName || existing.candidate?.name || id,
              before: beforeSnapshot,
              after: afterSnapshot,
              metadata: { candidateId: existing.candidateId, changedFields },
              skipIfEmptyChanges: true,
            });
          } catch {
            // Fail-open audit logging
          }
        }
      }
    }

    return this.findOne(id, tenantOrgId);
  }

  async remove(
    id: string,
    tenantOrgId?: string | null,
    actor?: string | { id?: string; name?: string; role?: string } | null,
  ) {
    const existing = await this.findOne(id, tenantOrgId);
    if (
      tenantOrgId &&
      existing.organizationId &&
      existing.organizationId !== tenantOrgId
    ) {
      throw new AppForbiddenException(
        APP_ERROR_CODES.APPLICATION_INVALID_ORGANIZATION,
        "Access denied: application belongs to another organization.",
        { id },
      );
    }
    const orgId =
      existing.job?.organizationId ||
      existing.candidate?.organizationId ||
      existing.organizationId ||
      tenantOrgId;

    const actorId = typeof actor === "string" ? actor : (actor?.id ?? null);
    const actorName =
      typeof actor === "object" && actor?.name?.trim()
        ? actor.name.trim()
        : "HR Team";
    const actorRole = typeof actor === "object" ? (actor?.role ?? null) : null;

    await runInTransaction(this.prisma, async (tx) => {
      const deletedRes = await tx.application.updateMany({
        where: {
          id,
          ...(orgId ? { organizationId: orgId } : {}),
          deletedAt: null,
        },
        data: {
          deletedAt: toInstant(),
          deletedById: actorId,
        },
      });
      if (deletedRes.count !== 1) {
        throw new AppNotFoundException(
          APP_ERROR_CODES.APPLICATION_NOT_FOUND,
          `Application with ID ${id} not found`,
          { id },
        );
      }
    });

    if (orgId && existing.candidate && this.activitiesService) {
      try {
        await this.activitiesService.createActivity({
          organizationId: orgId,
          candidateId: existing.candidate.id,
          applicationId: existing.id, // Preserve applicationId so restored applications retain deletion history on their timeline
          type: "NOTE_ADDED",
          title: `Application Removed: ${existing.job?.title || "Position"}`,
          description: `Application for job '${existing.job?.title || ""}' was deleted from the system.`,
          actorId,
          actorName,
          actorRole,
          metadata: {
            action: "APPLICATION_DELETED",
            subType: "APPLICATION_DELETED",
            applicationId: existing.id,
            candidateName: existing.candidateName || existing.candidate.name,
            candidateEmail: existing.candidate.email,
            jobId: existing.job?.id,
            jobTitle: existing.job?.title,
            stageAtDeletion: existing.stage,
          },
        });
        this.eventsService?.emit({
          type: "ACTIVITIES_CHANGED",
          organizationId: orgId,
          data: { candidateId: existing.candidate.id },
        });
      } catch (err) {
        this.logger.warn(
          `Failed to create audit activity log on application deletion: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }
    if (orgId) {
      if (existing.candidate?.id) {
        this.eventsService?.emit({
          type: "CANDIDATES_CHANGED",
          organizationId: orgId,
          data: { candidateId: existing.candidate.id },
        });
      }
      this.eventsService?.emit({
        type: "APPLICATIONS_CHANGED",
        organizationId: orgId,
        data: { applicationId: id },
      });
      this.eventsService?.emit({
        type: "INTERVIEWS_CHANGED",
        organizationId: orgId,
        data: { applicationId: id },
      });
      this.eventsService?.emit({
        type: "JOBS_CHANGED",
        organizationId: orgId,
        data: { jobId: existing.job?.id },
      });
      this.eventsService?.emit({
        type: "SOURCING_CHANGED",
        organizationId: orgId,
        data: { applicationId: id },
      });
      this.eventsService?.emit({
        type: "ACTIVITIES_CHANGED",
        organizationId: orgId,
        data: { candidateId: existing.candidate?.id },
      });

      const candidateLabel =
        existing.candidateName || existing.candidate?.name || "Candidate";
      const jobLabel = existing.job?.title || "Job";
      try {
        await this.auditLog?.logOrg(
          orgId,
          actorId ?? null,
          AUDIT_ACTIONS.APPLICATION_DELETED,
          AUDIT_RESOURCES.APPLICATION,
          {
            jobId: existing.jobId,
            candidateId: existing.candidateId,
            stage: existing.stage,
            jobTitle: existing.job?.title,
            candidateName: candidateLabel,
          },
          undefined,
          {
            targetId: existing.id,
            targetLabel: `${candidateLabel} — ${jobLabel}`,
          },
        );
      } catch {
        // Fail-open audit logging
      }
    }
    return { success: true, message: `Application ${id} deleted successfully` };
  }
}
