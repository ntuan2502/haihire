import { Inject, Injectable, Optional } from "@nestjs/common";
import crypto from "node:crypto";
import { isEmail } from "class-validator";
import {
  APP_ERROR_CODES,
  type UpdateEmailSettingSchema,
} from "@haihire/shared";
import {
  AppBadRequestException,
  AppForbiddenException,
  AppNotFoundException,
} from "../../common/app-exception";
import { PrismaService } from "../../prisma/prisma.service";
import { EncryptionService } from "../../common/encryption.service";
import { toInstant } from "../../common/date.util";
import { validatePublicHost } from "../../common/network.util";
import { isPrismaUniqueConstraintError } from "../../common/prisma-error.util";
import { env } from "../../config/env";
import { EventsService } from "../../events/events.service";
import { computeAuditDiff } from "../../common/audit-diff.util";
import { OrganizationsAuditLogService } from "../../organizations/services/organizations-audit-log.service";
import {
  isAllowedDevMailpitSmtp,
  isAllowedPrivateSmtpHost,
} from "../transporters/smtp.transporter";

@Injectable()
export class EmailSettingsService {
  constructor(
    @Inject(PrismaService)
    private readonly prisma: PrismaService,
    @Inject(EncryptionService)
    private readonly encryptionService: EncryptionService,
    @Optional()
    @Inject(EventsService)
    private readonly eventsService?: EventsService,
    @Optional()
    @Inject(OrganizationsAuditLogService)
    private readonly auditLog?: OrganizationsAuditLogService,
  ) {}

  resolveOrgId(
    userOrgId?: string | null,
    requestedOrgId?: string,
    required = true,
  ): string | undefined {
    if (requestedOrgId && userOrgId && requestedOrgId !== userOrgId) {
      throw new AppForbiddenException(
        APP_ERROR_CODES.ORG_FORBIDDEN_ACTION,
        "Access denied: cannot access email resources of another organization.",
        { organizationId: requestedOrgId },
      );
    }
    const orgId = userOrgId || requestedOrgId || undefined;
    if (required && !orgId) {
      throw new AppBadRequestException(
        APP_ERROR_CODES.EMAIL_ORG_REQUIRED,
        "Organization ID is required",
      );
    }
    return orgId;
  }

  async getSettings(organizationId?: string, userOrgId?: string | null) {
    const targetOrgId = this.resolveOrgId(userOrgId, organizationId, false);
    if (!targetOrgId) {
      return null;
    }

    let settings: Awaited<ReturnType<typeof this.prisma.emailSetting.upsert>>;
    try {
      settings = await this.prisma.emailSetting.upsert({
        where: { organizationId: targetOrgId },
        update: {},
        create: {
          id: crypto.randomUUID(),
          organizationId: targetOrgId,
          provider: "SIMULATED",
          fromName: "Recruitment Team",
          fromEmail: "careers@workspace.com",
          smtpHost: null,
          smtpPort: null,
          smtpUser: null,
          smtpPass: null,
          resendApiKey: null,
          sendgridApiKey: null,
          updatedAt: toInstant(),
        },
      });
    } catch (error: unknown) {
      if (!isPrismaUniqueConstraintError(error)) {
        throw error;
      }
      const existing = await this.prisma.emailSetting.findFirst({
        where: { organizationId: targetOrgId },
      });
      if (!existing) {
        throw error;
      }
      settings = existing;
    }

    return {
      ...settings,
      smtpPass: this.encryptionService.mask(settings.smtpPass),
      resendApiKey: this.encryptionService.mask(settings.resendApiKey),
      sendgridApiKey: this.encryptionService.mask(settings.sendgridApiKey),
    };
  }

  async getRawSettings(organizationId: string) {
    if (!organizationId) {
      return null;
    }

    const settings = await this.prisma.emailSetting.findFirst({
      where: { organizationId },
    });

    if (!settings) {
      return null;
    }

    try {
      return {
        ...settings,
        smtpPass: this.encryptionService.decrypt(settings.smtpPass),
        resendApiKey: this.encryptionService.decrypt(settings.resendApiKey),
        sendgridApiKey: this.encryptionService.decrypt(settings.sendgridApiKey),
      };
    } catch {
      throw new AppBadRequestException(
        APP_ERROR_CODES.EMAIL_SETTINGS_INVALID,
        "Saved email credentials could not be decrypted. Save them again before sending email.",
      );
    }
  }

