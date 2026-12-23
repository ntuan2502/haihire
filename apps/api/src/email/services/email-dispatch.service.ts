import { queryEmailLogs } from "./email-log-query";
import { Inject, Injectable, Optional } from "@nestjs/common";
import crypto from "node:crypto";
import { InjectQueue } from "@nestjs/bullmq";
import { Queue } from "bullmq";
import {
  APP_ERROR_CODES,
  AUDIT_ACTIONS,
  AUDIT_RESOURCES,
  type EmailTemplateType,
  applyInterviewMapHref,
  htmlToPlainText,
  interpolateEmail as interpolate,
  interpolateEmailSubject,
  redactSensitiveEmailHtml,
  renderEmailDocument,
  renderOrganizationTestEmail,
} from "@haihire/shared";
import { AppNotFoundException } from "../../common/app-exception";
import { PrismaService } from "../../prisma/prisma.service";
import { ActivitiesService } from "../../activities/activities.service";
import { EmailSettingsService } from "./email-settings.service";
import { SendEmailDto, SendTestEmailDto } from "../dto/send-email.dto";
import { EmailTransporterFactory } from "../transporters/transporter.factory";
import type { EmailAttachment } from "../transporters/transporter.interface";
import { toInstant } from "../../common/date.util";
import { env } from "../../config/env";
import type { GetLogsOptions } from "./email-system.service";
import { EventsService } from "../../events/events.service";
import { OrganizationsAuditLogService } from "../../organizations/services/organizations-audit-log.service";

export interface SendEmailInternalOptions {
  attachments?: EmailAttachment[];
}

@Injectable()
export class EmailDispatchService {
  constructor(
    @Inject(PrismaService)
    private readonly prisma: PrismaService,
    @Inject(ActivitiesService)
    private readonly activitiesService: ActivitiesService,
    @Inject(EmailSettingsService)
    private readonly settingsService: EmailSettingsService,
    @Optional()
    @InjectQueue("email-queue")
    private readonly emailQueue?: Queue,
    @Optional()
    @Inject(EventsService)
    private readonly eventsService?: EventsService,
    @Optional()
    @Inject(OrganizationsAuditLogService)
    private readonly auditLog?: OrganizationsAuditLogService,
  ) {}

  private async verifyTargetEntities(
    dto: SendEmailDto,
    organizationId: string,
  ): Promise<void> {
    if (
      dto.candidateId &&
      typeof this.prisma.candidate?.findFirst === "function"
    ) {
      const candidate = await this.prisma.candidate.findFirst({
        where: { id: dto.candidateId, organizationId, deletedAt: null },
        select: { id: true },
      });
      if (!candidate) {
        throw new AppNotFoundException(
          APP_ERROR_CODES.CANDIDATE_NOT_FOUND,
          "Candidate not found in organization",
          { candidateId: dto.candidateId },
        );
      }
    }
    if (
      dto.applicationId &&
      typeof this.prisma.application?.findFirst === "function"
    ) {
      const application = await this.prisma.application.findFirst({
        where: {
          id: dto.applicationId,
          organizationId,
          deletedAt: null,
          ...(dto.candidateId ? { candidateId: dto.candidateId } : {}),
        },
        select: { id: true },
      });
      if (!application) {
        throw new AppNotFoundException(
          APP_ERROR_CODES.APPLICATION_NOT_FOUND,
          "Application not found in organization",
          { applicationId: dto.applicationId },
        );
      }
    }
  }

  async sendEmail(
    dto: SendEmailDto,
    organizationId?: string,
    senderUser?: { id?: string; name?: string; email?: string; role?: string },
    userOrgId?: string | null,
    options?: SendEmailInternalOptions,
  ) {
    const targetOrgId = this.settingsService.resolveOrgId(
      userOrgId,
      organizationId,
      true,
    )!;
    await this.verifyTargetEntities(dto, targetOrgId);
    const attachments = options?.attachments?.length
      ? options.attachments
      : undefined;
    if (this.emailQueue) {
      await this.settingsService.requireDeliverySettings(targetOrgId);
      try {
        const candidateKey = dto.candidateId || dto.to.toLowerCase();
        const appKey = dto.applicationId || "general";
        const templateKey = dto.templateId || dto.templateType || "custom";
        const timeBucket = Math.floor(Date.now() / (5 * 60 * 1000));
        const attachmentKey = attachments
          ? attachments.map((a) => `${a.filename}:${a.method ?? ""}`).join(",")
          : null;
        const deterministicJobId = `email-${crypto
          .createHash("sha256")
          .update(
            JSON.stringify([
              targetOrgId,
              templateKey,
              candidateKey,
              appKey,
              dto.subject,
              dto.body,
              dto.variables || null,
              attachmentKey,
              timeBucket,
            ]),
          )
          .digest("hex")}`;

        const job = await this.emailQueue.add(
          "send-email",
          {
            dto,
            organizationId: targetOrgId,
            senderUser,
            ...(attachments ? { attachments } : {}),
          },
          {
            ...(dto.bypassDedup ? {} : { jobId: deterministicJobId }),
            attempts: 3,
            backoff: {
              type: "exponential",
              delay: 1000,
            },
            removeOnComplete: true,
            removeOnFail: true,
          },
        );
        return {
          id: job.id,
          status: "QUEUED",
          message: "Email queued for delivery",
        };
      } catch (_queueErr) {
        // Fallback gracefully to synchronous delivery if queue dispatch fails
        return this.executeSendEmail(dto, targetOrgId, senderUser, options);
      }
    }
    return this.executeSendEmail(dto, targetOrgId, senderUser, options);
  }

