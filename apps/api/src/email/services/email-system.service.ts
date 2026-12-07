import { queryEmailLogs } from "./email-log-query";
import { Inject, Injectable, Optional } from "@nestjs/common";
import crypto from "node:crypto";
import { InjectQueue } from "@nestjs/bullmq";
import { Queue } from "bullmq";
import {
  type EmailTemplateType,
  htmlToPlainText,
  interpolateEmail as interpolate,
  interpolateEmailSubject,
  redactSensitiveEmailHtml,
  renderEmailDocument,
  renderSystemTestEmail,
} from "@haihire/shared";
import { PrismaService } from "../../prisma/prisma.service";
import { EncryptionService } from "../../common/encryption.service";
import {
  SendSystemEmailDto,
  SendSystemTestEmailDto,
} from "../dto/send-system-email.dto";
import { EmailTransporterFactory } from "../transporters/transporter.factory";
import { toInstant } from "../../common/date.util";
import { env } from "../../config/env";

export interface GetLogsOptions {
  candidateId?: string;
  page?: number;
  limit?: number;
  search?: string;
  status?: string;
}

@Injectable()
export class EmailSystemService {
  constructor(
    @Inject(PrismaService)
    private readonly prisma: PrismaService,
    @Inject(EncryptionService)
    private readonly encryptionService: EncryptionService,
    @Optional()
    @InjectQueue("email-queue")
    private readonly emailQueue?: Queue,
  ) {}

  getSystemEmailConfig() {
    return {
      provider: env.SYSTEM_EMAIL_PROVIDER,
      fromName: env.SYSTEM_EMAIL_FROM_NAME,
      fromEmail: env.SYSTEM_EMAIL_FROM_EMAIL,
      smtpHost: env.SYSTEM_EMAIL_SMTP_HOST || null,
      smtpPort: env.SYSTEM_EMAIL_SMTP_PORT,
      smtpUser: env.SYSTEM_EMAIL_SMTP_USER || null,
      smtpPass: this.encryptionService.mask(env.SYSTEM_EMAIL_SMTP_PASS || null),
      resendApiKey: this.encryptionService.mask(
        env.SYSTEM_EMAIL_RESEND_API_KEY || null,
      ),
      sendgridApiKey: this.encryptionService.mask(
        env.SYSTEM_EMAIL_SENDGRID_API_KEY || null,
      ),
    };
  }

  getRawSystemEmailConfig() {
    return {
      provider: env.SYSTEM_EMAIL_PROVIDER,
      fromName: env.SYSTEM_EMAIL_FROM_NAME,
      fromEmail: env.SYSTEM_EMAIL_FROM_EMAIL,
      smtpHost: env.SYSTEM_EMAIL_SMTP_HOST || null,
      smtpPort: env.SYSTEM_EMAIL_SMTP_PORT,
      smtpUser: env.SYSTEM_EMAIL_SMTP_USER || null,
      smtpPass: env.SYSTEM_EMAIL_SMTP_PASS || null,
      resendApiKey: env.SYSTEM_EMAIL_RESEND_API_KEY || null,
      sendgridApiKey: env.SYSTEM_EMAIL_SENDGRID_API_KEY || null,
    };
  }

  async sendSystemEmail(
    dto: SendSystemEmailDto,
    overrideConfig?: ReturnType<typeof this.getRawSystemEmailConfig>,
  ) {
    if (this.emailQueue) {
      try {
        const job = await this.emailQueue.add(
          "send-system-email",
          { dto },
          {
            attempts: 3,
            backoff: {
              type: "exponential",
              delay: 1000,
            },
            removeOnComplete: true,
          },
        );
        return {
          id: job.id,
          status: "QUEUED",
          message: "System email queued for delivery",
        };
      } catch (_queueErr) {
        return this.executeSendSystemEmail(dto, overrideConfig);
      }
    }
    return this.executeSendSystemEmail(dto, overrideConfig);
  }

  async executeSendSystemEmail(
    dto: SendSystemEmailDto,
    overrideConfig?: ReturnType<typeof this.getRawSystemEmailConfig>,
  ) {
    const config = overrideConfig || this.getRawSystemEmailConfig();
    const variables = dto.variables || {};
    const renderedSubject = interpolateEmailSubject(dto.subject, variables);
    const renderedBody = interpolate(dto.body, variables);
    const wrappedHtml = renderEmailDocument({
      bodyHtml: renderedBody,
      brandName: config.fromName,
      emailKind: "system",
    });
    const plainText = htmlToPlainText(wrappedHtml);
    const persistedBody = redactSensitiveEmailHtml(wrappedHtml);

    const transporter = EmailTransporterFactory.create({
      ...config,
      allowLocalDevSmtp: env.NODE_ENV === "development",
    });

    const sendResult = await transporter.send({
      from: `${config.fromName} <${config.fromEmail}>`,
      to: dto.to,
      subject: renderedSubject,
      html: wrappedHtml,
      ...(plainText ? { text: plainText } : {}),
    });

    const logId = crypto.randomUUID();
    const persistSystemLog = () =>
      this.prisma.emailLog.create({
        data: {
          id: logId,
          scope: "SYSTEM",
          organizationId: dto.organizationId || null,
          candidateId: null,
          applicationId: null,
          senderId: null,
          senderName: config.fromName,
          senderEmail: config.fromEmail,
          recipientEmail: dto.to,
          recipientName: dto.recipientName || dto.to,
          templateType: (dto.templateType as EmailTemplateType) || "CUSTOM",
          subject: renderedSubject,
          body: persistedBody,
          status: sendResult.status,
          errorMessage: sendResult.error || null,
          updatedAt: toInstant(),
        },
      });
    const log =
      typeof this.prisma.withSystemRlsBypass === "function"
        ? await this.prisma.withSystemRlsBypass(() => persistSystemLog())
        : await persistSystemLog();

    return {
      success: sendResult.success,
      status: sendResult.status,
      provider: config.provider,
      to: dto.to,
      from: `${config.fromName} <${config.fromEmail}>`,
      subject: renderedSubject,
      logId: log?.id || null,
      error: sendResult.error,
    };
  }

  async sendSystemTestEmail(
    dto: SendSystemTestEmailDto,
    overrideDisplayConfig?: ReturnType<typeof this.getSystemEmailConfig>,
    overrideRawConfig?: ReturnType<typeof this.getRawSystemEmailConfig>,
  ) {
    const config = overrideDisplayConfig || this.getSystemEmailConfig();
    const rendered = renderSystemTestEmail({
      provider: config.provider,
      fromName: config.fromName,
      fromEmail: config.fromEmail,
      locale: "vi",
    });
    return this.sendSystemEmail(
      {
        to: dto.to,
        recipientName: "System Administrator",
        subject: rendered.subject,
        body: rendered.html,
      },
      overrideRawConfig,
    );
  }

  async getSystemLogs(options?: GetLogsOptions) {
    const result = await queryEmailLogs(
      this.prisma,
      { scope: "SYSTEM" },
      options,
    );
    return {
      ...result,
      data: result.data.map((l) => ({
        ...l,
        recipientName: l.recipientName || "Recipient",
        recipientEmail: l.recipientEmail || "",
      })),
    };
  }
}
