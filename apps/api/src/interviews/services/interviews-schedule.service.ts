import { NotificationsService } from "../../notifications/notifications.service";
import { Inject, Injectable, Logger, Optional } from "@nestjs/common";
import crypto from "node:crypto";
import { Prisma } from "@prisma/client";
import {
  APP_ERROR_CODES,
  AUDIT_ACTIONS,
  AUDIT_RESOURCES,
  INTERVIEW_RESCHEDULED_SUBJECT_PREFIX,
  buildInterviewIcsAttachment,
  escapeHtml,
  formatCandidateDisplayName,
  formatInterviewFormatLabel,
  formatUserDisplayName,
  formatInterviewDateTimeInTimezone,
  canMutateInterviewSchedule,
  isScorecardLockedStage,
  isStageEligibleForInterview,
  resolveNameDisplayOrder,
  type CreateInterviewSchema,
  type IcsMethod,
  type NameDisplayOrder,
  type ResendInterviewInvitationSchema,
  type UpdateInterviewSchema,
} from "@haihire/shared";
import { computeAuditDiff } from "../../common/audit-diff.util";
import {
  AppBadRequestException,
  AppConflictException,
  AppForbiddenException,
  AppNotFoundException,
} from "../../common/app-exception";
import { PrismaService, runInTransaction } from "../../prisma/prisma.service";
import { toInstant } from "../../common/date.util";
import { ActivitiesService } from "../../activities/activities.service";
import {
  dispatchFlowEmailWithFallback,
  EmailService,
} from "../../email/email.service";
import { buildDynamicEmailContext } from "../../email/variable-registry";
import { InterviewsQueryService } from "./interviews-query.service";
import { InterviewsScorecardService } from "./interviews-scorecard.service";
import { EventsService } from "../../events/events.service";
import { OrganizationsAuditLogService } from "../../organizations/services/organizations-audit-log.service";

export type InterviewType =
  "HR_SCREENING" | "TECHNICAL" | "CULTURE_FIT" | "FINAL_ROUND" | "ASSESSMENT";

export type InterviewFormat = "MEET" | "ZOOM" | "TEAMS" | "OFFICE";

export interface InterviewUpdatePayload {
  scheduledAt?: Date;
  type?: InterviewType;
  format?: InterviewFormat;
  linkOrLocation?: string;
  locationMapUrl?: string | null;
  interviewer?: string;
  interviewerId?: string;
  round?: number;
  notes?: string | null;
  scorecard?: Prisma.InputJsonValue | Prisma.NullableJsonNullValueInput;
  version?: { increment: number };
  updatedAt?: Date;
}

@Injectable()
export class InterviewsScheduleService {
  private readonly logger = new Logger(InterviewsScheduleService.name);
  constructor(
    @Inject(PrismaService)
    private readonly prisma: PrismaService,
    @Inject(ActivitiesService)
    private readonly activitiesService: ActivitiesService,
    @Inject(EmailService)
    private readonly emailService: EmailService,
    @Inject(InterviewsQueryService)
    private readonly queryService: InterviewsQueryService,
    @Inject(InterviewsScorecardService)
    private readonly scorecardService: InterviewsScorecardService,
    @Optional()
    @Inject(EventsService)
    private readonly eventsService?: EventsService,
    @Optional()
    @Inject(NotificationsService)
    private readonly notifications?: NotificationsService,
    @Optional()
    @Inject(OrganizationsAuditLogService)
    private readonly auditLog?: OrganizationsAuditLogService,
  ) {}

  private toIsoTimestamp(val?: Date | string | null): string | null {
    if (!val) return null;
    const d = val instanceof Date ? val : new Date(val);
    return Number.isNaN(d.getTime()) ? String(val) : d.toISOString();
  }

  private assertInterviewScheduleMutable(existing: {
    scorecard?: unknown;
    application?: { stage?: string | null } | null;
  }) {
    if (
      canMutateInterviewSchedule({
        hasScorecard: Boolean(existing.scorecard),
        applicationStage: existing.application?.stage,
      })
    ) {
      return;
    }
    if (existing.scorecard) {
      throw new AppForbiddenException(
        APP_ERROR_CODES.FORBIDDEN_READ_ONLY,
        "Interview schedule cannot be modified after a scorecard has been submitted.",
      );
    }
    throw new AppForbiddenException(
      APP_ERROR_CODES.FORBIDDEN_READ_ONLY,
      "Interview schedule cannot be modified after the application has reached a final stage.",
    );
  }

  private buildTargetLabel(
    candidateName?: string | null,
    jobTitle?: string | null,
  ): string {
    const candidateLabel = candidateName || "Candidate";
    return jobTitle ? `${candidateLabel} — ${jobTitle}` : candidateLabel;
  }

  private async resolveActorIdentity(
    actorId: string | null | undefined,
    organizationId: string,
    fallback?: { id?: string; name?: string; role?: string },
  ): Promise<{ id: string | null; name: string; role: string }> {
    if (fallback?.name?.trim()) {
      return {
        id: fallback.id ?? actorId ?? null,
        name: fallback.name.trim(),
        role: fallback.role?.trim() || "RECRUITER",
      };
    }
    const resolvedId = actorId ?? fallback?.id ?? null;
    if (resolvedId && typeof this.prisma.user?.findUnique === "function") {
      try {
        const user = await this.prisma.user.findUnique({
          where: { id: resolvedId },
          select: { firstName: true, lastName: true, email: true },
        });
        const member =
          typeof this.prisma.organizationMember?.findFirst === "function"
            ? await this.prisma.organizationMember.findFirst({
                where: { userId: resolvedId, organizationId },
                select: { role: true },
              })
            : null;
        if (user) {
          return {
            id: resolvedId,
            name: formatUserDisplayName(user) || user.email || "HR Team",
            role: member?.role || fallback?.role || "RECRUITER",
          };
        }
      } catch {
        // Fallback cleanly when user lookup fails in lightweight contexts
      }
    }
    return {
      id: resolvedId,
      name: "HR Team",
      role: fallback?.role || "RECRUITER",
    };
  }

  private async resolveInterviewer(
    interviewerId: string,
    organizationId: string,
  ) {
    const user = await this.prisma.user.findFirst({
      where: {
        id: interviewerId,
        OR: [
          { memberships: { some: { organizationId } } },
          { ownedOrganizations: { some: { id: organizationId } } },
        ],
      },
      select: { firstName: true, lastName: true, email: true },
    });
    if (!user) {
      throw new AppBadRequestException(
        APP_ERROR_CODES.VALIDATION_ERROR,
        "Select an interviewer from this organization.",
      );
    }
    return formatUserDisplayName(user) || user.email;
  }

