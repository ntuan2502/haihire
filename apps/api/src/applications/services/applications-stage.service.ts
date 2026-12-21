import { Inject, Injectable, Logger, Optional } from "@nestjs/common";
import {
  APP_ERROR_CODES,
  AUDIT_ACTIONS,
  AUDIT_RESOURCES,
  type AuditChangeEntry,
  type EmailFlowKey,
  type EmailTemplateType,
  formatCandidateDisplayName,
  formatSalaryRangeDisplay,
  hasPermission,
  resolveNameDisplayOrder,
  type Role,
  type SalaryPeriod,
  type UpdateApplicationStageSchema,
  VALID_APPLICATION_STAGE_TRANSITIONS,
} from "@haihire/shared";
import {
  AppBadRequestException,
  AppConflictException,
} from "../../common/app-exception";
import { PrismaService, runInTransaction } from "../../prisma/prisma.service";
import { ActivitiesService } from "../../activities/activities.service";
import {
  dispatchFlowEmailWithFallback,
  EmailService,
} from "../../email/email.service";
import { buildDynamicEmailContext } from "../../email/variable-registry";
import { EventsService } from "../../events/events.service";
import { PermissionResolverService } from "../../auth/permission-resolver.service";
import { ApplicationsQueryService } from "./applications-query.service";
import { OrganizationsAuditLogService } from "../../organizations/services/organizations-audit-log.service";

@Injectable()
export class ApplicationsStageService {
  private readonly logger = new Logger(ApplicationsStageService.name);
  private readonly query: ApplicationsQueryService;

  constructor(
    @Inject(PrismaService)
    private readonly prisma: PrismaService,
    @Inject(ActivitiesService)
    private readonly activitiesService: ActivitiesService,
    @Inject(EmailService)
    private readonly emailService: EmailService,
    @Optional()
    @Inject(ApplicationsQueryService)
    queryService?: ApplicationsQueryService,
    @Optional()
    @Inject(EventsService)
    private readonly eventsService?: EventsService,
    @Optional()
    @Inject(PermissionResolverService)
    private readonly permissionResolver?: PermissionResolverService,
    @Optional()
    @Inject(OrganizationsAuditLogService)
    private readonly auditLog?: OrganizationsAuditLogService,
  ) {
    this.query =
      queryService || new ApplicationsQueryService(prisma, activitiesService);
  }

