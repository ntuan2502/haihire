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
      exampleValue: "Nguyễn Văn An",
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
      exampleValue: "Kỹ thuật (Engineering)",
    },
    {
      key: "job_location",
      category: "job",
      viLabel: "Địa điểm làm việc",
      enLabel: "Work Location",
      exampleValue: "Hà Nội / Remote",
    },
    {
      key: "job_salary",
      category: "job",
      viLabel: "Mức lương dự kiến",
      enLabel: "Salary Range",
      exampleValue: "35,000,000 - 45,000,000 VND",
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
      exampleValue: "Ban Tuyển dụng",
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
      exampleValue: "Trần Minh (Tech Lead)",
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
      exampleValue: "40,000,000 VND",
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
      name: "Xác nhận nộp hồ sơ thành công",
      subject:
        "[Xác nhận] Hồ sơ ứng tuyển vị trí {{job_title}} tại {{company_name}}",
      body: `<p>Kính gửi <strong>{{candidate_name}}</strong>,</p>
<p>Cảm ơn bạn đã quan tâm và ứng tuyển vào vị trí <strong>{{job_title}}</strong> tại <strong>{{company_name}}</strong>.</p>
<p>Chúng tôi đã tiếp nhận hồ sơ ứng tuyển của bạn. Đội ngũ tuyển dụng sẽ tiến hành đánh giá chi tiết kinh nghiệm và kỹ năng của bạn. Nếu hồ sơ của bạn phù hợp với tiêu chí tuyển dụng, chúng tôi sẽ liên hệ trong vòng 3 - 5 ngày làm việc để trao đổi về bước tiếp theo.</p>
<p>Chúc bạn một ngày làm việc hiệu quả và nhiều niềm vui!</p>
<p>Trân trọng,<br><strong>Đội ngũ Tuyển dụng {{company_name}}</strong></p>`,
      enabled: true,
      variables: ["candidate_name", "job_title", "company_name"],
    },
    INTERVIEW_INVITATION: {
      id: "tpl-interview-invite",
      type: "INTERVIEW_INVITATION",
      name: "Thư mời tham gia phỏng vấn",
      subject: "[Thư mời phỏng vấn] Vị trí {{job_title}} - {{company_name}}",
      body: `<p>Chào <strong>{{candidate_name}}</strong>,</p>
<p>Sau khi xem xét hồ sơ ứng tuyển của bạn cho vị trí <strong>{{job_title}}</strong>, <strong>{{company_name}}</strong> rất ấn tượng với những kinh nghiệm của bạn và trân trọng mời bạn tham gia buổi phỏng vấn tiếp theo.</p>
<p><strong>Thông tin chi tiết buổi phỏng vấn:</strong></p>
<ul>
  <li><strong>Thời gian:</strong> {{interview_time}}, Ngày {{interview_date}}</li>
  <li><strong>Hình thức:</strong> {{interview_format}}</li>
  <li><strong>Địa điểm / Link cuộc họp:</strong> <a href="{{interview_link_href}}">{{interview_link}}</a></li>
  <li><strong>Người phỏng vấn:</strong> {{interviewer_name}}</li>
</ul>
<p>Vui lòng phản hồi email này để xác nhận sự tham gia của bạn hoặc thông báo nếu bạn cần điều chỉnh lại lịch hẹn.</p>
<p>Trân trọng,<br><strong>{{sender_name}} - {{company_name}}</strong></p>`,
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
      name: "Thư thông báo kết quả tuyển dụng",
      subject:
        "Thông báo kết quả ứng tuyển vị trí {{job_title}} - {{company_name}}",
      body: `<p>Kính gửi <strong>{{candidate_name}}</strong>,</p>
<p>Thay mặt <strong>{{company_name}}</strong>, chúng tôi chân thành cảm ơn bạn đã dành thời gian và sự quan tâm đến cơ hội nghề nghiệp tại công ty chúng tôi cho vị trí <strong>{{job_title}}</strong>.</p>
<p>Hội đồng tuyển dụng đã xem xét rất kỹ lưỡng hồ sơ của bạn. Mặc dù ấn tượng với những thành tích và năng lực của bạn, chúng tôi rất tiếc phải thông báo rằng ở thời điểm hiện tại, chúng tôi đã chọn một ứng viên khác có lộ trình kinh nghiệm phù hợp hơn với các yêu cầu đặc thù của dự án.</p>
<p>Chúng tôi rất trân trọng cơ hội được tìm hiểu về bạn và hy vọng sẽ có dịp đồng hành cùng bạn ở những vị trí phù hợp trong tương lai.</p>
<p>Chúc bạn luôn gặt hái được nhiều thành công trên con đường sự nghiệp!</p>
<p>Trân trọng,<br><strong>Đội ngũ Tuyển dụng {{company_name}}</strong></p>`,
      enabled: true,
      variables: ["candidate_name", "job_title", "company_name"],
    },
    OFFER: {
      id: "tpl-offer",
      type: "OFFER",
      name: "Thư mời nhận việc (Job Offer)",
      subject:
        "[Chúc mừng] Thư mời nhận việc vị trí {{job_title}} tại {{company_name}}",
      body: `<p>Thân gửi <strong>{{candidate_name}}</strong>,</p>
<p>Thay mặt <strong>{{company_name}}</strong>, chúng tôi rất vui mừng và vinh hạnh được gửi đến bạn Thư mời nhận việc cho vị trí <strong>{{job_title}}</strong>.</p>
<p>Qua các vòng trao đổi và phỏng vấn, ban lãnh đạo và đội ngũ chuyên môn đánh giá rất cao năng lực cũng như sự phù hợp văn hóa của bạn với định hướng phát triển của công ty.</p>
<p>Chi tiết về mức đãi ngộ, chế độ phúc lợi và ngày bắt đầu nhận việc đã được đính kèm trong tài liệu Offer chi tiết. Vui lòng xem xét và phản hồi xác nhận trước ngày được nêu trong văn bản.</p>
<p>Chào mừng bạn gia nhập đại gia đình <strong>{{company_name}}</strong>!</p>
<p>Trân trọng,<br><strong>{{sender_name}} - {{company_name}}</strong></p>`,
      enabled: true,
      variables: ["candidate_name", "job_title", "company_name", "sender_name"],
    },
    CUSTOM: {
      id: "tpl-custom",
      type: "CUSTOM",
      name: "Email soạn thảo tùy chỉnh",
      subject: "Trao đổi về cơ hội nghề nghiệp tại {{company_name}}",
      body: `<p>Chào <strong>{{candidate_name}}</strong>,</p>
<p>Tôi là {{sender_name}} từ bộ phận tuyển dụng của <strong>{{company_name}}</strong>.</p>
<p>Tôi liên hệ với bạn liên quan đến hồ sơ ứng tuyển vị trí <strong>{{job_title}}</strong>...</p>
<p>Trân trọng,<br><strong>{{sender_name}} - {{company_name}}</strong></p>`,
      enabled: true,
      variables: ["candidate_name", "job_title", "company_name", "sender_name"],
    },
  };

export const DEFAULT_TEMPLATES: TemplateDefinition[] = (
  Object.keys(DEFAULT_EMAIL_TEMPLATES) as EmailTemplateType[]
).map((key) => {
  const tpl = DEFAULT_EMAIL_TEMPLATES[key];
  return {
    type: tpl.type,
    name: tpl.name,
    subject: tpl.subject,
    body: tpl.body,
    variables: tpl.variables,
  };
});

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