  async create(
    dto: CreateInterviewSchema,
    organizationId?: string | null,
    actorId?: string | null,
  ) {
    const app = await this.prisma.application.findFirst({
      where: { id: dto.applicationId, deletedAt: null },
      select: {
        id: true,
        organizationId: true,
        candidateId: true,
        jobId: true,
        stage: true,
      },
    });
    if (!app) {
      throw new AppNotFoundException(
        APP_ERROR_CODES.INTERVIEW_APP_NOT_FOUND,
        `Application with ID ${dto.applicationId} not found`,
        { applicationId: dto.applicationId, id: dto.applicationId },
      );
    }

    if (
      organizationId &&
      app.organizationId &&
      app.organizationId !== organizationId
    ) {
      throw new AppForbiddenException(
        APP_ERROR_CODES.APPLICATION_INVALID_ORGANIZATION,
        "Access denied: application belongs to another organization.",
        { applicationId: dto.applicationId, organizationId },
      );
    }

    if (!isStageEligibleForInterview(app.stage)) {
      throw new AppBadRequestException(
        APP_ERROR_CODES.VALIDATION_ERROR,
        "Cannot schedule an interview for an application in OFFER, HIRED, or REJECTED stage.",
      );
    }

    const candidate = app.candidateId
      ? await this.prisma.candidate.findFirst({
          where: { id: app.candidateId },
        })
      : null;
    const job = app.jobId
      ? await this.prisma.job.findFirst({
          where: { id: app.jobId },
        })
      : null;

    if (
      (candidate as { deletedAt?: Date | null } | null)?.deletedAt ||
      (job as { deletedAt?: Date | null } | null)?.deletedAt
    ) {
      throw new AppNotFoundException(
        APP_ERROR_CODES.APPLICATION_NOT_FOUND,
        "Cannot schedule an interview for a deleted candidate or job.",
        { applicationId: dto.applicationId },
      );
    }
    const orgId = candidate?.organizationId || job?.organizationId;

    if (organizationId && orgId && orgId !== organizationId) {
      throw new AppForbiddenException(
        APP_ERROR_CODES.APPLICATION_INVALID_ORGANIZATION,
        "Access denied: application belongs to another organization.",
        { applicationId: dto.applicationId, organizationId },
      );
    }

    const id = crypto.randomUUID();
    const scorecardStr = this.scorecardService.serializeScorecard(
      dto.scorecard,
    );

    const parsedScheduledAt = new Date(dto.scheduledAt);
    if (isNaN(parsedScheduledAt.getTime())) {
      throw new AppBadRequestException(
        APP_ERROR_CODES.VALIDATION_ERROR,
        "Invalid scheduledAt timestamp.",
      );
    }
    if (parsedScheduledAt.getTime() <= Date.now()) {
      throw new AppBadRequestException(
        APP_ERROR_CODES.VALIDATION_ERROR,
        "Interview date and time must be in the future.",
      );
    }
    const scheduledInstant = toInstant(parsedScheduledAt);

    let stageUpdated = false;
    let previousStage = app.stage;

    const targetOrgId = orgId || app.organizationId || organizationId || "";

    const interviewer = dto.interviewerId
      ? await this.resolveInterviewer(dto.interviewerId, targetOrgId)
      : dto.interviewer;
    if (!interviewer?.trim()) {
      throw new AppBadRequestException(
        APP_ERROR_CODES.VALIDATION_ERROR,
        "Interviewer is required.",
      );
    }

    await runInTransaction(this.prisma, async (tx) => {
      if (typeof (tx as { $queryRaw?: unknown }).$queryRaw === "function") {
        await tx.$queryRaw`SELECT "id" FROM "application" WHERE "id" = ${app.id} AND "deletedAt" IS NULL FOR UPDATE`;
        if (app.candidateId) {
          await tx.$queryRaw`SELECT "id" FROM "candidate" WHERE "id" = ${app.candidateId} AND "deletedAt" IS NULL FOR SHARE`;
        }
        if (app.jobId) {
          await tx.$queryRaw`SELECT "id" FROM "job" WHERE "id" = ${app.jobId} AND "deletedAt" IS NULL FOR SHARE`;
        }
      }

      const freshApp = await tx.application.findFirst({
        where: {
          id: app.id,
          ...(targetOrgId ? { organizationId: targetOrgId } : {}),
          deletedAt: null,
        },
        select: {
          id: true,
          organizationId: true,
          candidateId: true,
          jobId: true,
          stage: true,
        },
      });
      if (!freshApp) {
        throw new AppNotFoundException(
          APP_ERROR_CODES.INTERVIEW_APP_NOT_FOUND,
          `Application with ID ${dto.applicationId} not found`,
          { applicationId: dto.applicationId, id: dto.applicationId },
        );
      }
      if (!isStageEligibleForInterview(freshApp.stage)) {
        throw new AppBadRequestException(
          APP_ERROR_CODES.VALIDATION_ERROR,
          "Cannot schedule an interview for an application in OFFER, HIRED, or REJECTED stage.",
        );
      }
      previousStage = freshApp.stage;

      const freshCandidate = freshApp.candidateId
        ? await tx.candidate.findFirst({
            where: {
              id: freshApp.candidateId,
              ...(targetOrgId ? { organizationId: targetOrgId } : {}),
              deletedAt: null,
            },
            select: { id: true },
          })
        : null;
      const freshJob = freshApp.jobId
        ? await tx.job.findFirst({
            where: {
              id: freshApp.jobId,
              ...(targetOrgId ? { organizationId: targetOrgId } : {}),
              deletedAt: null,
            },
            select: { id: true },
          })
        : null;
      if (
        (freshApp.candidateId && !freshCandidate) ||
        (freshApp.jobId && !freshJob)
      ) {
        throw new AppNotFoundException(
          APP_ERROR_CODES.APPLICATION_NOT_FOUND,
          "Cannot schedule an interview for a deleted candidate or job.",
          { applicationId: dto.applicationId },
        );
      }

      await tx.interview.create({
        data: {
          id,
          organizationId: targetOrgId,
          applicationId: dto.applicationId,
          scheduledAt: scheduledInstant,
          type: dto.type as InterviewType,
          format: (dto.format as InterviewFormat) || "MEET",
          linkOrLocation: dto.linkOrLocation || "",
          locationMapUrl:
            (dto.format || "MEET") === "OFFICE"
              ? dto.locationMapUrl?.trim() || null
              : null,
          interviewer,
          ...(dto.interviewerId ? { interviewerId: dto.interviewerId } : {}),
          round: dto.round || 1,
          scorecard: scorecardStr ? scorecardStr : Prisma.DbNull,
          notes: dto.notes || null,
          updatedAt: toInstant(),
        },
      });

      if (freshApp.stage === "APPLIED" || freshApp.stage === "SCREENING") {
        let interviewStage: { id: string } | null = null;
        if (orgId) {
          if (typeof (tx as { $queryRaw?: unknown }).$queryRaw === "function") {
            const lockedStages = await tx.$queryRaw<Array<{ id: string }>>(
              Prisma.sql`
                SELECT "id"
                FROM "pipeline_stage"
                WHERE "organizationId" = ${orgId}
                  AND "jobId" = ${freshApp.jobId}
                  AND "category" = 'INTERVIEW'
                ORDER BY "isDefault" DESC, "orderIndex" ASC, "createdAt" ASC
                LIMIT 1
                FOR SHARE
              `,
            );
            interviewStage = lockedStages[0] ?? null;
          } else if (
            typeof (
              tx as unknown as {
                pipelineStage?: {
                  findFirst?: (args: unknown) => Promise<{ id: string } | null>;
                };
              }
            ).pipelineStage?.findFirst === "function"
          ) {
            interviewStage = await (
              tx as unknown as {
                pipelineStage: {
                  findFirst: (args: unknown) => Promise<{ id: string } | null>;
                };
              }
            ).pipelineStage.findFirst({
              where: {
                organizationId: orgId,
                jobId: freshApp.jobId,
                category: "INTERVIEW",
              },
              select: { id: true },
            });
          }
        }
        const appUpdateRes = await tx.application.updateMany({
          where: {
            id: freshApp.id,
            ...(targetOrgId ? { organizationId: targetOrgId } : {}),
            deletedAt: null,
            stage: freshApp.stage,
          },
          data: {
            stage: "INTERVIEW",
            stageId: interviewStage?.id ?? null,
            version: { increment: 1 },
          },
        });
        if (!appUpdateRes || appUpdateRes.count !== 1) {
          throw new AppConflictException(
            APP_ERROR_CODES.APPLICATION_STAGE_CONFLICT,
            `Application stage conflict while scheduling interview. Current stage is no longer '${freshApp.stage}'.`,
          );
        }

        if (
          targetOrgId &&
          typeof (
            tx as unknown as {
              outboxEvent?: { create?: (args: unknown) => Promise<unknown> };
            }
          ).outboxEvent?.create === "function"
        ) {
          await (
            tx as unknown as {
              outboxEvent: { create: (args: unknown) => Promise<unknown> };
            }
          ).outboxEvent.create({
            data: {
              organizationId: targetOrgId,
              eventType: "APPLICATION_STAGE_CHANGED",
              aggregateType: "Application",
              aggregateId: freshApp.id,
              payload: {
                applicationId: freshApp.id,
                previousStage: freshApp.stage,
                nextStage: "INTERVIEW",
                stageId: interviewStage?.id ?? null,
              },
            },
          });
        }

        stageUpdated = true;
      }
    });

    const resolvedActor = await this.resolveActorIdentity(actorId, targetOrgId);

    if (stageUpdated && candidate && orgId) {
      await this.activitiesService.createActivity({
        organizationId: orgId,
        candidateId: candidate.id,
        applicationId: app.id,
        type: "STAGE_CHANGED",
        title: "Stage Changed",
        description: `Stage updated from ${previousStage} to INTERVIEW automatically upon scheduling interview round ${dto.round || 1}.`,
        actorId: resolvedActor.id,
        actorName: resolvedActor.name,
        actorRole: resolvedActor.role,
        metadata: {
          fromStage: previousStage,
          toStage: "INTERVIEW",
          interviewId: id,
          reason: "INTERVIEW_SCHEDULED",
        },
      });
      try {
        await this.auditLog?.logOrg(
          orgId,
          actorId ?? null,
          AUDIT_ACTIONS.APPLICATION_STAGE_CHANGED,
          AUDIT_RESOURCES.APPLICATION,
          {
            oldStage: previousStage,
            newStage: "INTERVIEW",
            reason: "INTERVIEW_SCHEDULED",
            interviewId: id,
          },
          undefined,
          {
            targetId: app.id,
            targetLabel: this.buildTargetLabel(
              candidate.displayName || candidate.email,
              job?.title,
            ),
            changes: [
              { field: "stage", before: previousStage, after: "INTERVIEW" },
            ],
          },
        );
      } catch {
        // Fail-open audit logging
      }
    }

    const createdInterview = await this.queryService.findOne(
      id,
      orgId || app.organizationId || organizationId,
    );

    // Record activity log & optionally send interview invitation email
    if (candidate && orgId) {
      const orgSettings = this.prisma.organization?.findFirst
        ? await this.prisma.organization.findFirst({
            where: { id: orgId },
            select: {
              name: true,
              timezone: true,
              dateFormat: true,
              timeFormat: true,
              nameDisplayOrder: true,
            },
          })
        : null;
      const orgOrder: NameDisplayOrder = resolveNameDisplayOrder(
        orgSettings?.nameDisplayOrder,
      );
      const resolvedCandidateName = formatCandidateDisplayName(
        candidate,
        orgOrder,
      );
      const formattedEmailDt = formatInterviewDateTimeInTimezone(
        scheduledInstant,
        orgSettings ?? undefined,
      );

      await this.activitiesService.createActivity({
        organizationId: orgId,
        candidateId: candidate.id,
        applicationId: app.id,
        type: "INTERVIEW_SCHEDULED",
        title: `Interview Scheduled (${dto.type})`,
        description: `Round ${dto.round || 1} interview on ${formattedEmailDt.date} at ${formattedEmailDt.time} with ${interviewer}`,
        actorId: resolvedActor.id,
        actorName: resolvedActor.name,
        actorRole: resolvedActor.role,
        metadata: {
          interviewId: id,
          scheduledAt: scheduledInstant.toISOString(),
          format: dto.format || "MEET",
          type: dto.type,
          interviewer,
          round: dto.round || 1,
        },
      });

      if (dto.sendInvitationEmail === true && candidate.email) {
        await this.dispatchInterviewScheduleEmail({
          interviewId: id,
          scheduledAt: scheduledInstant,
          round: dto.round || 1,
          sequence: 0,
          organizationId: orgId,
          orgName: orgSettings?.name || "Company",
          overrideTemplateId: dto.templateId,
          candidate: {
            email: candidate.email,
            phone: candidate.phone,
            id: candidate.id,
            displayName: resolvedCandidateName,
          },
          applicationId: app.id,
          job: {
            title: job?.title || "Vị trí tuyển dụng",
            department: job?.department || "",
            location: job?.location || "",
          },
          formattedDt: formattedEmailDt,
          format: dto.format,
          linkOrLocation: dto.linkOrLocation,
          locationMapUrl: dto.locationMapUrl,
          interviewer,
        });
      }
    }

    if (orgId) {
      await this.notifications?.publish(
        orgId,
        dto.interviewerId,
        "interviewScheduled",
        id,
      );
      this.eventsService?.emit({
        type: "INTERVIEWS_CHANGED",
        organizationId: orgId,
        data: { interviewId: id, applicationId: dto.applicationId },
      });
      this.eventsService?.emit({
        type: "APPLICATIONS_CHANGED",
        organizationId: orgId,
        data: { applicationId: dto.applicationId },
      });
      this.eventsService?.emit({
        type: "ACTIVITIES_CHANGED",
        organizationId: orgId,
        data: { candidateId: candidate?.id, applicationId: dto.applicationId },
      });
    }

    const logOrgId = orgId || app.organizationId || organizationId;
    if (logOrgId) {
      try {
        await this.auditLog?.logOrg(
          logOrgId,
          actorId ?? null,
          AUDIT_ACTIONS.INTERVIEW_SCHEDULED,
          AUDIT_RESOURCES.INTERVIEW,
          {
            applicationId: createdInterview.applicationId,
            type: createdInterview.type,
            format: createdInterview.format,
            scheduledAt: scheduledInstant.toISOString(),
            interviewer: createdInterview.interviewer,
          },
          undefined,
          {
            targetId: createdInterview.id,
            targetLabel: this.buildTargetLabel(
              createdInterview.candidateName,
              createdInterview.jobTitle || job?.title,
            ),
          },
        );
      } catch {
        // Fail-open audit logging
      }
    }

    return createdInterview;
  }

