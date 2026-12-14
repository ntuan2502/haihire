import { Inject, Injectable } from "@nestjs/common";
import { APP_ERROR_CODES } from "@haihire/shared";
import { Prisma } from "@prisma/client";
import {
  AppForbiddenException,
  AppNotFoundException,
} from "../common/app-exception";
import { PrismaService } from "../prisma/prisma.service";
import { toInstant } from "../common/date.util";
import crypto from "node:crypto";

export type ActivityType =
  | "APPLIED"
  | "STAGE_CHANGED"
  | "EMAIL_SENT"
  | "INTERVIEW_SCHEDULED"
  | "INTERVIEW_UPDATED"
  | "SCORECARD_SUBMITTED"
  | "NOTE_ADDED";

export interface CreateActivityDto {
  organizationId: string;
  candidateId: string;
  applicationId?: string | null;
  type: ActivityType;
  title: string;
  description: string;
  actorId?: string | null;
  actorName: string;
  actorRole?: string | null;
  metadata?: Record<string, unknown> | null;
}

const CANDIDATE_TIMELINE_ACTIONS = [
  "CANDIDATE_CREATED",
  "CANDIDATE_UPDATED",
  "CANDIDATE_RESTORED",
  "CANDIDATE_DOCUMENT_UPLOADED",
  "CANDIDATE_DOCUMENT_DELETED",
  "APPLICATION_DELETED",
  "APPLICATION_RESTORED",
] as const;

const CANDIDATE_TIMELINE_WHERE: Prisma.ActivityLogWhereInput = {
  OR: [
    { type: "APPLIED" },
    ...CANDIDATE_TIMELINE_ACTIONS.map((action) => ({
      type: "NOTE_ADDED" as const,
      metadata: { path: ["action"], equals: action },
    })),
  ],
};

const APPLICATION_TIMELINE_WHERE: Prisma.ActivityLogWhereInput = {
  OR: [
    { type: { not: "NOTE_ADDED" } },
    {
      type: "NOTE_ADDED",
      metadata: { path: ["action"], equals: "APPLICATION_DELETED" },
    },
    {
      type: "NOTE_ADDED",
      metadata: { path: ["action"], equals: "APPLICATION_RESTORED" },
    },
  ],
};

@Injectable()
export class ActivitiesService {
  constructor(
    @Inject(PrismaService)
    private readonly prisma: PrismaService,
  ) {}

  async createActivity(
    dto: CreateActivityDto,
    options?: { verifyTargets?: boolean },
  ) {
    if (!dto.organizationId) {
      throw new AppForbiddenException(
        APP_ERROR_CODES.FORBIDDEN_READ_ONLY,
        "User must belong to an organization to record an activity.",
      );
    }

    if (options?.verifyTargets) {
      const candidate = await this.prisma.candidate.findFirst({
        where: {
          id: dto.candidateId,
          organizationId: dto.organizationId,
          deletedAt: null,
        },
        select: { id: true, organizationId: true },
      });
      if (!candidate) {
        throw new AppNotFoundException(
          APP_ERROR_CODES.CANDIDATE_NOT_FOUND,
          "Candidate not found in this organization.",
          { candidateId: dto.candidateId },
        );
      }
      if (dto.applicationId) {
        const application = await this.prisma.application.findFirst({
          where: {
            id: dto.applicationId,
            candidateId: dto.candidateId,
            organizationId: dto.organizationId,
            deletedAt: null,
          },
          select: { id: true, organizationId: true },
        });
        if (!application) {
          throw new AppNotFoundException(
            APP_ERROR_CODES.APPLICATION_NOT_FOUND,
            "Application not found for this candidate in this organization.",
            { applicationId: dto.applicationId },
          );
        }
      }
    }

    const id = crypto.randomUUID();
    const metadata = dto.metadata
      ? (dto.metadata as Prisma.InputJsonValue)
      : Prisma.DbNull;

    return this.prisma.activityLog.create({
      data: {
        id,
        organizationId: dto.organizationId,
        candidateId: dto.candidateId,
        applicationId: dto.applicationId || null,
        type: dto.type,
        title: dto.title,
        description: dto.description,
        actorId: dto.actorId || null,
        actorName: dto.actorName,
        actorRole: dto.actorRole || null,
        metadata,
        updatedAt: toInstant(),
      },
    });
  }

