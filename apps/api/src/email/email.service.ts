import { Inject, Injectable, Optional } from "@nestjs/common";
import { CreateEmailTemplateDto } from "./dto/create-template.dto";
import {
  DuplicateEmailTemplateDto,
  UpdateEmailTemplateDto,
} from "./dto/update-template.dto";
import { UpdateEmailFlowDto } from "./dto/update-flow.dto";
import { SendEmailDto, SendTestEmailDto } from "./dto/send-email.dto";
import {
  SendSystemEmailDto,
  SendSystemTestEmailDto,
} from "./dto/send-system-email.dto";
import {
  EmailDispatchService,
  EmailTemplatesService,
  EmailFlowsService,
  EmailSettingsService,
  EmailSystemService,
  type EnrichedEmailTemplate,
  type EnrichedEmailFlowConfig,
  type GetLogsOptions,
  type SendEmailInternalOptions,
} from "./services";
import type { EmailAttachment } from "./transporters/transporter.interface";
import {
  type EmailTemplateType,
  type EmailFlowKey,
  type TemplateDefinition,
  type UpdateEmailSettingSchema,
  DEFAULT_TEMPLATES,
  interpolateEmail as interpolate,
} from "@haihire/shared";

export {
  type EmailTemplateType,
  type EmailFlowKey,
  type TemplateDefinition,
  DEFAULT_TEMPLATES,
  interpolate,
};

export type {
  GetLogsOptions,
  EnrichedEmailTemplate,
  EnrichedEmailFlowConfig,
  SendEmailInternalOptions,
  EmailAttachment,
};

export interface DispatchFlowEmailParams {
  organizationId: string;
  flowKey: EmailFlowKey;
  legacyType: EmailTemplateType;
  overrideTemplateId?: string;
  to: string;
  recipientName?: string;
  candidateId?: string;
  applicationId?: string;
  buildVariables?: () => Record<string, string>;
  resolveVariables?: () => Promise<{
    recipientName?: string;
    variables: Record<string, string>;
  }>;
  senderUser?: { id?: string; name?: string; email?: string; role?: string };
  bypassDedup?: boolean;
  subjectPrefix?: string;
  isAutomated?: boolean;
  attachments?: EmailAttachment[];
}

async function buildFlowEmailPayload(
  template: {
    id?: string;
    name?: string;
    type?: EmailTemplateType;
    subject: string;
    body: string;
  },
  params: DispatchFlowEmailParams,
): Promise<SendEmailDto> {
  const resolved = params.resolveVariables
    ? await params.resolveVariables()
    : undefined;
  const rawSubject = template.subject;
  const prefix = params.subjectPrefix;
  const subject =
    prefix && !rawSubject.startsWith(prefix)
      ? `${prefix}${rawSubject}`
      : rawSubject;
  return {
    to: params.to,
    recipientName: resolved?.recipientName ?? params.recipientName ?? "",
    subject,
    body: template.body,
    templateType: template.type || params.legacyType,
    templateId: template.id,
    templateName: template.name,
    candidateId: params.candidateId,
    applicationId: params.applicationId,
    variables: resolved?.variables ?? params.buildVariables?.() ?? {},
    isAutomated: params.isAutomated ?? true,
    ...(params.bypassDedup ? { bypassDedup: true } : {}),
  };
}

export async function dispatchFlowEmailWithFallback(
  emailService: Pick<
    EmailService,
    "resolveFlowTemplate" | "getTemplateByType" | "sendEmail"
  > &
    Partial<Pick<EmailService, "dispatchFlowEmail">>,
  params: DispatchFlowEmailParams,
): Promise<boolean> {
  if (typeof emailService.dispatchFlowEmail === "function") {
    return emailService.dispatchFlowEmail(params);
  }
  const template =
    typeof emailService.resolveFlowTemplate === "function"
      ? await emailService.resolveFlowTemplate(
          params.organizationId,
          params.flowKey,
          params.overrideTemplateId,
        )
      : await emailService.getTemplateByType(
          params.organizationId,
          params.legacyType,
        );
  if (!template || !template.enabled) {
    return false;
  }
  const payload = await buildFlowEmailPayload(template, params);
  const internalOptions = params.attachments?.length
    ? { attachments: params.attachments }
    : undefined;
  if (internalOptions) {
    await emailService.sendEmail(
      payload,
      params.organizationId,
      params.senderUser,
      undefined,
      internalOptions,
    );
  } else if (params.senderUser) {
    await emailService.sendEmail(
      payload,
      params.organizationId,
      params.senderUser,
    );
  } else {
    await emailService.sendEmail(payload, params.organizationId);
  }
  return true;
}