  async update(
    id: string,
    dto: Omit<UpdateInterviewSchema, "scorecard"> & {
      scorecard?: Record<string, unknown> | string;
    },
    tenantOrgId?: string | null,
    actor?: { id?: string; name?: string; role?: string },
  ) {
    const existing = await this.queryService.findOne(id, tenantOrgId);

    const beforeSnapshot = {
      scheduledAt: this.toIsoTimestamp(existing.scheduledAt),
      type: existing.type,
      format: existing.format,
      linkOrLocation: existing.linkOrLocation || null,
      locationMapUrl: existing.locationMapUrl || null,
      interviewerId: existing.interviewerId ?? null,
      interviewer: existing.interviewer,
      round: existing.round ?? 1,
      notes: existing.notes ?? null,
    };

    if (dto.scorecard !== undefined) {
      if (
        !existing.interviewerId ||
        !actor?.id ||
        existing.interviewerId !== actor.id
      ) {
        throw new AppForbiddenException(
          APP_ERROR_CODES.FORBIDDEN_READ_ONLY,
          "Only the assigned interviewer can submit or edit this scorecard.",
        );
      }
      if (isScorecardLockedStage(existing.application?.stage)) {
        throw new AppForbiddenException(
          APP_ERROR_CODES.FORBIDDEN_READ_ONLY,
          "Scorecard cannot be modified after the application has reached a final stage.",
        );
      }
    }

    const hasScheduleFields =
      dto.scheduledAt !== undefined ||
      dto.type !== undefined ||
      dto.format !== undefined ||
      dto.linkOrLocation !== undefined ||
      dto.locationMapUrl !== undefined ||
      dto.interviewer !== undefined ||
      dto.interviewerId !== undefined ||
      dto.round !== undefined ||
      dto.notes !== undefined ||
      dto.sendInvitationEmail !== undefined ||
      dto.templateId !== undefined;

    if (hasScheduleFields) {
      this.assertInterviewScheduleMutable(existing);
    }

    const updateData: InterviewUpdatePayload = {};
    if (dto.scheduledAt !== undefined) {
      const parsed = new Date(dto.scheduledAt);
      if (isNaN(parsed.getTime())) {
        throw new AppBadRequestException(
          APP_ERROR_CODES.VALIDATION_ERROR,
          "Invalid scheduledAt timestamp.",
        );
      }
      const existingTimeMs = Date.parse(existing.scheduledAt);
      if (
        (Number.isNaN(existingTimeMs) || parsed.getTime() !== existingTimeMs) &&
        parsed.getTime() <= Date.now()
      ) {
        throw new AppBadRequestException(
          APP_ERROR_CODES.VALIDATION_ERROR,
          "Interview date and time must be in the future.",
        );
      }
      updateData.scheduledAt = toInstant(parsed);
    }

    if (dto.type !== undefined) updateData.type = dto.type as InterviewType;
    if (dto.format !== undefined)
      updateData.format = dto.format as InterviewFormat;
    if (dto.linkOrLocation !== undefined)
      updateData.linkOrLocation = dto.linkOrLocation;
    const effectiveFormat = dto.format ?? existing.format;
    if (dto.format !== undefined && dto.format !== "OFFICE") {
      updateData.locationMapUrl = null;
    } else if (dto.locationMapUrl !== undefined) {
      updateData.locationMapUrl =
        effectiveFormat === "OFFICE"
          ? dto.locationMapUrl?.trim() || null
          : null;
    }
    if (dto.interviewerId) {
      updateData.interviewer = await this.resolveInterviewer(
        dto.interviewerId,
        existing.organizationId || tenantOrgId || "",
      );
      updateData.interviewerId = dto.interviewerId;
    } else if (!existing.interviewerId && dto.interviewer !== undefined) {
      updateData.interviewer = dto.interviewer;
    }
    if (dto.round !== undefined) updateData.round = dto.round;
    if (dto.notes !== undefined) updateData.notes = dto.notes.trim() || null;
    if (dto.scorecard !== undefined) {
      const mergedScorecard =
        this.scorecardService.mergeScorecardWithAuditHistory(
          existing.scorecard,
          dto.scorecard,
          actor,
        );
      const sc = this.scorecardService.serializeScorecard(mergedScorecard);
      updateData.scorecard = sc ? sc : Prisma.DbNull;
    }
    if (hasScheduleFields && dto.scorecard === undefined) {
      updateData.version = { increment: 1 };
    }
    updateData.updatedAt = toInstant();

    const effectiveOrgId =
      tenantOrgId ||
      existing.organizationId ||
      existing.application?.candidate?.organizationId ||
      undefined;

    await runInTransaction(this.prisma, async (tx) => {
      if (typeof (tx as { $queryRaw?: unknown }).$queryRaw === "function") {
        const lockedApps = await tx.$queryRaw<Array<{ id: string }>>(
          effectiveOrgId
            ? Prisma.sql`SELECT "id" FROM "application" WHERE "id" = ${existing.applicationId} AND "organizationId" = ${effectiveOrgId} AND "deletedAt" IS NULL FOR SHARE`
            : Prisma.sql`SELECT "id" FROM "application" WHERE "id" = ${existing.applicationId} AND "deletedAt" IS NULL FOR SHARE`,
        );
        if (Array.isArray(lockedApps) && lockedApps.length === 0) {
          throw new AppNotFoundException(
            APP_ERROR_CODES.INTERVIEW_NOT_FOUND,
            `Interview with ID ${id} not found`,
            { id },
          );
        }
      }
      const updatedRes = await tx.interview.updateMany({
        where: {
          id,
          ...(effectiveOrgId ? { organizationId: effectiveOrgId } : {}),
          deletedAt: null,
        },
        data: updateData,
      });
      if (updatedRes.count !== 1) {
        throw new AppNotFoundException(
          APP_ERROR_CODES.INTERVIEW_NOT_FOUND,
          `Interview with ID ${id} not found`,
          { id },
        );
      }
    });
    const updated = await this.queryService.findOne(id, tenantOrgId);

    const candidate = updated.application?.candidate;
    const actorDisplayName = actor?.name || updated.interviewer;
    const actorRole = actor?.role || "INTERVIEWER";
    if (candidate && candidate.organizationId) {
      const isScorecardUpdate = dto.scorecard !== undefined;
      const orgSettings = this.prisma.organization?.findFirst
        ? await this.prisma.organization.findFirst({
            where: { id: candidate.organizationId },
            select: {
              name: true,
              nameDisplayOrder: true,
              timezone: true,
              dateFormat: true,
              timeFormat: true,
            },
          })
        : null;
      const formattedUpdateDt = formatInterviewDateTimeInTimezone(
        updated.scheduledAt,
        orgSettings ?? undefined,
      );
      await this.activitiesService.createActivity({
        organizationId: candidate.organizationId,
        candidateId: candidate.id,
        applicationId: updated.applicationId,
        type: isScorecardUpdate ? "SCORECARD_SUBMITTED" : "INTERVIEW_UPDATED",
        title: isScorecardUpdate
          ? `Scorecard Submitted (${updated.type})`
          : `Interview Updated (${updated.type})`,
        description: isScorecardUpdate
          ? `Scorecard submitted by ${actorDisplayName}`
          : `Interview schedule updated to ${formattedUpdateDt.time} on ${formattedUpdateDt.date}`,
        actorId: actor?.id ?? null,
        actorName: actorDisplayName,
        actorRole,
        metadata: {
          interviewId: id,
          type: updated.type,
          interviewer: updated.interviewer,
          submittedBy: actorDisplayName,
          scheduledAt: updated.scheduledAt,
          changes: Object.keys(updateData),
        },
      });

      if (
        dto.sendInvitationEmail === true &&
        !isScorecardUpdate &&
        candidate.email
      ) {
        const updateOrgOrder: NameDisplayOrder = resolveNameDisplayOrder(
          orgSettings?.nameDisplayOrder,
        );
        const resolvedUpdateCandidateName = formatCandidateDisplayName(
          candidate,
          updateOrgOrder,
        );
        const updatedJob = updated.application?.job;
        const nextSequence = Math.max(
          1,
          ((updated as { version?: number }).version ??
            ((existing as { version?: number }).version ?? 1) + 1) - 1,
        );
        await this.dispatchInterviewScheduleEmail({
          interviewId: id,
          scheduledAt: updated.scheduledAt,
          round: updated.round ?? 1,
          sequence: nextSequence,
          organizationId: candidate.organizationId,
          orgName: orgSettings?.name || "Company",
          overrideTemplateId: dto.templateId,
          isReschedule: true,
          candidate: {
            id: candidate.id,
            email: candidate.email,
            phone: candidate.phone,
            displayName: resolvedUpdateCandidateName,
          },
          applicationId: updated.applicationId,
          job: {
            title: updatedJob?.title || "Vị trí tuyển dụng",
            department: updatedJob?.department || "",
            location: updatedJob?.location || "",
          },
          formattedDt: formattedUpdateDt,
          format: updated.format,
          linkOrLocation: updated.linkOrLocation,
          locationMapUrl: updated.locationMapUrl,
          interviewer: updated.interviewer,
        });
      }
    }

    const updateOrgId = candidate?.organizationId || tenantOrgId;
    if (updateOrgId) {
      const scheduleChanged =
        updated.interviewerId !== existing.interviewerId ||
        Date.parse(updated.scheduledAt) !== Date.parse(existing.scheduledAt) ||
        updated.format !== existing.format ||
        updated.linkOrLocation !== existing.linkOrLocation ||
        updated.type !== existing.type;
      if (scheduleChanged) {
        if (updated.interviewerId !== existing.interviewerId) {
          await this.notifications?.publish(
            updateOrgId,
            existing.interviewerId,
            "interviewCancelled",
            id,
            updated.updatedAt.toISOString(),
          );
        }
        await this.notifications?.publish(
          updateOrgId,
          updated.interviewerId,
          "interviewChanged",
          id,
          updated.updatedAt.toISOString(),
        );
      }

      this.eventsService?.emit({
        type: "INTERVIEWS_CHANGED",
        organizationId: updateOrgId,
        data: { interviewId: id, applicationId: updated.applicationId },
      });
      this.eventsService?.emit({
        type: "APPLICATIONS_CHANGED",
        organizationId: updateOrgId,
        data: { applicationId: updated.applicationId },
      });
      if (candidate) {
        this.eventsService?.emit({
          type: "ACTIVITIES_CHANGED",
          organizationId: updateOrgId,
          data: {
            candidateId: candidate.id,
            applicationId: updated.applicationId,
          },
        });
      }

      const afterSnapshot = {
        scheduledAt: this.toIsoTimestamp(updated.scheduledAt),
        type: updated.type,
        format: updated.format,
        linkOrLocation: updated.linkOrLocation || null,
        locationMapUrl: updated.locationMapUrl || null,
        interviewerId: updated.interviewerId ?? null,
        interviewer: updated.interviewer,
        round: updated.round ?? 1,
        notes: updated.notes ?? null,
      };
      const changes = computeAuditDiff(beforeSnapshot, afterSnapshot);
      const scorecardSubmitted = dto.scorecard !== undefined;
      let normalizedScorecard: Record<string, unknown> | null = null;
      if (scorecardSubmitted) {
        if (typeof dto.scorecard === "string") {
          try {
            const parsed = JSON.parse(dto.scorecard);
            normalizedScorecard =
              parsed && typeof parsed === "object"
                ? (parsed as Record<string, unknown>)
                : null;
          } catch {
            normalizedScorecard = null;
          }
        } else if (dto.scorecard && typeof dto.scorecard === "object") {
          normalizedScorecard = dto.scorecard as Record<string, unknown>;
        }
      }
      if (changes.length > 0 || scorecardSubmitted) {
        try {
          await this.auditLog?.logOrg(
            updateOrgId,
            actor?.id ?? null,
            scorecardSubmitted && changes.length === 0
              ? AUDIT_ACTIONS.INTERVIEW_SCORECARD_SUBMITTED
              : AUDIT_ACTIONS.INTERVIEW_UPDATED,
            AUDIT_RESOURCES.INTERVIEW,
            {
              applicationId: updated.applicationId,
              scorecardSubmitted,
              type: updated.type,
              interviewer: updated.interviewer,
              ...(scorecardSubmitted
                ? {
                    submittedBy: actorDisplayName,
                    recommendation:
                      typeof normalizedScorecard?.recommendation === "string"
                        ? normalizedScorecard.recommendation
                        : null,
                    rating:
                      typeof normalizedScorecard?.overallRating === "number"
                        ? normalizedScorecard.overallRating
                        : null,
                  }
                : {}),
            },
            undefined,
            {
              targetId: updated.id,
              targetLabel: this.buildTargetLabel(
                updated.candidateName,
                updated.jobTitle,
              ),
              changes: changes.length > 0 ? changes : null,
            },
          );
        } catch {
          // Fail-open audit logging
        }
      }
    }

    return updated;
  }

