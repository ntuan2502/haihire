import { Inject, Injectable } from "@nestjs/common";
import { type ApplicationStage, Prisma } from "@prisma/client";
import {
  APP_ERROR_CODES,
  formatCandidateDisplayName,
  SCORECARD_LOCKED_STAGES,
  type NameDisplayOrder,
} from "@haihire/shared";
import {
  AppBadRequestException,
  AppForbiddenException,
  AppNotFoundException,
} from "../../common/app-exception";
import { resolveOrgNameDisplayOrder } from "../../common/candidate-name.util";
import {
  buildPaginatedResult,
  normalizePagination,
} from "../../common/pagination.util";
import { findMatchingCandidateIds } from "../../common/person-search.util";
import {
  PrismaService,
  runWithSystemRlsBypass,
} from "../../prisma/prisma.service";
import { formatInterviewRecord } from "../constants";

export interface ListPaginatedInterviewsOptions {
  organizationId?: string;
  jobId?: string;
  applicationId?: string;
  startDate?: string;
  endDate?: string;
  page?: number;
  limit?: number;
  search?: string;
  tab?: string;
  sortBy?: string;
  tenantOrgId?: string | null;
  interviewerUserId?: string | null;
}

@Injectable()
export class InterviewsQueryService {
  constructor(
    @Inject(PrismaService)
    private readonly prisma: PrismaService,
  ) {}

  async listPaginated(options?: ListPaginatedInterviewsOptions) {
    if (
      options?.organizationId &&
      options?.tenantOrgId &&
      options.organizationId !== options.tenantOrgId
    ) {
      throw new AppForbiddenException(
        APP_ERROR_CODES.INTERVIEW_INVALID_ORGANIZATION,
        "Access denied: cannot access interviews from another organization.",
        { organizationId: options.organizationId },
      );
    }
    const targetOrgId =
      options?.tenantOrgId || options?.organizationId || undefined;

    const interviewWhere: Prisma.InterviewWhereInput = {
      deletedAt: null,
    };
    if (targetOrgId) {
      interviewWhere.organizationId = targetOrgId;
    }
    if (options?.interviewerUserId) {
      interviewWhere.interviewerId = options.interviewerUserId;
    }
    if (options?.applicationId) {
      interviewWhere.applicationId = options.applicationId;
    }
    interviewWhere.application = {
      deletedAt: null,
      candidate: { deletedAt: null },
      job: { deletedAt: null },
      ...(options?.jobId ? { jobId: options.jobId } : {}),
    };

    if (options?.startDate && options?.endDate) {
      const parsedStart = new Date(options.startDate);
      const parsedEnd = new Date(options.endDate);
      if (
        Number.isNaN(parsedStart.getTime()) ||
        Number.isNaN(parsedEnd.getTime())
      ) {
        throw new AppBadRequestException(
          APP_ERROR_CODES.VALIDATION_ERROR,
          "Invalid startDate or endDate filter.",
        );
      }
      interviewWhere.scheduledAt = {
        gte: parsedStart,
        lte: parsedEnd,
      };
    } else if (options?.tab === "UPCOMING") {
      const now = new Date();
      interviewWhere.scheduledAt = {
        gte: now,
      };
    } else if (options?.tab === "AWAITING") {
      const now = new Date();
      interviewWhere.scheduledAt = {
        lt: now,
      };
      interviewWhere.scorecard = { equals: Prisma.DbNull };
      interviewWhere.application = {
        ...interviewWhere.application,
        stage: { notIn: [...SCORECARD_LOCKED_STAGES] as ApplicationStage[] },
      };
    }

    if (options?.search && options.search.trim()) {
      const q = options.search.trim();
      const searchCandidateIds = await findMatchingCandidateIds(this.prisma, {
        organizationId: targetOrgId,
        rawSearch: options.search,
      });
      interviewWhere.OR = [
        { interviewer: { contains: q, mode: "insensitive" } },
        { linkOrLocation: { contains: q, mode: "insensitive" } },
        ...(searchCandidateIds.length > 0
          ? [{ application: { candidateId: { in: searchCandidateIds } } }]
          : []),
        {
          application: {
            job: {
              title: { contains: q, mode: "insensitive" },
            },
          },
        },
      ];
    }

    const isCalendarMode = Boolean(options?.startDate && options?.endDate);
    const { page, limit, skip } = normalizePagination(
      isCalendarMode ? 1 : options?.page,
      options?.limit,
      isCalendarMode
        ? { defaultLimit: 1000, maxLimit: 1000 }
        : { defaultLimit: 20, maxLimit: 100 },
    );

    const [interviews, total] = await Promise.all([
      this.prisma.interview.findMany({
        where: interviewWhere,
        include: {
          application: {
            include: {
              candidate: true,
              job: true,
            },
          },
        },
        orderBy:
          options?.sortBy === "newest"
            ? { createdAt: "desc" }
            : options?.tab === "UPCOMING"
              ? { scheduledAt: "asc" }
              : { scheduledAt: "desc" },
        skip,
        take: limit,
      }),
      this.prisma.interview.count({
        where: interviewWhere,
      }),
    ]);

    const orgOrder: NameDisplayOrder = targetOrgId
      ? await resolveOrgNameDisplayOrder(this.prisma, targetOrgId)
      : "FIRST_LAST";

    const activeInterviews = interviews.filter(
      (intv) =>
        !intv.deletedAt &&
        !intv.application?.deletedAt &&
        !intv.application?.candidate?.deletedAt &&
        !intv.application?.job?.deletedAt,
    );

    const data = activeInterviews.map((intv) => {
      const formatted = formatInterviewRecord(intv);
      const app = intv.application;
      const candidate = app?.candidate;
      const job = app?.job;
      const resolvedCandidateName = candidate
        ? formatCandidateDisplayName(candidate, orgOrder) || "Candidate"
        : "Candidate";

      return {
        ...formatted,
        candidateName: resolvedCandidateName,
        candidateEmail: candidate?.email || "",
        candidatePhone: candidate?.phone || null,
        jobTitle: job ? job.title : undefined,
        jobId: app?.jobId,
        organizationId:
          intv.organizationId ||
          candidate?.organizationId ||
          job?.organizationId ||
          targetOrgId,
        application: app
          ? {
              ...app,
              candidate: candidate
                ? { ...candidate, name: resolvedCandidateName }
                : undefined,
              job: job ? { ...job, title: job.title } : undefined,
              candidateName: resolvedCandidateName,
              candidateEmail: candidate?.email || "",
              candidatePhone: candidate?.phone || null,
              interviews: [formatted],
            }
          : undefined,
      };
    });

    if (options?.sortBy === "name") {
      data.sort((a, b) => a.candidateName.localeCompare(b.candidateName));
    }

    return buildPaginatedResult(data, total, page, limit, {
      minTotalPages: 1,
    });
  }