  async queueEmail(
    dto: SendEmailDto,
    organizationId: string,
    senderUser?: { id?: string; name?: string; email?: string; role?: string },
    options?: SendEmailInternalOptions,
  ) {
    return this.sendEmail(dto, organizationId, senderUser, undefined, options);
  }

  async executeSendEmail(
    dto: SendEmailDto,
    organizationId: string,
    senderUser?: { id?: string; name?: string; email?: string; role?: string },
    options?: SendEmailInternalOptions,
  ) {
    const runWithRls =
      typeof this.prisma.withTenantRls === "function"
        ? <T>(fn: () => Promise<T>) =>
            this.prisma.withTenantRls(organizationId, fn)
        : <T>(fn: () => Promise<T>) => fn();

    const { settings, organizationMeta } = await runWithRls(async () => {
      await this.verifyTargetEntities(dto, organizationId);
      const [deliverySettings, orgRecord] = await Promise.all([
        this.settingsService.requireDeliverySettings(organizationId),
        typeof this.prisma.organization?.findFirst === "function"
          ? this.prisma.organization.findFirst({
              where: { id: organizationId },
              select: { name: true },
            })
          : Promise.resolve(null),
      ]);
      return {
        settings: deliverySettings,
        organizationMeta: orgRecord,
      };
    });

    const variables = dto.variables || {};
    const renderedSubject = interpolateEmailSubject(dto.subject, variables);
    const renderedBody = interpolate(dto.body, variables);
    const bodyWithMaps = applyInterviewMapHref(renderedBody, variables);

    const orgName = organizationMeta?.name?.trim() || settings.fromName;
    const fromName = senderUser?.name || settings.fromName;
    const fromEmail = settings.fromEmail;
    const wrappedHtml = renderEmailDocument({
      bodyHtml: bodyWithMaps,
      brandName: orgName,
      organizationName: orgName,
      emailKind: dto.isAutomated ? "automated" : "manual",
    });
    const plainText = htmlToPlainText(wrappedHtml);
    const persistedBody = redactSensitiveEmailHtml(wrappedHtml);

    const transporter = EmailTransporterFactory.create({
      provider: settings.provider,
      fromName,
      fromEmail,
      smtpHost: settings.smtpHost,
      smtpPort: settings.smtpPort,
      smtpUser: settings.smtpUser,
      smtpPass: settings.smtpPass,
      allowLocalDevSmtp: env.NODE_ENV === "development",
      resendApiKey: settings.resendApiKey,
      sendgridApiKey: settings.sendgridApiKey,
    });

    const sendResult = await transporter.send({
      from: `${fromName} <${fromEmail}>`,
      to: dto.to,
      subject: renderedSubject,
      html: wrappedHtml,
      ...(plainText ? { text: plainText } : {}),
      ...(options?.attachments?.length
        ? { attachments: options.attachments }
        : {}),
    });

    const logScope =
      (dto as { scope?: "ORGANIZATION" | "SYSTEM" }).scope === "SYSTEM"
        ? "SYSTEM"
        : "ORGANIZATION";

    const { log, logId, existingFailedLog } = await runWithRls(async () => {
      const existingFailed =
        typeof this.prisma.emailLog.findFirst === "function"
          ? await this.prisma.emailLog.findFirst({
              where: {
                organizationId,
                scope: logScope,
                recipientEmail: dto.to,
                subject: renderedSubject,
                candidateId: dto.candidateId || null,
                applicationId: dto.applicationId || null,
                status: "FAILED",
                sentAt: { gte: new Date(Date.now() - 2 * 60 * 1000) },
              },
              orderBy: { sentAt: "desc" },
            })
          : null;

      const now = toInstant();
      const savedLog =
        existingFailed && typeof this.prisma.emailLog.update === "function"
          ? await this.prisma.emailLog.update({
              where: { id: existingFailed.id },
              data: {
                status: sendResult.status,
                errorMessage: sendResult.error || null,
                sentAt: now,
                updatedAt: now,
              },
            })
          : await this.prisma.emailLog.create({
              data: {
                id: crypto.randomUUID(),
                scope: logScope,
                organizationId,
                candidateId: dto.candidateId || null,
                applicationId: dto.applicationId || null,
                senderId: senderUser?.id || null,
                senderName: fromName,
                senderEmail: fromEmail,
                recipientEmail: dto.to,
                recipientName: dto.recipientName,
                templateId: dto.templateId || null,
                templateName: dto.templateName || null,
                templateType:
                  (dto.templateType as EmailTemplateType) || "CUSTOM",
                subject: renderedSubject,
                body: persistedBody,
                status: sendResult.status,
                errorMessage: sendResult.error || null,
                sentAt: now,
                updatedAt: now,
              },
            });
      const resolvedLogId = savedLog?.id || existingFailed?.id || "";

      // Record candidate activity timeline event once per send attempt chain
      if (dto.candidateId && !existingFailed) {
        const isSystemAutomated = Boolean(dto.isAutomated) || !senderUser?.id;
        await this.activitiesService.createActivity({
          organizationId,
          candidateId: dto.candidateId,
          applicationId: dto.applicationId || null,
          type: "EMAIL_SENT",
          title: `Email Sent: ${renderedSubject}`,
          description: `Sent to ${dto.recipientName} (${dto.to}) - Status: ${sendResult.status}`,
          actorId: isSystemAutomated ? null : senderUser?.id || null,
          actorName: isSystemAutomated
            ? "System"
            : senderUser?.name || senderUser?.email || fromName,
          actorRole: isSystemAutomated ? "SYSTEM" : senderUser?.role || "ADMIN",
          metadata: {
            emailLogId: resolvedLogId,
            templateId: dto.templateId || null,
            templateName: dto.templateName || null,
            templateType: dto.templateType || "CUSTOM",
            subject: renderedSubject,
            status: sendResult.status,
            recipientEmail: dto.to,
            recipientName: dto.recipientName,
          },
        });
      }

      return {
        log: savedLog,
        logId: resolvedLogId,
        existingFailedLog: existingFailed,
      };
    });

    if (dto.candidateId && !existingFailedLog) {
      this.eventsService?.emit({
        type: "ACTIVITIES_CHANGED",
        organizationId,
        data: {
          candidateId: dto.candidateId,
          applicationId: dto.applicationId || null,
        },
      });
    }

    this.eventsService?.emit({
      type: "EMAIL_CHANGED",
      organizationId,
      data: { emailLogId: logId, status: sendResult.status },
    });

    if (!dto.isAutomated && senderUser?.id) {
      try {
        await this.auditLog?.logOrg(
          organizationId,
          senderUser.id,
          AUDIT_ACTIONS.EMAIL_SENT,
          AUDIT_RESOURCES.EMAIL,
          {
            to: dto.to,
            recipientName: dto.recipientName,
            subject: renderedSubject,
            templateId: dto.templateId || null,
            status: sendResult.status,
            candidateId: dto.candidateId || null,
            applicationId: dto.applicationId || null,
          },
          undefined,
          {
            targetId: logId || null,
            targetLabel: dto.to,
          },
        );
      } catch {
        // Fail-open audit logging
      }
    }

    return log;
  }