  async remove(
    id: string,
    tenantOrgId?: string | null,
    actorId?: string | null,
  ) {
    const existing = await this.queryService.findOne(id, tenantOrgId);
    this.assertInterviewScheduleMutable(existing);
    const orgId =
      existing.application?.candidate?.organizationId || tenantOrgId;
    const deletedSnapshot = await runInTransaction(this.prisma, async (tx) => {
      const removedRes = await tx.interview.updateMany({
        where: {
          id,
          ...(orgId ? { organizationId: orgId } : {}),
          deletedAt: null,
        },
        data: {
          deletedAt: toInstant(),
          deletedById: actorId ?? null,
          version: { increment: 1 },
        },
      });
      if (removedRes.count !== 1) {
        throw new AppNotFoundException(
          APP_ERROR_CODES.INTERVIEW_NOT_FOUND,
          `Interview with ID ${id} not found`,
          { id },
        );
      }
      return tx.interview.findFirst({
        where: {
          id,
          ...(orgId ? { organizationId: orgId } : {}),
        },
        select: {
          version: true,
          scheduledAt: true,
          round: true,
          format: true,
          linkOrLocation: true,
          locationMapUrl: true,
          interviewer: true,
          interviewerId: true,
        },
      });
    });
    if (orgId) {
      const effectiveScheduledAt =
        deletedSnapshot?.scheduledAt ?? existing.scheduledAt;
      const scheduledIso =
        (effectiveScheduledAt as unknown) instanceof Date
          ? (effectiveScheduledAt as unknown as Date).toISOString()
          : String(effectiveScheduledAt || "");
      const effectiveInterview = deletedSnapshot
        ? {
            ...existing,
            ...(deletedSnapshot.round !== undefined
              ? { round: deletedSnapshot.round }
              : {}),
            ...(deletedSnapshot.format !== undefined
              ? { format: deletedSnapshot.format }
              : {}),
            ...(deletedSnapshot.linkOrLocation !== undefined
              ? { linkOrLocation: deletedSnapshot.linkOrLocation }
              : {}),
            ...(deletedSnapshot.locationMapUrl !== undefined
              ? { locationMapUrl: deletedSnapshot.locationMapUrl }
              : {}),
            ...(deletedSnapshot.interviewer !== undefined
              ? { interviewer: deletedSnapshot.interviewer }
              : {}),
            ...(deletedSnapshot.interviewerId !== undefined
              ? { interviewerId: deletedSnapshot.interviewerId }
              : {}),
          }
        : existing;
      const cancellationSequence =
        deletedSnapshot?.version != null
          ? Math.max(1, deletedSnapshot.version - 1)
          : Math.max(1, (existing as { version?: number }).version ?? 1);
      const scheduledMs = Date.parse(scheduledIso);
      if (
        existing.application?.candidate?.email &&
        !Number.isNaN(scheduledMs) &&
        scheduledMs > Date.now()
      ) {
        await this.dispatchInterviewCancellationEmail({
          organizationId: orgId,
          interview: effectiveInterview,
          scheduledIso,
          sequence: cancellationSequence,
        });
      }
      await this.notifications?.publish(
        orgId,
        effectiveInterview.interviewerId,
        "interviewCancelled",
        `${id}|${existing.applicationId}|${scheduledIso}|${effectiveInterview.round ?? ""}`,
      );

      this.eventsService?.emit({
        type: "INTERVIEWS_CHANGED",
        organizationId: orgId,
        data: { interviewId: id, applicationId: existing.applicationId },
      });
      this.eventsService?.emit({
        type: "APPLICATIONS_CHANGED",
        organizationId: orgId,
        data: { applicationId: existing.applicationId },
      });

      if (existing.application?.candidate?.id && this.activitiesService) {
        try {
          const cancelActor = await this.resolveActorIdentity(actorId, orgId);
          await this.activitiesService.createActivity({
            organizationId: orgId,
            candidateId: existing.application.candidate.id,
            applicationId: existing.applicationId,
            type: "NOTE_ADDED",
            title: "Interview Canceled",
            description: `Interview round ${effectiveInterview.round ?? 1} was canceled.`,
            actorId: cancelActor.id,
            actorName: cancelActor.name,
            actorRole: cancelActor.role,
            metadata: {
              action: "INTERVIEW_CANCELED",
              subType: "INTERVIEW_CANCELED",
              interviewId: existing.id,
              round: effectiveInterview.round ?? 1,
              scheduledAt: scheduledIso,
              interviewer: effectiveInterview.interviewer,
            },
          });
          this.eventsService?.emit({
            type: "ACTIVITIES_CHANGED",
            organizationId: orgId,
            data: {
              candidateId: existing.application.candidate.id,
              applicationId: existing.applicationId,
            },
          });
        } catch {
          // Fail-open activity logging
        }
      }

      try {
        await this.auditLog?.logOrg(
          orgId,
          actorId ?? null,
          AUDIT_ACTIONS.INTERVIEW_CANCELED,
          AUDIT_RESOURCES.INTERVIEW,
          {
            applicationId: existing.applicationId,
            type: existing.type,
            scheduledAt: scheduledIso,
          },
          undefined,
          {
            targetId: existing.id,
            targetLabel: this.buildTargetLabel(
              existing.candidateName,
              existing.jobTitle,
            ),
          },
        );
      } catch {
        // Fail-open audit logging
      }
    }
    return { success: true, message: `Interview ${id} deleted successfully` };
  }