@Injectable()
export class EmailService {
  constructor(
    @Inject(EmailDispatchService)
    private readonly dispatch: EmailDispatchService,
    @Inject(EmailTemplatesService)
    private readonly templates: EmailTemplatesService,
    @Inject(EmailSettingsService)
    private readonly settings: EmailSettingsService,
    @Inject(EmailSystemService)
    private readonly system: EmailSystemService,
    @Optional()
    @Inject(EmailFlowsService)
    private readonly flows?: EmailFlowsService,
  ) {}

  resolveOrgId(
    userOrgId?: string | null,
    requestedOrgId?: string,
    required = true,
  ): string | undefined {
    return this.settings.resolveOrgId(userOrgId, requestedOrgId, required);
  }

  async getTemplates(
    organizationId?: string,
    userOrgId?: string | null,
  ): Promise<EnrichedEmailTemplate[]> {
    return this.templates.getTemplates(organizationId, userOrgId);
  }

  async seedDefaultTemplates(
    organizationId: string,
  ): Promise<EnrichedEmailTemplate[]> {
    return this.templates.seedDefaultTemplates(organizationId);
  }

  async getTemplateById(
    organizationId: string,
    id: string,
  ): Promise<EnrichedEmailTemplate | undefined> {
    return this.templates.getTemplateById(organizationId, id);
  }

  async getTemplateByType(
    organizationId: string,
    type: string,
  ): Promise<EnrichedEmailTemplate | undefined> {
    return this.templates.getTemplateByType(organizationId, type);
  }

  async createTemplate(
    organizationId: string | undefined,
    dto: CreateEmailTemplateDto,
    userOrgId?: string | null,
    actorId?: string,
  ): Promise<EnrichedEmailTemplate> {
    return this.templates.createTemplate(
      organizationId,
      dto,
      userOrgId,
      actorId,
    );
  }

  async updateTemplate(
    organizationId: string | undefined,
    idOrType: string,
    dto: UpdateEmailTemplateDto,
    userOrgId?: string | null,
    actorId?: string,
  ): Promise<EnrichedEmailTemplate> {
    return this.templates.updateTemplate(
      organizationId,
      idOrType,
      dto,
      userOrgId,
      actorId,
    );
  }

  async duplicateTemplate(
    organizationId: string | undefined,
    id: string,
    dto?: DuplicateEmailTemplateDto,
    userOrgId?: string | null,
    actorId?: string,
  ): Promise<EnrichedEmailTemplate> {
    return this.templates.duplicateTemplate(
      organizationId,
      id,
      dto,
      userOrgId,
      actorId,
    );
  }

  async deleteTemplate(
    organizationId: string | undefined,
    id: string,
    userOrgId?: string | null,
    actorId?: string,
  ): Promise<{ deleted: true; id: string }> {
    return this.templates.deleteTemplate(
      organizationId,
      id,
      userOrgId,
      actorId,
    );
  }

  async getFlows(
    organizationId?: string,
    userOrgId?: string | null,
  ): Promise<EnrichedEmailFlowConfig[]> {
    if (!this.flows) {
      return [];
    }
    return this.flows.getFlows(organizationId, userOrgId);
  }

  async updateFlow(
    organizationId: string | undefined,
    flowKey: string,
    dto: UpdateEmailFlowDto,
    userOrgId?: string | null,
    actorId?: string,
  ): Promise<EnrichedEmailFlowConfig> {
    if (!this.flows) {
      throw new Error("EmailFlowsService is not initialized");
    }
    return this.flows.updateFlow(
      organizationId,
      flowKey,
      dto,
      userOrgId,
      actorId,
    );
  }