  async sendTestEmail(
    dto: SendTestEmailDto,
    organizationId?: string,
    senderUser?: { id?: string; name?: string },
    userOrgId?: string | null,
  ) {
    const targetOrgId = this.settingsService.resolveOrgId(
      userOrgId,
      organizationId,
      true,
    )!;
    const settings =
      await this.settingsService.requireDeliverySettings(targetOrgId);
    const orgRecord =
      typeof this.prisma.organization?.findFirst === "function"
        ? await this.prisma.organization.findFirst({
            where: { id: targetOrgId },
            select: { name: true },
          })
        : null;
    const rendered = renderOrganizationTestEmail({
      organizationName: orgRecord?.name || settings.fromName,
      provider: settings.provider,
      fromName: settings.fromName,
      fromEmail: settings.fromEmail,
    });
    const result = await this.sendEmail(
      {
        to: dto.to,
        recipientName: "Test Recipient",
        subject: rendered.subject,
        body: rendered.html,
        templateType: "CUSTOM",
        isAutomated: true,
        bypassDedup: true,
      },
      targetOrgId,
      senderUser,
    );
    try {
      await this.auditLog?.logOrg(
        targetOrgId,
        senderUser?.id ?? null,
        AUDIT_ACTIONS.EMAIL_TEST_SENT,
        AUDIT_RESOURCES.EMAIL,
        {
          to: dto.to,
          subject: rendered.subject,
          status: (result as { status?: string } | null)?.status ?? "SENT",
        },
        undefined,
        {
          targetId: (result as { id?: string } | null)?.id ?? null,
          targetLabel: dto.to,
        },
      );
    } catch {
      // Fail-open audit logging
    }
    return result;
  }

  async getLogs(
    organizationId?: string,
    options?: GetLogsOptions,
    userOrgId?: string | null,
  ) {
    const targetOrgId = this.settingsService.resolveOrgId(
      userOrgId,
      organizationId,
      false,
    );
    if (!targetOrgId) {
      return { data: [], total: 0, page: 1, limit: 20, totalPages: 0 };
    }

    const result = await queryEmailLogs(
      this.prisma,
      { organizationId: targetOrgId, scope: "ORGANIZATION" },
      options,
    );
    return {
      ...result,
      data: result.data.map((l) => ({
        ...l,
        candidateName: l.recipientName || "Ứng viên",
        candidateEmail: l.recipientEmail || "",
      })),
    };
  }
}
