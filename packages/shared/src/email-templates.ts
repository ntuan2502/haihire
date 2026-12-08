export const EMAIL_TEMPLATE_TYPES = [
  "APPLICATION_CONFIRMATION",
  "INTERVIEW_INVITATION",
  "REJECTION",
  "OFFER",
  "CUSTOM",
] as const;

export type EmailTemplateType = (typeof EMAIL_TEMPLATE_TYPES)[number];

export const EMAIL_FLOW_KEYS = [
  "APPLICATION_RECEIVED",
  "INTERVIEW_SCHEDULED",
  "APPLICATION_REJECTED",
  "APPLICATION_OFFER",
] as const;

export type EmailFlowKey = (typeof EMAIL_FLOW_KEYS)[number];

export interface EmailFlowDefinition {
  key: EmailFlowKey;
  defaultTemplateType: EmailTemplateType;
  supportsContextualOverride: boolean;
  recommendedVariables: readonly string[];
}

export const EMAIL_FLOW_DEFINITIONS: Record<EmailFlowKey, EmailFlowDefinition> =
  {
    APPLICATION_RECEIVED: {
      key: "APPLICATION_RECEIVED",
      defaultTemplateType: "APPLICATION_CONFIRMATION",
      supportsContextualOverride: false,
      recommendedVariables: [
        "candidate_name",
        "candidate_email",
        "job_title",
        "company_name",
      ],
    },
    INTERVIEW_SCHEDULED: {
      key: "INTERVIEW_SCHEDULED",
      defaultTemplateType: "INTERVIEW_INVITATION",
      supportsContextualOverride: true,
      recommendedVariables: [
        "candidate_name",
        "job_title",
        "company_name",
        "interview_date",
        "interview_time",
        "interview_format",
        "interview_link",
        "interviewer_name",
        "sender_name",
      ],
    },
    APPLICATION_REJECTED: {
      key: "APPLICATION_REJECTED",
      defaultTemplateType: "REJECTION",
      supportsContextualOverride: true,
      recommendedVariables: [
        "candidate_name",
        "job_title",
        "company_name",
        "sender_name",
      ],
    },
    APPLICATION_OFFER: {
      key: "APPLICATION_OFFER",
      defaultTemplateType: "OFFER",
      supportsContextualOverride: true,
      recommendedVariables: [
        "candidate_name",
        "job_title",
        "company_name",
        "sender_name",
        "start_date",
        "salary",
      ],
    },
  };

export type EmailDeliveryStatus = "SENT" | "SIMULATED" | "FAILED";

export const EMAIL_PROVIDER_TYPES = [
  "SIMULATED",
  "SMTP",
  "RESEND",
  "SENDGRID",
] as const;

export type EmailProviderType = (typeof EMAIL_PROVIDER_TYPES)[number];

export type EmailVariableCategory =
  "candidate" | "job" | "interview" | "organization" | "custom";

export interface EmailTemplateVariableDefinition {
  key: string;
  category: EmailVariableCategory;
  viLabel: string;
  enLabel: string;
  exampleValue: string;
}