  async findOne(
    id: string,
    tenantOrgId?: string | null,
    interviewerUserId?: string | null,
  ) {
    const where: { id: string; organizationId?: string } = { id };
    if (tenantOrgId) {
      where.organizationId = tenantOrgId;
    }

    const intv = await this.prisma.interview.findFirst({
      where: {
        id,
        deletedAt: null,
        ...(tenantOrgId ? { organizationId: tenantOrgId } : {}),
      },
      include: {
        application: {
          include: {
            candidate: true,
            job: true,
          },
        },
      },
    });
    if (!intv) {
      if (tenantOrgId) {
        const otherOrg = await runWithSystemRlsBypass(this.prisma, (tx) =>
          tx.interview.findFirst({
            where: { id, deletedAt: null },
            select: { id: true, organizationId: true },
          }),
        );
        if (otherOrg) {
          throw new AppForbiddenException(
            APP_ERROR_CODES.INTERVIEW_INVALID_ORGANIZATION,
            "Access denied: interview belongs to another organization.",
            { id },
          );
        }
      }
      throw new AppNotFoundException(
        APP_ERROR_CODES.INTERVIEW_NOT_FOUND,
        `Interview with ID ${id} not found`,
        { id },
      );
    }

    const app = intv.application;
    const candidate = app?.candidate || null;
    const job = app?.job || null;
    if (
      intv.deletedAt ||
      app?.deletedAt ||
      candidate?.deletedAt ||
      job?.deletedAt
    ) {
      throw new AppNotFoundException(
        APP_ERROR_CODES.INTERVIEW_NOT_FOUND,
        `Interview with ID ${id} not found`,
        { id },
      );
    }
    const interviewOrgId =
      intv.organizationId || candidate?.organizationId || job?.organizationId;
    if (tenantOrgId && interviewOrgId && interviewOrgId !== tenantOrgId) {
      throw new AppForbiddenException(
        APP_ERROR_CODES.INTERVIEW_INVALID_ORGANIZATION,
        "Access denied: interview belongs to another organization.",
        { id },
      );
    }
    if (interviewerUserId && intv.interviewerId !== interviewerUserId) {
      throw new AppForbiddenException(
        APP_ERROR_CODES.FORBIDDEN,
        "Access denied: you can only view interviews assigned to you.",
        { id },
      );
    }

    const formatted = formatInterviewRecord(intv);
    const orgOrder: NameDisplayOrder = interviewOrgId
      ? await resolveOrgNameDisplayOrder(this.prisma, interviewOrgId)
      : "FIRST_LAST";
    const resolvedCandidateName = candidate
      ? formatCandidateDisplayName(candidate, orgOrder) || "Candidate"
      : "Candidate";

    return {
      ...formatted,
      organizationId: interviewOrgId,
      application: app
        ? {
            ...app,
            candidateName: resolvedCandidateName,
            candidateEmail: candidate?.email || "",
            candidatePhone: candidate?.phone || null,
            candidate: candidate
              ? { ...candidate, name: resolvedCandidateName }
              : undefined,
            job: job ? { ...job, title: job.title } : undefined,
          }
        : undefined,
      candidateName: resolvedCandidateName,
      candidateEmail: candidate?.email,
      jobTitle: job ? job.title : undefined,
    };
  }
}