  async findByCandidate(
    candidateId: string,
    organizationId?: string,
    pagination?: { page?: number; limit?: number },
    tenantOrgId?: string | null,
  ) {
    if (organizationId && tenantOrgId && organizationId !== tenantOrgId) {
      throw new AppForbiddenException(
        APP_ERROR_CODES.ORG_FORBIDDEN_ACTION,
        "Access denied: cannot access activities from another organization.",
        { candidateId, organizationId },
      );
    }
    const targetOrgId = tenantOrgId || organizationId || undefined;

    const page = pagination?.page && pagination.page > 0 ? pagination.page : 1;
    const limit = Math.min(
      100,
      pagination?.limit && pagination.limit > 0 ? pagination.limit : 100,
    );

    if (typeof this.prisma.candidate?.findFirst === "function") {
      const activeCandidate = await this.prisma.candidate.findFirst({
        where: {
          id: candidateId,
          ...(targetOrgId ? { organizationId: targetOrgId } : {}),
          deletedAt: null,
        },
        select: { id: true },
      });
      if (!activeCandidate) {
        throw new AppNotFoundException(
          APP_ERROR_CODES.CANDIDATE_NOT_FOUND,
          `Candidate with ID ${candidateId} not found`,
          { candidateId },
        );
      }
    }

    const where: Prisma.ActivityLogWhereInput = {
      candidateId,
      ...(targetOrgId ? { organizationId: targetOrgId } : {}),
      ...CANDIDATE_TIMELINE_WHERE,
    };

    const [total, activities] = await Promise.all([
      this.prisma.activityLog.count({ where }),
      this.prisma.activityLog.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    const data = activities.map((item) => ({
      ...item,
      metadata: this.safeParse(item.metadata),
    }));

    const totalPages = Math.ceil(total / limit) || 1;
    return { data, total, page, limit, totalPages };
  }

  async findByApplication(
    applicationId: string,
    organizationId?: string,
    pagination?: { page?: number; limit?: number },
    tenantOrgId?: string | null,
    assignedInterviewerId?: string | null,
  ) {
    if (organizationId && tenantOrgId && organizationId !== tenantOrgId) {
      throw new AppForbiddenException(
        APP_ERROR_CODES.ORG_FORBIDDEN_ACTION,
        "Access denied: cannot access activities from another organization.",
        { applicationId, organizationId },
      );
    }
    const targetOrgId = tenantOrgId || organizationId || undefined;

    const page = pagination?.page && pagination.page > 0 ? pagination.page : 1;
    const limit = Math.min(
      100,
      pagination?.limit && pagination.limit > 0 ? pagination.limit : 100,
    );

    if (typeof this.prisma.application?.findFirst === "function") {
      const activeApp = await this.prisma.application.findFirst({
        where: {
          id: applicationId,
          ...(targetOrgId ? { organizationId: targetOrgId } : {}),
          deletedAt: null,
          candidate: { deletedAt: null },
          job: { deletedAt: null },
        },
        select: { id: true, organizationId: true },
      });
      if (!activeApp) {
        throw new AppNotFoundException(
          APP_ERROR_CODES.APPLICATION_NOT_FOUND,
          `Application with ID ${applicationId} not found`,
          { applicationId },
        );
      }
      if (
        assignedInterviewerId &&
        typeof this.prisma.interview?.findFirst === "function"
      ) {
        const scopedOrgId = targetOrgId || activeApp.organizationId;
        const assignedInterview = await this.prisma.interview.findFirst({
          where: {
            applicationId,
            interviewerId: assignedInterviewerId,
            ...(scopedOrgId ? { organizationId: scopedOrgId } : {}),
            deletedAt: null,
          },
          select: { id: true },
        });
        if (!assignedInterview) {
          throw new AppForbiddenException(
            APP_ERROR_CODES.FORBIDDEN,
            "Access denied: you can only view timeline activities for applications assigned to your interviews.",
            { applicationId },
          );
        }
      }
    }

    const where: Prisma.ActivityLogWhereInput = {
      applicationId,
      ...(targetOrgId ? { organizationId: targetOrgId } : {}),
      ...APPLICATION_TIMELINE_WHERE,
    };

    const [total, activities] = await Promise.all([
      this.prisma.activityLog.count({ where }),
      this.prisma.activityLog.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    const data = activities.map((item) => ({
      ...item,
      metadata: this.safeParse(item.metadata),
    }));

    const totalPages = Math.ceil(total / limit) || 1;
    return { data, total, page, limit, totalPages };
  }

  private safeParse(val: unknown) {
    if (!val) return null;
    if (typeof val === "string") {
      try {
        return JSON.parse(val);
      } catch {
        return null;
      }
    }
    return val;
  }
}
