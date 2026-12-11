import {
  type ActivityEvent,
  type EmailTemplateType,
  type EmailFlowKey,
  type EmailDeliveryStatus,
  type EmailProviderType,
  type EmailTemplate,
  type EmailFlowConfig,
  type EmailFlowDefinition,
  EMAIL_FLOW_KEYS,
  EMAIL_FLOW_DEFINITIONS,
  EMAIL_TEMPLATE_VARIABLES,
  DEFAULT_EMAIL_TEMPLATES,
  interpolateEmail,
} from "@haihire/shared";

export {
  type ActivityEvent,
  type EmailTemplateType,
  type EmailFlowKey,
  type EmailDeliveryStatus,
  type EmailProviderType,
  type EmailTemplate,
  type EmailFlowConfig,
  type EmailFlowDefinition,
  EMAIL_FLOW_KEYS,
  EMAIL_FLOW_DEFINITIONS,
  DEFAULT_EMAIL_TEMPLATES,
};

export interface EmailSettings {
  provider: EmailProviderType;
  fromName: string;
  fromEmail: string;
  smtpHost?: string;
  smtpPort?: number;
  smtpUser?: string;
  smtpPass?: string;
  resendApiKey?: string;
  sendgridApiKey?: string;
}

export interface EmailLog {
  id: string;
  organizationId?: string;
  candidateId?: string;
  candidateName?: string;
  candidateEmail?: string;
  recipientName?: string;
  recipientEmail?: string;
  templateId?: string | null;
  templateName?: string | null;
  templateType: EmailTemplateType;
  subject: string;
  body: string;
  status: EmailDeliveryStatus;
  sentAt: string;
  senderName: string;
  senderEmail: string;
  errorMessage?: string;
}

export interface TemplateVariableItem {
  key: string;
  labelKey: string;
  label: string;
  viLabel: string;
  example: string;
}

const EMAIL_VARIABLE_LABEL_KEYS: Partial<Record<string, string>> = {
  candidate_name: "email.varCandidateName",
  candidate_email: "email.varCandidateEmail",
  job_title: "email.varJobTitle",
  company_name: "email.varCompanyName",
  sender_name: "email.varSenderName",
  interview_date: "email.varInterviewDate",
  interview_time: "email.varInterviewTime",
  interview_format: "email.varInterviewFormat",
  interview_link: "email.varInterviewLink",
  interviewer_name: "email.varInterviewerName",
};

export const TEMPLATE_VARIABLES: readonly TemplateVariableItem[] =
  EMAIL_TEMPLATE_VARIABLES.map((v) => ({
    key: `{{${v.key}}}`,
    labelKey: EMAIL_VARIABLE_LABEL_KEYS[v.key] ?? "",
    label: v.enLabel,
    viLabel: v.viLabel,
    example: v.exampleValue,
  }));

export const DEFAULT_EMAIL_SETTINGS: EmailSettings = {
  provider: "SIMULATED",
  fromName: "ATS Recruitment Team",
  fromEmail: "careers@workspace.com",
  smtpHost: "",
  smtpPort: 587,
  smtpUser: "",
  smtpPass: "",
  resendApiKey: "",
  sendgridApiKey: "",
};

const EMAIL_TEMPLATE_TYPE_LABEL_KEYS: Record<EmailTemplateType, string> = {
  APPLICATION_CONFIRMATION: "email.optApplicationConfirmation",
  INTERVIEW_INVITATION: "email.optInterviewInvitation",
  REJECTION: "email.optRejection",
  OFFER: "email.optOffer",
  CUSTOM: "email.optCustom",
};

const EMAIL_FLOW_META_KEYS: Record<
  EmailFlowKey,
  { titleKey: string; descKey: string }
> = {
  APPLICATION_RECEIVED: {
    titleKey: "email.flowApplicationReceivedTitle",
    descKey: "email.flowApplicationReceivedDesc",
  },
  INTERVIEW_SCHEDULED: {
    titleKey: "email.flowInterviewScheduledTitle",
    descKey: "email.flowInterviewScheduledDesc",
  },
  APPLICATION_REJECTED: {
    titleKey: "email.flowApplicationRejectedTitle",
    descKey: "email.flowApplicationRejectedDesc",
  },
  APPLICATION_OFFER: {
    titleKey: "email.flowApplicationOfferTitle",
    descKey: "email.flowApplicationOfferDesc",
  },
};

/**
 * Resolves a localized display label for an email template type enum value.
 */
export function getEmailTemplateTypeLabel(
  templateType: EmailTemplateType | string | null | undefined,
  t: (key: string) => string,
): string {
  if (!templateType) return "";
  const key = EMAIL_TEMPLATE_TYPE_LABEL_KEYS[templateType as EmailTemplateType];
  if (!key) return templateType;
  const translated = t(key);
  return translated && translated !== key ? translated : templateType;
}

/**
 * Builds localized select options for the 5 template categories.
 */
export function getEmailTemplateTypeOptions(t: (key: string) => string): Array<{
  value: EmailTemplateType;
  label: string;
}> {
  return (
    Object.keys(EMAIL_TEMPLATE_TYPE_LABEL_KEYS) as EmailTemplateType[]
  ).map((typeKey) => ({
    value: typeKey,
    label: getEmailTemplateTypeLabel(typeKey, t),
  }));
}

/**
 * Resolves localized title for one of the 4 standard email flow keys.
 */
export function getEmailFlowTitle(
  flowKey: EmailFlowKey,
  t: (key: string) => string,
): string {
  const meta = EMAIL_FLOW_META_KEYS[flowKey];
  if (!meta) return flowKey;
  const translated = t(meta.titleKey);
  return translated && translated !== meta.titleKey ? translated : flowKey;
}

/**
 * Resolves localized description for one of the 4 standard email flow keys.
 */
export function getEmailFlowDescription(
  flowKey: EmailFlowKey,
  t: (key: string) => string,
): string {
  const meta = EMAIL_FLOW_META_KEYS[flowKey];
  if (!meta) return "";
  const translated = t(meta.descKey);
  return translated && translated !== meta.descKey ? translated : "";
}

export function buildSampleEmailVariables({
  workspaceName,
  senderName,
  candidateName,
  interviewerName,
}: {
  workspaceName: string;
  senderName: string;
  candidateName: string;
  interviewerName: string;
}): Record<string, string> {
  return {
    candidate_name: candidateName,
    candidate_email: "an.nguyen@example.com",
    candidate_phone: "0912 345 678",
    job_title: "Senior Frontend Engineer",
    job_department: "Engineering",
    job_location: "Hanoi / Remote",
    job_salary: "$2,500 - $3,500 / month",
    company_name: workspaceName,
    interview_date: "22/09/2026",
    interview_time: "14:30",
    interview_format: "Google Meet",
    interview_link: "https://meet.google.com/xyz-abcd-efg",
    interview_link_href: "https://meet.google.com/xyz-abcd-efg",
    interviewer_name: interviewerName,
    sender_name: senderName,
    start_date: "01/10/2026",
    salary: "$3,200 / month",
  };
}

export function interpolateTemplate(
  text: string,
  variables: Record<string, string | undefined>,
): string {
  return interpolateEmail(text, variables);
}