  async resolveFlowTemplate(
    organizationId: string,
    flowKey: EmailFlowKey,
    overrideTemplateId?: string,
  ): Promise<EnrichedEmailTemplate | undefined> {
    if (this.flows) {
      return this.flows.resolveFlowTemplate(
        organizationId,
        flowKey,
        overrideTemplateId,
      );
    }

    const trimmedOverride = overrideTemplateId?.trim();
    if (trimmedOverride) {
      const override = await this.templates.getTemplateById(
        organizationId,
        trimmedOverride,
      );
      return override && override.enabled ? override : undefined;
    }

    return undefined;
  }

  async getSettings(organizationId?: string, userOrgId?: string | null) {
    return this.settings.getSettings(organizationId, userOrgId);
  }

  async getRawSettings(organizationId: string) {
    return this.settings.getRawSettings(organizationId);
  }

  async updateSettings(
    organizationId: string | undefined,
    dto: UpdateEmailSettingSchema,
    userOrgId?: string | null,
    actorId?: string,
  ) {
    return this.settings.updateSettings(
      organizationId,
      dto,
      userOrgId,
      actorId,
    );
  }

  async sendEmail(
    dto: SendEmailDto,
    organizationId?: string,
    senderUser?: { id?: string; name?: string; email?: string; role?: string },
    userOrgId?: string | null,
    options?: SendEmailInternalOptions,
  ) {
    return this.dispatch.sendEmail(
      dto,
      organizationId,
      senderUser,
      userOrgId,
      options,
    );
  }

  async queueEmail(
    dto: SendEmailDto,
    organizationId: string,
    senderUser?: { id?: string; name?: string; email?: string; role?: string },
    options?: SendEmailInternalOptions,
  ) {
    return this.dispatch.queueEmail(dto, organizationId, senderUser, options);
  }

  async executeSendEmail(
    dto: SendEmailDto,
    organizationId: string,
    senderUser?: { id?: string; name?: string; email?: string; role?: string },
    options?: SendEmailInternalOptions,
  ) {
    return this.dispatch.executeSendEmail(
      dto,
      organizationId,
      senderUser,
      options,
    );
  }

  async dispatchFlowEmail(params: DispatchFlowEmailParams): Promise<boolean> {
    const template = await this.resolveFlowTemplate(
      params.organizationId,
      params.flowKey,
      params.overrideTemplateId,
    );
    if (!template || !template.enabled) {
      return false;
    }
    const payload = await buildFlowEmailPayload(template, params);
    const internalOptions = params.attachments?.length
      ? { attachments: params.attachments }
      : undefined;
    if (internalOptions) {
      await this.sendEmail(
        payload,
        params.organizationId,
        params.senderUser,
        undefined,
        internalOptions,
      );
    } else if (params.senderUser) {
      await this.sendEmail(payload, params.organizationId, params.senderUser);
    } else {
      await this.sendEmail(payload, params.organizationId);
    }
    return true;
  }

  async sendTestEmail(
    dto: SendTestEmailDto,
    organizationId?: string,
    senderUser?: { id?: string; name?: string },
    userOrgId?: string | null,
  ) {
    return this.dispatch.sendTestEmail(
      dto,
      organizationId,
      senderUser,
      userOrgId,
    );
  }

  async getLogs(
    organizationId?: string,
    options?: GetLogsOptions,
    userOrgId?: string | null,
  ) {
    return this.dispatch.getLogs(organizationId, options, userOrgId);
  }

  getSystemEmailConfig() {
    return this.system.getSystemEmailConfig();
  }

  getRawSystemEmailConfig() {
    return this.system.getRawSystemEmailConfig();
  }

  async sendSystemEmail(dto: SendSystemEmailDto) {
    return this.system.sendSystemEmail(dto, this.getRawSystemEmailConfig());
  }

  async executeSendSystemEmail(dto: SendSystemEmailDto) {
    return this.system.executeSendSystemEmail(
      dto,
      this.getRawSystemEmailConfig(),
    );
  }

  async sendSystemTestEmail(dto: SendSystemTestEmailDto) {
    return this.system.sendSystemTestEmail(
      dto,
      this.getSystemEmailConfig(),
      this.getRawSystemEmailConfig(),
    );
  }

  async getSystemLogs(options?: GetLogsOptions) {
    return this.system.getSystemLogs(options);
  }
}