  async resendInvitation(
    id: string,
    dto: ResendInterviewInvitationSchema,
    tenantOrgId?: string | null,
    actor?: { id?: string; name?: string; role?: string },
  ): Promise<{ success: true; interviewId: string; templateId: string }> {
    const existing = await this.queryService.findOne(id, tenantOrgId);
    this.assertInterviewScheduleMutable(existing);
    const scheduledMs = Date.parse(existing.scheduledAt);
    if (!Number.isNaN(scheduledMs) && scheduledMs <= Date.now()) {
      throw new AppBadRequestException(
        APP_ERROR_CODES.VALIDATION_ERROR,
        "Cannot resend invitation for a past interview.",
      );
    }

    const candidate = existing.application?.candidate;
    const candidateEmail = candidate?.email?.trim();
    if (!candidate || !candidateEmail) {
      throw new AppBadRequestException(
        APP_ERROR_CODES.VALIDATION_ERROR,
        "Candidate has no email address.",
      );
    }

    const orgId =
      existing.organizationId || candidate.organizationId || tenantOrgId || "";
    const trimmedTemplateId = dto.templateId?.trim();
    const resolvedTemplate = trimmedTemplateId
      ? await this.emailService.resolveFlowTemplate?.(
          orgId,
          "INTERVIEW_SCHEDULED",
          trimmedTemplateId,
        )
      : ((await this.emailService.resolveFlowTemplate?.(
          orgId,
          "INTERVIEW_SCHEDULED",
        )) ??
        (await this.emailService.getTemplateByType?.(
          orgId,
          "INTERVIEW_INVITATION",
        )));

    if (
      !resolvedTemplate ||
      !resolvedTemplate.enabled ||
      resolvedTemplate.type !== "INTERVIEW_INVITATION"
    ) {
      throw new AppBadRequestException(
        APP_ERROR_CODES.VALIDATION_ERROR,
        trimmedTemplateId
          ? "Selected interview invitation template is unavailable."
          : "No active interview invitation template is available.",
      );
    }

    const orgSettings =
      orgId && this.prisma.organization?.findFirst
        ? await this.prisma.organization.findFirst({
            where: { id: orgId },
            select: {
              name: true,
              nameDisplayOrder: true,
              timezone: true,
              dateFormat: true,
              timeFormat: true,
            },
          })
        : null;
    const orgOrder: NameDisplayOrder = resolveNameDisplayOrder(
      orgSettings?.nameDisplayOrder,
    );
    const resolvedCandidateName = formatCandidateDisplayName(
      candidate,
      orgOrder,
    );
    const formattedDt = formatInterviewDateTimeInTimezone(
      existing.scheduledAt,
      orgSettings ?? undefined,
    );
    const job = existing.application?.job;
    const resendActor = await this.resolveActorIdentity(
      actor?.id,
      orgId,
      actor,
    );
    const sent = await this.dispatchInterviewScheduleEmail({
      interviewId: id,
      scheduledAt: existing.scheduledAt,
      round: existing.round ?? 1,
      sequence: Math.max(
        0,
        ((existing as { version?: number }).version ?? 1) - 1,
      ),
      organizationId: orgId,
      orgName: orgSettings?.name || "Company",
      overrideTemplateId: resolvedTemplate.id,
      isReschedule: false,
      bypassDedup: true,
      manualSender: resendActor.id
        ? {
            id: resendActor.id,
            name: resendActor.name,
            role: resendActor.role,
          }
        : undefined,
      candidate: {
        id: candidate.id,
        email: candidateEmail,
        phone: candidate.phone,
        displayName: resolvedCandidateName,
      },
      applicationId: existing.applicationId,
      job: {
        title: job?.title || existing.jobTitle || "Open Position",
        department: job?.department || "",
        location: job?.location || "",
      },
      formattedDt,
      format: existing.format,
      linkOrLocation: existing.linkOrLocation,
      locationMapUrl: existing.locationMapUrl,
      interviewer: existing.interviewer,
    });
    if (!sent) {
      throw new AppBadRequestException(
        APP_ERROR_CODES.VALIDATION_ERROR,
        "Unable to dispatch interview invitation email.",
      );
    }

    // dispatchInterviewScheduleEmail already creates the authoritative EMAIL_SENT ActivityLog with subject & recipient details.
    try {
      await this.auditLog?.logOrg(
        orgId,
        actor?.id ?? null,
        AUDIT_ACTIONS.INTERVIEW_INVITATION_RESENT,
        AUDIT_RESOURCES.INTERVIEW,
        {
          interviewId: id,
          applicationId: existing.applicationId,
          templateId: resolvedTemplate.id,
          templateName: resolvedTemplate.name,
        },
        undefined,
        {
          targetId: existing.id,
          targetLabel: this.buildTargetLabel(
            resolvedCandidateName,
            job?.title || existing.jobTitle,
          ),
        },
      );
    } catch {
      // Fail-open audit logging
    }

    return {
      success: true,
      interviewId: id,
      templateId: resolvedTemplate.id,
    };
  }