  async updateStage(
    id: string,
    dto: UpdateApplicationStageSchema,
    tenantOrgId?: string | null,
    currentUser?: {
      id?: string;
      name?: string;
      role?: string;
      isOwner?: boolean;
    } | null,
  ) {
    const existing = await this.query.findOne(id, tenantOrgId);
    const oldStage = existing.stage;
    const effectiveOrgId = tenantOrgId || existing.organizationId;

    const targetPipelineStage = dto.stageId
      ? await this.prisma.pipelineStage.findFirst({
          where: {
            id: dto.stageId,
            organizationId: effectiveOrgId,
            jobId: existing.jobId,
          },
        })
      : null;

    if (dto.stageId && !targetPipelineStage) {
      throw new AppBadRequestException(
        APP_ERROR_CODES.VALIDATION_ERROR,
        "Target pipeline stage does not belong to this job or organization.",
        { stageId: dto.stageId, jobId: existing.jobId },
      );
    }

    const nextStage = targetPipelineStage?.category ?? dto.stage;
    if (!nextStage) {
      throw new AppBadRequestException(
        APP_ERROR_CODES.VALIDATION_ERROR,
        "Target stage or stageId is required.",
      );
    }

    // Validate state transition
    if (nextStage !== oldStage) {
      const allowedNextStages =
        (
          VALID_APPLICATION_STAGE_TRANSITIONS as Record<
            string,
            readonly string[]
          >
        )[oldStage] || [];
      if (!allowedNextStages.includes(nextStage)) {
        throw new AppBadRequestException(
          APP_ERROR_CODES.APPLICATION_INVALID_STAGE_TRANSITION,
          `Cannot transition application stage from '${oldStage}' to '${nextStage}'. Valid transitions from '${oldStage}' are: ${allowedNextStages.join(", ") || "none (terminal stage)"}.`,
          { currentStage: oldStage, targetStage: nextStage },
        );
      }
    }

    const isRejecting = nextStage === "REJECTED";
    const isReopeningFromRejected =
      oldStage === "REJECTED" && nextStage !== "REJECTED";
    const trimmedReason =
      typeof dto.rejectionReason === "string"
        ? dto.rejectionReason.trim()
        : undefined;

    let resolvedPipelineStage = targetPipelineStage;
    if (
      !resolvedPipelineStage &&
      typeof (
        this.prisma as unknown as {
          pipelineStage?: {
            findFirst?: (
              args: unknown,
            ) => Promise<{ id: string; name?: string } | null>;
          };
        }
      ).pipelineStage?.findFirst === "function"
    ) {
      resolvedPipelineStage = await this.prisma.pipelineStage.findFirst({
        where: {
          organizationId: effectiveOrgId,
          jobId: existing.jobId,
          category: nextStage,
        },
      });
    }

    const updateResult = await runInTransaction(this.prisma, async (tx) => {
      const res = await tx.application.updateMany({
        where: {
          id,
          stage: oldStage,
          deletedAt: null,
          ...(dto.version !== undefined ? { version: dto.version } : {}),
          ...(tenantOrgId && existing.organizationId
            ? { organizationId: tenantOrgId }
            : {}),
        },
        data: {
          stage: nextStage,
          ...(resolvedPipelineStage
            ? { stageId: resolvedPipelineStage.id }
            : {}),
          version: { increment: 1 },
          ...(dto.orderIndex !== undefined
            ? { orderIndex: dto.orderIndex }
            : {}),
          ...(isRejecting
            ? {
                rejectionReason: trimmedReason || null,
                rejectedAt: new Date(),
              }
            : {}),
          ...(isReopeningFromRejected
            ? {
                rejectionReason: null,
                rejectedAt: null,
              }
            : {}),
        },
      });

      if (!res || res.count === 0) {
        return res;
      }

      if (
        effectiveOrgId &&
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
            organizationId: effectiveOrgId,
            eventType: "APPLICATION_STAGE_CHANGED",
            aggregateType: "Application",
            aggregateId: id,
            payload: {
              applicationId: id,
              previousStage: oldStage,
              nextStage,
              stageId: resolvedPipelineStage?.id ?? null,
            },
          },
        });
      }