  async requireDeliverySettings(organizationId: string) {
    const settings = await this.getRawSettings(organizationId);
    if (!settings) {
      throw new AppBadRequestException(
        APP_ERROR_CODES.EMAIL_SETTINGS_NOT_FOUND,
        "Configure organization email settings before sending recruitment email.",
      );
    }

    const isDevMailpit = isAllowedDevMailpitSmtp(
      settings.smtpHost,
      settings.smtpPort,
    );
    const isAllowedPrivate =
      isDevMailpit || isAllowedPrivateSmtpHost(settings.smtpHost);
    const hostError =
      settings.provider === "SMTP" && settings.smtpHost && !isAllowedPrivate
        ? validatePublicHost(settings.smtpHost)
        : null;

    if (settings.provider === "SMTP" && hostError) {
      throw new AppBadRequestException(
        APP_ERROR_CODES.EMAIL_SETTINGS_INVALID,
        `Invalid SMTP host: ${hostError}`,
      );
    }

    const validSmtp =
      settings.provider === "SMTP" &&
      settings.smtpHost?.trim() &&
      !hostError &&
      (isDevMailpit ||
        (settings.smtpUser?.trim() && settings.smtpPass?.trim())) &&
      settings.smtpPort !== null &&
      Number.isInteger(settings.smtpPort) &&
      settings.smtpPort >= 1 &&
      settings.smtpPort <= 65535;
    const validResend =
      settings.provider === "RESEND" && settings.resendApiKey?.trim();
    const validSendGrid =
      settings.provider === "SENDGRID" && settings.sendgridApiKey?.trim();
    const allowSimulation =
      settings.provider === "SIMULATED" && env.NODE_ENV !== "production";

    if (
      !settings.fromName.trim() ||
      !isEmail(settings.fromEmail) ||
      !(validSmtp || validResend || validSendGrid || allowSimulation)
    ) {
      throw new AppBadRequestException(
        APP_ERROR_CODES.EMAIL_SETTINGS_INVALID,
        "Configure a valid sender and provider credentials before sending recruitment email.",
      );
    }

    return settings;
  }