  private async resolveOrgOrganizerEmail(
    organizationId: string,
  ): Promise<string | undefined> {
    if (typeof this.emailService.getRawSettings !== "function") {
      return undefined;
    }
    try {
      const settings = await this.emailService.getRawSettings(organizationId);
      const fromEmail = settings?.fromEmail?.trim();
      return fromEmail || undefined;
    } catch {
      return undefined;
    }
  }

  private buildInterviewCalendarAttachment(params: {
    interviewId: string;
    method: IcsMethod;
    sequence: number;
    startAt: Date | string;
    orgName: string;
    organizerEmail?: string;
    candidateName: string;
    candidateEmail: string;
    jobTitle: string;
    round: number;
    format?: string | null;
    location: string;
    locationMapUrl?: string | null;
    interviewer: string;
  }) {
    const formatLabel = formatInterviewFormatLabel(params.format);
    const isCancel = params.method === "CANCEL";
    const summaryPrefix = isCancel ? "[Canceled] " : "";
    const descriptionLines = isCancel
      ? [`Position: ${params.jobTitle}`, `Round: ${params.round}`]
      : [
          `Position: ${params.jobTitle}`,
          `Round: ${params.round}`,
          `Format: ${formatLabel}`,
          `Interviewer: ${params.interviewer}`,
          ...(params.location ? [`Location/Link: ${params.location}`] : []),
          ...(params.locationMapUrl ? [`Map: ${params.locationMapUrl}`] : []),
        ];

    return buildInterviewIcsAttachment({
      interviewId: params.interviewId,
      method: params.method,
      sequence: params.sequence,
      startAt: params.startAt,
      summary: `${summaryPrefix}Interview: ${params.jobTitle} — ${params.orgName}`,
      description: descriptionLines.join("\n"),
      location: isCancel ? undefined : params.location || undefined,
      organizerName: params.orgName,
      organizerEmail: params.organizerEmail,
      attendeeName: params.candidateName,
      attendeeEmail: params.candidateEmail,
    });
  }