export const EMAIL_TEMPLATE_VARIABLES: readonly EmailTemplateVariableDefinition[] =
  [
    {
      key: "candidate_name",
      category: "candidate",
      viLabel: "Họ và tên ứng viên",
      enLabel: "Candidate Name",
      exampleValue: "Alex Nguyen",
    },
    {
      key: "candidate_email",
      category: "candidate",
      viLabel: "Email ứng viên",
      enLabel: "Candidate Email",
      exampleValue: "an.nguyen@example.com",
    },
    {
      key: "candidate_phone",
      category: "candidate",
      viLabel: "Số điện thoại ứng viên",
      enLabel: "Candidate Phone",
      exampleValue: "0912 345 678",
    },
    {
      key: "job_title",
      category: "job",
      viLabel: "Tên vị trí tuyển dụng",
      enLabel: "Job Position",
      exampleValue: "Senior Frontend Engineer",
    },
    {
      key: "job_department",
      category: "job",
      viLabel: "Phòng ban",
      enLabel: "Department",
      exampleValue: "Engineering",
    },
    {
      key: "job_location",
      category: "job",
      viLabel: "Địa điểm làm việc",
      enLabel: "Work Location",
      exampleValue: "Hanoi / Remote",
    },
    {
      key: "job_salary",
      category: "job",
      viLabel: "Mức lương dự kiến",
      enLabel: "Salary Range",
      exampleValue: "$2,500 - $3,500 / month",
    },
    {
      key: "company_name",
      category: "organization",
      viLabel: "Tên công ty / tổ chức",
      enLabel: "Company Name",
      exampleValue: "Nexus Corporation",
    },
    {
      key: "sender_name",
      category: "organization",
      viLabel: "Tên người gửi / HR phụ trách",
      enLabel: "Sender Name",
      exampleValue: "Recruiting Team",
    },
    {
      key: "interview_date",
      category: "interview",
      viLabel: "Ngày phỏng vấn",
      enLabel: "Interview Date",
      exampleValue: "22/09/2026",
    },
    {
      key: "interview_time",
      category: "interview",
      viLabel: "Giờ phỏng vấn",
      enLabel: "Interview Time",
      exampleValue: "14:30",
    },
    {
      key: "interview_format",
      category: "interview",
      viLabel: "Hình thức (Meet/Zoom/Office)",
      enLabel: "Interview Format",
      exampleValue: "Google Meet",
    },
    {
      key: "interview_link",
      category: "interview",
      viLabel: "Đường dẫn cuộc họp / Địa chỉ",
      enLabel: "Interview Link / Location",
      exampleValue: "https://meet.google.com/xyz-abcd-efg",
    },
    {
      key: "interview_link_href",
      category: "interview",
      viLabel: "URL liên kết cuộc họp / Google Maps",
      enLabel: "Meeting / Google Maps URL",
      exampleValue: "https://meet.google.com/xyz-abcd-efg",
    },
    {
      key: "interviewer_name",
      category: "interview",
      viLabel: "Người phỏng vấn",
      enLabel: "Interviewer Name",
      exampleValue: "Sarah Chen (Tech Lead)",
    },
    {
      key: "start_date",
      category: "custom",
      viLabel: "Ngày bắt đầu nhận việc",
      enLabel: "Start Date",
      exampleValue: "01/10/2026",
    },
    {
      key: "salary",
      category: "custom",
      viLabel: "Mức lương chính thức",
      enLabel: "Official Salary",
      exampleValue: "$3,200 / month",
    },
  ];

export interface TemplateDefinition {
  type: EmailTemplateType;
  name: string;
  subject: string;
  body: string;
  variables: string[];
}

export interface EmailTemplate {
  id: string;
  type: EmailTemplateType;
  name: string;
  subject: string;
  body: string;
  enabled: boolean;
  isSystem?: boolean;
  variables: string[];
  createdAt?: string | Date;
  updatedAt?: string | Date;
}

export interface EmailFlowConfig {
  id: string;
  organizationId: string;
  flowKey: EmailFlowKey;
  templateId: string | null;
  enabled: boolean;
  template?: EmailTemplate | null;
  createdAt?: string | Date;
  updatedAt?: string | Date;
}