      return res;
    });

    if (!updateResult || updateResult.count === 0) {
      throw new AppConflictException(
        APP_ERROR_CODES.APPLICATION_STAGE_CONFLICT,
        `Application stage conflict: the application has been modified by another request. Current stage is no longer '${oldStage}'.`,
        { currentStage: oldStage, targetStage: nextStage },
      );
    }

    const updated = await this.query.findOne(id, tenantOrgId);

    // Record activity log
    const orgId =
      updated.job?.organizationId || updated.candidate?.organizationId;
    const isOffering = nextStage === "OFFER";
    const stageCategoryChanged = oldStage !== nextStage;
    const subStageChanged = Boolean(
      resolvedPipelineStage &&
      resolvedPipelineStage.id !==
        (existing as { stageId?: string | null }).stageId,
    );
    const didStageActuallyChange = stageCategoryChanged || subStageChanged;
    const prevStageId =
      (existing as { stageId?: string | null }).stageId ?? null;
    if (orgId && updated.candidate) {
      const callerCanSendEmail =
        !currentUser?.role ||
        currentUser.isOwner ||
        currentUser.role === "ADMIN" ||
        (this.permissionResolver
          ? await this.permissionResolver.resolvePermission(
              orgId,
              currentUser.role as Role,
              "email:send",
            )
          : hasPermission(currentUser.role as Role, "email:send"));
      const shouldSendRejectionEmail =
        callerCanSendEmail && isRejecting && dto.sendRejectionEmail === true;
      const shouldSendOfferEmail =
        callerCanSendEmail && isOffering && dto.sendOfferEmail === true;

      if (didStageActuallyChange) {
        const descriptionParts = [
          `Application moved from ${oldStage} to ${resolvedPipelineStage?.name || nextStage} for position ${updated.job?.title || ""}`,
        ];
        if (isRejecting && trimmedReason) {
          descriptionParts.push(`Reason: ${trimmedReason}`);
        }

        await this.activitiesService.createActivity({
          organizationId: orgId,
          candidateId: updated.candidate.id,
          applicationId: updated.id,
          type: "STAGE_CHANGED",
          title: `Stage Changed: ${oldStage} → ${resolvedPipelineStage?.name || nextStage}`,
          description: descriptionParts.join(" — "),
          actorId: currentUser?.id,
          actorName: currentUser?.name || "HR Team",
          actorRole: currentUser?.role || "ADMIN",
          metadata: {
            fromStage: oldStage,
            toStage: nextStage,
            stageId: resolvedPipelineStage?.id,
            stageName: resolvedPipelineStage?.name,
            reopened: isReopeningFromRejected || undefined,
            rejectionReason:
              isRejecting && trimmedReason ? trimmedReason : undefined,
            sendRejectionEmail: isRejecting
              ? shouldSendRejectionEmail
              : undefined,
            sendOfferEmail: isOffering ? shouldSendOfferEmail : undefined,
            emailTemplateId: dto.emailTemplateId || undefined,
            jobTitle: updated.job?.title || "",
            actorName: currentUser?.name || "HR Team",
            actorRole: currentUser?.role || "ADMIN",
          },
        });
      }

      if (shouldSendRejectionEmail && updated.candidate.email) {
        await this.dispatchStageEmail({
          orgId,
          flowKey: "APPLICATION_REJECTED",
          legacyType: "REJECTION",
          overrideTemplateId: dto.emailTemplateId,
          updated,
          currentUser,
        });
      } else if (shouldSendOfferEmail && updated.candidate.email) {
        await this.dispatchStageEmail({
          orgId,
          flowKey: "APPLICATION_OFFER",
          legacyType: "OFFER",
          overrideTemplateId: dto.emailTemplateId,
          updated,
          currentUser,
        });
      }
    }

    if (orgId) {
      this.eventsService?.emit({
        type: "APPLICATIONS_CHANGED",
        organizationId: orgId,
        data: { applicationId: updated.id, stage: updated.stage },
      });
      this.eventsService?.emit({
        type: "JOBS_CHANGED",
        organizationId: orgId,
        data: { jobId: updated.jobId },
      });
      this.eventsService?.emit({
        type: "SOURCING_CHANGED",
        organizationId: orgId,
        data: { applicationId: updated.id },
      });
      if (didStageActuallyChange) {
        this.eventsService?.emit({
          type: "ACTIVITIES_CHANGED",
          organizationId: orgId,
          data: {
            candidateId: updated.candidate?.id,
            applicationId: updated.id,
          },
        });
      }

      if (didStageActuallyChange) {
        const changes: AuditChangeEntry[] = [];
        if (stageCategoryChanged) {
          changes.push({
            field: "stage",
            before: oldStage,
            after: nextStage,
          });
        }
        if (subStageChanged && resolvedPipelineStage) {
          const prevStageRecord =
            prevStageId &&
            typeof this.prisma.pipelineStage?.findFirst === "function"
              ? await this.prisma.pipelineStage.findFirst({
                  where: { id: prevStageId, organizationId: orgId },
                  select: { name: true },
                })
              : null;
          changes.push({
            field: "stageName",
            before: prevStageRecord?.name ?? oldStage,
            after: resolvedPipelineStage.name,
          });
        }
        const beforeReason =
          (existing as { rejectionReason?: string | null }).rejectionReason ??
          null;
        const afterReason =
          (updated as { rejectionReason?: string | null }).rejectionReason ??
          null;
        if (beforeReason !== afterReason) {
          changes.push({
            field: "rejectionReason",
            before: beforeReason,
            after: afterReason,
          });
        }
        const candidateLabel =
          updated.candidateName || updated.candidate?.name || "Candidate";
        const jobLabel = updated.job?.title || "Job";
        try {
          await this.auditLog?.logOrg(
            orgId,
            currentUser?.id ?? null,
            AUDIT_ACTIONS.APPLICATION_STAGE_CHANGED,
            AUDIT_RESOURCES.APPLICATION,
            {
              oldStage,
              newStage: nextStage,
              jobTitle: jobLabel,
              candidateName: candidateLabel,
            },
            undefined,
            {
              targetId: updated.id,
              targetLabel: `${candidateLabel} — ${jobLabel}`,
              changes,
            },
          );
        } catch {
          // Fail-open audit logging
        }
      }
    }

    return updated;
  }

  private async dispatchStageEmail(params: {
    orgId: string;
    flowKey: EmailFlowKey;
    legacyType: EmailTemplateType;
    overrideTemplateId?: string;
    updated: Awaited<ReturnType<ApplicationsQueryService["findOne"]>>;
    currentUser?: { id?: string; name?: string; role?: string } | null;
  }): Promise<void> {
    const {
      orgId,
      flowKey,
      legacyType,
      overrideTemplateId,
      updated,
      currentUser,
    } = params;
    const candidate = updated.candidate;
    if (!candidate?.email) {
      return;
    }

    try {
      const org = await this.prisma.organization.findFirst({
        where: { id: orgId, deletedAt: null },
        select: { name: true, nameDisplayOrder: true },
      });
      if (!org) {
        return;
      }
      const orgName = org.name || "Company";
      const orgOrder = resolveNameDisplayOrder(org.nameDisplayOrder);
      const resolvedCandidateName = formatCandidateDisplayName(
        candidate,
        orgOrder,
      );
      const senderContext = currentUser?.name
        ? { name: currentUser.name }
        : undefined;
      const senderUser =
        currentUser?.id || currentUser?.name
          ? { id: currentUser.id, name: currentUser.name }
          : undefined;

      const jobMeta = updated.job as
        | {
            salaryRange?: string | null;
            salaryMin?: number | null;
            salaryMax?: number | null;
            salaryCurrency?: string | null;
            salaryPeriod?: SalaryPeriod | null;
            salaryNegotiable?: boolean | null;
          }
        | null
        | undefined;
      const jobSalaryRange = formatSalaryRangeDisplay(jobMeta?.salaryRange, {
        salaryMin: jobMeta?.salaryMin,
        salaryMax: jobMeta?.salaryMax,
        salaryCurrency: jobMeta?.salaryCurrency,
        salaryPeriod: jobMeta?.salaryPeriod,
        salaryNegotiable: jobMeta?.salaryNegotiable,
      });

      await dispatchFlowEmailWithFallback(this.emailService, {
        organizationId: orgId,
        flowKey,
        legacyType,
        overrideTemplateId,
        to: candidate.email,
        recipientName: resolvedCandidateName,
        candidateId: candidate.id,
        applicationId: updated.id,
        senderUser,
        buildVariables: () =>
          buildDynamicEmailContext({
            candidate: {
              name: resolvedCandidateName,
              email: candidate.email,
              phone: candidate.phone,
            },
            job: {
              title: updated.job?.title || "Vị trí tuyển dụng",
              department: updated.job?.department || "",
              location: updated.job?.location || "",
              salaryRange: jobSalaryRange || undefined,
            },
            organization: { name: orgName },
            sender: senderContext,
            custom: jobSalaryRange ? { salary: jobSalaryRange } : undefined,
          }),
      });
    } catch (emailErr) {
      this.logger.warn(
        `Failed to send ${flowKey} email: ${emailErr instanceof Error ? emailErr.message : String(emailErr)}`,
      );
    }
  }
}