  private async dispatchInterviewCancellationEmail(params: {
    organizationId: string;
    interview: Awaited<ReturnType<InterviewsQueryService["findOne"]>>;
    scheduledIso: string;
    sequence: number;
  }): Promise<void> {
    try {
      const activeFlow = await this.emailService.resolveFlowTemplate?.(
        params.organizationId,
        "INTERVIEW_SCHEDULED",
      );
      if (!activeFlow || !activeFlow.enabled) {
        return;
      }

      const candidate = params.interview.application?.candidate;
      const candidateEmail = candidate?.email?.trim();
      if (!candidate || !candidateEmail) {
        return;
      }

      const orgSettings = this.prisma.organization?.findFirst
        ? await this.prisma.organization.findFirst({
            where: { id: params.organizationId },
            select: {
              name: true,
              defaultLanguage: true,
              nameDisplayOrder: true,
              timezone: true,
              dateFormat: true,
              timeFormat: true,
            },
          })
        : null;
      const orgName = orgSettings?.name || "Company";
      const isVi = orgSettings?.defaultLanguage === "vi";
      const orgOrder: NameDisplayOrder = resolveNameDisplayOrder(
        orgSettings?.nameDisplayOrder,
      );
      const candidateName = formatCandidateDisplayName(candidate, orgOrder);
      const job = params.interview.application?.job;
      const jobTitle =
        job?.title || params.interview.jobTitle || "Open Position";
      const formattedDt = formatInterviewDateTimeInTimezone(
        params.scheduledIso,
        orgSettings ?? undefined,
      );
      const resolvedLocation =
        params.interview.linkOrLocation?.trim() ||
        (params.interview.format === "OFFICE" ? job?.location || "" : "");
      const organizerEmail = await this.resolveOrgOrganizerEmail(
        params.organizationId,
      );
      const cancelAttachment = this.buildInterviewCalendarAttachment({
        interviewId: params.interview.id,
        method: "CANCEL",
        sequence: params.sequence,
        startAt: params.scheduledIso,
        orgName,
        organizerEmail,
        candidateName,
        candidateEmail,
        jobTitle,
        round: params.interview.round ?? 1,
        format: params.interview.format,
        location: resolvedLocation,
        locationMapUrl:
          params.interview.format === "OFFICE"
            ? params.interview.locationMapUrl?.trim() || null
            : null,
        interviewer: params.interview.interviewer,
      });

      const subject = isVi
        ? `[Đã hủy] Lịch phỏng vấn vị trí ${jobTitle} — ${orgName}`
        : `[Canceled] Interview for ${jobTitle} — ${orgName}`;
      const safeCandidateName = escapeHtml(candidateName);
      const safeJobTitle = escapeHtml(jobTitle);
      const body = isVi
        ? `<p>Chào ${safeCandidateName},</p><p>Buổi phỏng vấn vòng ${params.interview.round ?? 1} cho vị trí <strong>${safeJobTitle}</strong> vào lúc <strong>${formattedDt.time}</strong> ngày <strong>${formattedDt.date}</strong> đã được hủy.</p><p>Tệp lịch đính kèm (.ics) sẽ tự động cập nhật trên lịch của bạn.</p>`
        : `<p>Hi ${safeCandidateName},</p><p>Your round ${params.interview.round ?? 1} interview for <strong>${safeJobTitle}</strong> scheduled for <strong>${formattedDt.date}</strong> at <strong>${formattedDt.time}</strong> has been canceled.</p><p>The attached calendar update (.ics) will remove this event from your calendar.</p>`;

      await this.emailService.sendEmail(
        {
          to: candidateEmail,
          recipientName: candidateName,
          subject,
          body,
          templateType: "INTERVIEW_INVITATION",
          candidateId: candidate.id,
          applicationId: params.interview.applicationId,
          isAutomated: true,
          bypassDedup: true,
        },
        params.organizationId,
        { name: params.interview.interviewer },
        undefined,
        { attachments: [cancelAttachment] },
      );
    } catch (emailErr) {
      this.logger.warn(
        `Failed to send interview cancellation email: ${emailErr instanceof Error ? emailErr.message : String(emailErr)}`,
      );
    }
  }