export const DEFAULT_EMAIL_TEMPLATES: Record<EmailTemplateType, EmailTemplate> =
  {
    APPLICATION_CONFIRMATION: {
      id: "tpl-app-confirm",
      type: "APPLICATION_CONFIRMATION",
      name: "Application Confirmation",
      subject:
        "[Confirmation] Your application for {{job_title}} at {{company_name}}",
      body: `<p>Dear <strong>{{candidate_name}}</strong>,</p>
<p>Thank you for applying for the <strong>{{job_title}}</strong> position at <strong>{{company_name}}</strong>.</p>
<p>We have received your application and our hiring team is carefully reviewing your background and skills. If your profile aligns with our current requirements, we will reach out within 3 to 5 business days regarding next steps.</p>
<p>Best regards,<br><strong>{{company_name}} Recruiting Team</strong></p>`,
      enabled: true,
      variables: ["candidate_name", "job_title", "company_name"],
    },
    INTERVIEW_INVITATION: {
      id: "tpl-interview-invite",
      type: "INTERVIEW_INVITATION",
      name: "Interview Invitation",
      subject: "[Interview Invitation] {{job_title}} at {{company_name}}",
      body: `<p>Hi <strong>{{candidate_name}}</strong>,</p>
<p>After reviewing your application for the <strong>{{job_title}}</strong> role, <strong>{{company_name}}</strong> is pleased to invite you to an interview with our team.</p>
<p><strong>Interview details:</strong></p>
<ul>
  <li><strong>Time &amp; Date:</strong> {{interview_time}}, {{interview_date}}</li>
  <li><strong>Format:</strong> {{interview_format}}</li>
  <li><strong>Location / Meeting Link:</strong> <a href="{{interview_link_href}}">{{interview_link}}</a></li>
  <li><strong>Interviewer:</strong> {{interviewer_name}}</li>
</ul>
<p>Please reply to this email to confirm your availability or let us know if you need to reschedule.</p>
<p>Best regards,<br><strong>{{sender_name}} - {{company_name}}</strong></p>`,
      enabled: true,
      variables: [
        "candidate_name",
        "job_title",
        "company_name",
        "interview_date",
        "interview_time",
        "interview_format",
        "interview_link",
        "interviewer_name",
        "sender_name",
      ],
    },
    REJECTION: {
      id: "tpl-rejection",
      type: "REJECTION",
      name: "Application Update",
      subject:
        "Update on your application for {{job_title}} - {{company_name}}",
      body: `<p>Dear <strong>{{candidate_name}}</strong>,</p>
<p>On behalf of <strong>{{company_name}}</strong>, thank you for taking the time to apply for the <strong>{{job_title}}</strong> position.</p>
<p>Our hiring team carefully reviewed your background. Although we were impressed by your skills and accomplishments, we have decided to move forward with another candidate whose experience more closely aligns with our current team needs.</p>
<p>We truly appreciate the opportunity to learn about you and wish you every success in your career ahead.</p>
<p>Warm regards,<br><strong>{{company_name}} Recruiting Team</strong></p>`,
      enabled: true,
      variables: ["candidate_name", "job_title", "company_name"],
    },
    OFFER: {
      id: "tpl-offer",
      type: "OFFER",
      name: "Job Offer Letter",
      subject: "[Offer] Welcome to {{company_name}} — {{job_title}}",
      body: `<p>Dear <strong>{{candidate_name}}</strong>,</p>
<p>On behalf of <strong>{{company_name}}</strong>, we are thrilled to extend a formal job offer for the <strong>{{job_title}}</strong> position.</p>
<p>Throughout our interviews, our team was deeply impressed by your expertise and collaboration, and we are excited about the impact you will bring to our organization.</p>
<p>Details regarding compensation, benefits, and your proposed start date are outlined in the offer documentation. Please review and confirm your acceptance by the deadline specified.</p>
<p>We look forward to welcoming you to <strong>{{company_name}}</strong>!</p>
<p>Best regards,<br><strong>{{sender_name}} - {{company_name}}</strong></p>`,
      enabled: true,
      variables: ["candidate_name", "job_title", "company_name", "sender_name"],
    },
    CUSTOM: {
      id: "tpl-custom",
      type: "CUSTOM",
      name: "Custom Email",
      subject: "Regarding your career opportunity at {{company_name}}",
      body: `<p>Hi <strong>{{candidate_name}}</strong>,</p>
<p>I am {{sender_name}} from the recruiting team at <strong>{{company_name}}</strong>.</p>
<p>I am reaching out regarding your application for <strong>{{job_title}}</strong>...</p>
<p>Best regards,<br><strong>{{sender_name}} - {{company_name}}</strong></p>`,
      enabled: true,
      variables: ["candidate_name", "job_title", "company_name", "sender_name"],
    },
  };

export const DEFAULT_TEMPLATES: TemplateDefinition[] = Object.values(
  DEFAULT_EMAIL_TEMPLATES,
).map((tpl) => ({
  type: tpl.type,
  name: tpl.name,
  subject: tpl.subject,
  body: tpl.body,
  variables: tpl.variables,
}));

export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function interpolateTemplateTokens(
  template: string,
  variables: Record<string, string | number | undefined | null>,
  formatValue: (raw: string) => string,
): string {
  return template.replace(/\{\{\s*([a-zA-Z0-9_.]+)\s*\}\}/g, (_, key) => {
    return variables[key] !== undefined && variables[key] !== null
      ? formatValue(String(variables[key]))
      : `{{${key}}}`;
  });
}

export function interpolateEmail(
  template: string,
  variables: Record<string, string | number | undefined | null>,
): string {
  return interpolateTemplateTokens(template, variables, escapeHtml);
}

/**
 * Interpolates plain-text email subjects without HTML entity escaping while stripping CR/LF
 * sequences to prevent email header injection.
 */
export function interpolateEmailSubject(
  template: string,
  variables: Record<string, string | number | undefined | null>,
): string {
  return interpolateTemplateTokens(template, variables, (raw) => raw)
    .replace(/[\r\n]+/g, " ")
    .trim();
}