  async updateSettings(
    organizationId: string | undefined,
    dto: UpdateEmailSettingSchema,
    userOrgId?: string | null,
    actorId?: string,
  ) {
    const targetOrgId = this.resolveOrgId(userOrgId, organizationId, true)!;
    const rawCurrent = await this.prisma.emailSetting.findFirst({
      where: { organizationId: targetOrgId },
    });

    const currentId =
      rawCurrent?.id || (await this.getSettings(targetOrgId))?.id;

    if (!currentId) {
      throw new AppNotFoundException(
        APP_ERROR_CODES.EMAIL_SETTINGS_NOT_FOUND,
        "Email settings not found",
      );
    }

    interface EmailSettingUpdatePayload {
      provider?: string;
      fromName?: string;
      fromEmail?: string;
      smtpHost?: string | null;
      smtpPort?: number | null;
      smtpUser?: string | null;
      smtpPass?: string | null;
      resendApiKey?: string | null;
      sendgridApiKey?: string | null;
    }

    const updateData: EmailSettingUpdatePayload = {};
    if (dto.provider !== undefined) updateData.provider = dto.provider;
    if (dto.fromName !== undefined) updateData.fromName = dto.fromName;
    if (dto.fromEmail !== undefined) updateData.fromEmail = dto.fromEmail;
    const effectiveHost =
      dto.smtpHost !== undefined ? dto.smtpHost : rawCurrent?.smtpHost;
    const effectivePort =
      dto.smtpPort !== undefined ? dto.smtpPort : (rawCurrent?.smtpPort ?? 587);
    if (
      (dto.smtpHost !== undefined || dto.smtpPort !== undefined) &&
      effectiveHost &&
      effectiveHost.trim() &&
      !isAllowedDevMailpitSmtp(effectiveHost, effectivePort) &&
      !isAllowedPrivateSmtpHost(effectiveHost)
    ) {
      const hostError = validatePublicHost(effectiveHost);
      if (hostError) {
        throw new AppBadRequestException(
          APP_ERROR_CODES.EMAIL_SETTINGS_INVALID,
          `Invalid SMTP host: ${hostError}`,
        );
      }
    }
    if (dto.smtpHost !== undefined) {
      updateData.smtpHost = dto.smtpHost;
    }
    if (dto.smtpPort !== undefined) updateData.smtpPort = dto.smtpPort;
    if (dto.smtpUser !== undefined) updateData.smtpUser = dto.smtpUser;

    // Credentials handling with AES-256-GCM encryption
    if (dto.smtpPass !== undefined) {
      if (dto.smtpPass && !dto.smtpPass.startsWith("•")) {
        updateData.smtpPass = this.encryptionService.encrypt(dto.smtpPass);
      } else if (!dto.smtpPass) {
        updateData.smtpPass = null;
      }
    }
    if (dto.resendApiKey !== undefined) {
      if (dto.resendApiKey && !dto.resendApiKey.startsWith("•")) {
        updateData.resendApiKey = this.encryptionService.encrypt(
          dto.resendApiKey,
        );
      } else if (!dto.resendApiKey) {
        updateData.resendApiKey = null;
      }
    }
    if (dto.sendgridApiKey !== undefined) {
      if (dto.sendgridApiKey && !dto.sendgridApiKey.startsWith("•")) {
        updateData.sendgridApiKey = this.encryptionService.encrypt(
          dto.sendgridApiKey,
        );
      } else if (!dto.sendgridApiKey) {
        updateData.sendgridApiKey = null;
      }
    }

    const updatedSetting = await this.prisma.emailSetting.updateMany({
      where: { id: currentId, organizationId: targetOrgId },
      data: updateData,
    });
    if (updatedSetting.count !== 1) {
      throw new AppNotFoundException(
        APP_ERROR_CODES.EMAIL_SETTINGS_NOT_FOUND,
        "Email settings not found",
      );
    }

    const beforeAudit: Record<string, unknown> = {
      provider: rawCurrent?.provider ?? null,
      fromName: rawCurrent?.fromName ?? null,
      fromEmail: rawCurrent?.fromEmail ?? null,
      smtpHost: rawCurrent?.smtpHost ?? null,
      smtpPort: rawCurrent?.smtpPort ?? null,
      smtpUser: rawCurrent?.smtpUser ?? null,
    };
    const afterAudit: Record<string, unknown> = {
      provider: updateData.provider ?? beforeAudit.provider,
      fromName: updateData.fromName ?? beforeAudit.fromName,
      fromEmail: updateData.fromEmail ?? beforeAudit.fromEmail,
      smtpHost:
        updateData.smtpHost !== undefined
          ? updateData.smtpHost
          : beforeAudit.smtpHost,
      smtpPort:
        updateData.smtpPort !== undefined
          ? updateData.smtpPort
          : beforeAudit.smtpPort,
      smtpUser:
        updateData.smtpUser !== undefined
          ? updateData.smtpUser
          : beforeAudit.smtpUser,
    };
    if (updateData.smtpPass !== undefined) {
      beforeAudit.smtpPass = rawCurrent?.smtpPass ?? null;
      afterAudit.smtpPass = updateData.smtpPass;
    }
    if (updateData.resendApiKey !== undefined) {
      beforeAudit.resendApiKey = rawCurrent?.resendApiKey ?? null;
      afterAudit.resendApiKey = updateData.resendApiKey;
    }
    if (updateData.sendgridApiKey !== undefined) {
      beforeAudit.sendgridApiKey = rawCurrent?.sendgridApiKey ?? null;
      afterAudit.sendgridApiKey = updateData.sendgridApiKey;
    }

    const changes = computeAuditDiff(beforeAudit, afterAudit, {
      redactFields: ["smtpPass", "resendApiKey", "sendgridApiKey"],
    });

    if (changes.length > 0 || Object.keys(updateData).length > 0) {
      await this.auditLog?.logOrg(
        targetOrgId,
        actorId || null,
        "EMAIL_SETTINGS_UPDATED",
        "EMAIL",
        {
          settingId: currentId,
          provider: String(afterAudit.provider ?? "SIMULATED"),
        },
        undefined,
        {
          targetId: currentId,
          targetLabel: String(afterAudit.provider ?? "SIMULATED"),
          changes: changes.length > 0 ? changes : null,
        },
      );
      this.eventsService?.emit({
        type: "AUDIT_LOGS_CHANGED",
        organizationId: targetOrgId,
      });
    }

    this.eventsService?.emit({
      type: "EMAIL_CHANGED",
      organizationId: targetOrgId,
      data: { settingId: currentId },
    });

    return this.getSettings(targetOrgId);
  }
}