  private async dispatchInterviewScheduleEmail(params: {
    interviewId: string;
    scheduledAt: Date | string;
    round: number;
    sequence: number;
    organizationId: string;
    orgName: string;
    overrideTemplateId?: string;
    isReschedule?: boolean;
    bypassDedup?: boolean;
    candidate: {
      id: string;
      email: string;
      phone?: string | null;
      displayName: string;
    };
    applicationId: string;
    job: {
      title: string;
      department: string;
      location: string;
    };
    formattedDt: { date: string; time: string };
    format?: string | null;
    linkOrLocation?: string | null;
    locationMapUrl?: string | null;
    interviewer: string;
    manualSender?: { id: string; name: string; role?: string };
  }): Promise<boolean> {
    try {
      const resolvedLocation =
        params.linkOrLocation?.trim() ||
        (params.format === "OFFICE" ? params.job.location : "");
      const resolvedMapUrl =
        params.format === "OFFICE"
          ? params.locationMapUrl?.trim() || null
          : null;
      const organizerEmail = await this.resolveOrgOrganizerEmail(
        params.organizationId,
      );
      const calendarAttachment = this.buildInterviewCalendarAttachment({
        interviewId: params.interviewId,
        method: "REQUEST",
        sequence: params.sequence,
        startAt: params.scheduledAt,
        orgName: params.orgName,
        organizerEmail,
        candidateName: params.candidate.displayName,
        candidateEmail: params.candidate.email,
        jobTitle: params.job.title,
        round: params.round,
        format: params.format,
        location: resolvedLocation,
        locationMapUrl: resolvedMapUrl,
        interviewer: params.interviewer,
      });

      return await dispatchFlowEmailWithFallback(this.emailService, {
        organizationId: params.organizationId,
        flowKey: "INTERVIEW_SCHEDULED",
        legacyType: "INTERVIEW_INVITATION",
        overrideTemplateId: params.overrideTemplateId,
        ...(params.isReschedule || params.bypassDedup
          ? { bypassDedup: true }
          : {}),
        ...(params.isReschedule
          ? { subjectPrefix: INTERVIEW_RESCHEDULED_SUBJECT_PREFIX }
          : {}),
        to: params.candidate.email,
        recipientName: params.candidate.displayName,
        candidateId: params.candidate.id,
        applicationId: params.applicationId,
        senderUser: params.manualSender ?? { name: params.interviewer },
        ...(params.manualSender ? { isAutomated: false } : {}),
        attachments: [calendarAttachment],
        buildVariables: () =>
          buildDynamicEmailContext({
            candidate: {
              name: params.candidate.displayName,
              email: params.candidate.email,
              phone: params.candidate.phone,
            },
            job: params.job,
            organization: { name: params.orgName },
            interview: {
              date: params.formattedDt.date,
              time: params.formattedDt.time,
              format: formatInterviewFormatLabel(params.format),
              linkOrLocation: resolvedLocation,
              locationMapUrl: resolvedMapUrl,
              interviewer: params.interviewer,
            },
            sender: { name: params.interviewer },
          }),
      });
    } catch (emailErr) {
      this.logger.warn(
        `Failed to send auto interview invitation email: ${emailErr instanceof Error ? emailErr.message : String(emailErr)}`,
      );
      return false;
    }
  }
}
