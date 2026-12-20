import {
  EmailFlowKey as PrismaEmailFlowKey,
  EmailTemplateType as PrismaEmailTemplateType,
  Prisma,
} from "@prisma/client";
import type { OrgLanguage } from "@haihire/shared";
import type { SeedClock } from "./seed-time.util.ts";

export interface BuiltEmailTemplateSeed {
  id: string;
  organizationId: string;
  type: PrismaEmailTemplateType;
  name: string;
  subject: string;
  body: string;
  enabled: boolean;
  isSystem: boolean;
  variables: Prisma.InputJsonValue;
  createdAt: Date;
  updatedAt: Date;
}

export function buildLocalizedEmailTemplates(
  orgIdx: 1 | 2,
  organizationId: string,
  locale: OrgLanguage,
  clock: SeedClock,
  detUuid: (
    ns: string,
    orgIdx: number,
    itemIdx: number,
    subIdx?: number,
  ) => string,
  ns: string,
): BuiltEmailTemplateSeed[] {
  const isVi = locale === "vi";
  const createdAt = clock.daysAgo(85);
  const updatedAt = clock.daysAgo(14);
  const standardVars = [
    "candidateName",
    "jobTitle",
    "companyName",
    "interviewDate",
    "interviewTime",
    "interviewLink",
  ];

  const rows: Array<{
    type: PrismaEmailTemplateType;
    name: string;
    subject: string;
    body: string;
    enabled: boolean;
    isSystem: boolean;
  }> = isVi
    ? [
        {
          type: PrismaEmailTemplateType.APPLICATION_CONFIRMATION,
          name: "Xác nhận nhận hồ sơ (Mặc định)",
          subject:
            "[{{companyName}}] Xác nhận đã nhận hồ sơ vị trí {{jobTitle}}",
          body: "<p>Chào {{candidateName}},</p><p>Cảm ơn bạn đã ứng tuyển vị trí <strong>{{jobTitle}}</strong> tại {{companyName}}. Đội ngũ tuyển dụng sẽ xem xét hồ sơ và phản hồi trong vòng 3–5 ngày làm việc.</p>",
          enabled: true,
          isSystem: true,
        },
        {
          type: PrismaEmailTemplateType.INTERVIEW_INVITATION,
          name: "Thư mời phỏng vấn (Mặc định)",
          subject: "[{{companyName}}] Thư mời phỏng vấn vị trí {{jobTitle}}",
          body: "<p>Chào {{candidateName}},</p><p>Chúng tôi trân trọng mời bạn tham dự buổi phỏng vấn vị trí <strong>{{jobTitle}}</strong> vào ngày {{interviewDate}} lúc {{interviewTime}}.</p><p>Link/Địa điểm: {{interviewLink}}</p>",
          enabled: true,
          isSystem: true,
        },
        {
          type: PrismaEmailTemplateType.OFFER,
          name: "Thư mời nhận việc (Offer)",
          subject:
            "[{{companyName}}] Chúc mừng! Thư mời nhận việc vị trí {{jobTitle}}",
          body: "<p>Chào {{candidateName}},</p><p>Chúc mừng bạn đã vượt qua các vòng phỏng vấn cho vị trí <strong>{{jobTitle}}</strong>. Vui lòng xem chi tiết đề nghị đãi ngộ đính kèm và phản hồi trong 3 ngày làm việc.</p>",
          enabled: true,
          isSystem: true,
        },
        {
          type: PrismaEmailTemplateType.REJECTION,
          name: "Thông báo kết quả ứng tuyển",
          subject:
            "[{{companyName}}] Cập nhật kết quả ứng tuyển vị trí {{jobTitle}}",
          body: "<p>Chào {{candidateName}},</p><p>Cảm ơn bạn đã dành thời gian quan tâm đến vị trí <strong>{{jobTitle}}</strong>. Rất tiếc hiện tại hồ sơ chưa hoàn toàn phù hợp. Chúng tôi sẽ lưu thông tin cho các cơ hội tiếp theo.</p>",
          enabled: true,
          isSystem: true,
        },
        {
          type: PrismaEmailTemplateType.CUSTOM,
          name: "Nhắc lịch làm bài kiểm tra kỹ thuật",
          subject:
            "[{{companyName}}] Bài đánh giá kỹ thuật vị trí {{jobTitle}}",
          body: "<p>Chào {{candidateName}},</p><p>Đây là email gửi đề bài đánh giá kỹ thuật cho vị trí <strong>{{jobTitle}}</strong>. Vui lòng hoàn thành và gửi lại trong 48 giờ.</p>",
          enabled: true,
          isSystem: false,
        },
        {
          type: PrismaEmailTemplateType.CUSTOM,
          name: "Mẫu follow-up nguồn nhân tài (Tạm tắt)",
          subject: "[{{companyName}}] Kết nối cơ hội mới phù hợp với bạn",
          body: "<p>Chào {{candidateName}},</p><p>Chúng tôi vừa mở thêm một số vị trí mới có thể phù hợp với định hướng nghề nghiệp của bạn.</p>",
          enabled: false,
          isSystem: false,
        },
      ]
    : [
        {
          type: PrismaEmailTemplateType.APPLICATION_CONFIRMATION,
          name: "Application Confirmation (Default)",
          subject:
            "[{{companyName}}] We received your application for {{jobTitle}}",
          body: "<p>Hi {{candidateName}},</p><p>Thank you for applying to <strong>{{jobTitle}}</strong> at {{companyName}}. Our recruiting team will review your profile and follow up within 3–5 business days.</p>",
          enabled: true,
          isSystem: true,
        },
        {
          type: PrismaEmailTemplateType.INTERVIEW_INVITATION,
          name: "Interview Invitation (Default)",
          subject: "[{{companyName}}] Interview invitation for {{jobTitle}}",
          body: "<p>Hi {{candidateName}},</p><p>We would love to invite you to interview for <strong>{{jobTitle}}</strong> on {{interviewDate}} at {{interviewTime}}.</p><p>Meeting link / location: {{interviewLink}}</p>",
          enabled: true,
          isSystem: true,
        },
        {
          type: PrismaEmailTemplateType.OFFER,
          name: "Job Offer Letter",
          subject: "[{{companyName}}] Offer letter for {{jobTitle}}",
          body: "<p>Hi {{candidateName}},</p><p>Congratulations! We are excited to extend an offer for the <strong>{{jobTitle}}</strong> position. Please review the details and reply within 3 business days.</p>",
          enabled: true,
          isSystem: true,
        },
        {
          type: PrismaEmailTemplateType.REJECTION,
          name: "Application Status Update",
          subject: "[{{companyName}}] Update on your {{jobTitle}} application",
          body: "<p>Hi {{candidateName}},</p><p>Thank you for your time interviewing for <strong>{{jobTitle}}</strong>. At this time we are moving forward with other candidates, and we will keep your profile in mind for future openings.</p>",
          enabled: true,
          isSystem: true,
        },
        {
          type: PrismaEmailTemplateType.CUSTOM,
          name: "Technical Assessment Follow-Up",
          subject: "[{{companyName}}] Take-home assessment for {{jobTitle}}",
          body: "<p>Hi {{candidateName}},</p><p>Please find your take-home technical assessment for <strong>{{jobTitle}}</strong>. Kindly submit your work within 48 hours.</p>",
          enabled: true,
          isSystem: false,
        },
        {
          type: PrismaEmailTemplateType.CUSTOM,
          name: "Talent Pool Re-Engagement (Disabled)",
          subject: "[{{companyName}}] New roles that match your profile",
          body: "<p>Hi {{candidateName}},</p><p>We just opened new positions that may align with your background.</p>",
          enabled: false,
          isSystem: false,
        },
      ];

  return rows.map((row, idx) => ({
    id: detUuid(ns, orgIdx, idx + 1),
    organizationId,
    type: row.type,
    name: row.name,
    subject: row.subject,
    body: row.body,
    enabled: row.enabled,
    isSystem: row.isSystem,
    variables: standardVars as unknown as Prisma.InputJsonValue,
    createdAt,
    updatedAt,
  }));
}

export function buildEmailFlowConfigsSeed(
  orgIdx: 1 | 2,
  organizationId: string,
  templates: readonly BuiltEmailTemplateSeed[],
  clock: SeedClock,
  detUuid: (
    ns: string,
    orgIdx: number,
    itemIdx: number,
    subIdx?: number,
  ) => string,
  ns: string,
): Prisma.EmailFlowConfigCreateManyInput[] {
  const byType = new Map<PrismaEmailTemplateType, string>();
  for (const t of templates) {
    if (!byType.has(t.type)) byType.set(t.type, t.id);
  }

  const flows: Array<{
    flowKey: PrismaEmailFlowKey;
    templateType: PrismaEmailTemplateType;
    enabled: boolean;
  }> = [
    {
      flowKey: PrismaEmailFlowKey.APPLICATION_RECEIVED,
      templateType: PrismaEmailTemplateType.APPLICATION_CONFIRMATION,
      enabled: true,
    },
    {
      flowKey: PrismaEmailFlowKey.INTERVIEW_SCHEDULED,
      templateType: PrismaEmailTemplateType.INTERVIEW_INVITATION,
      enabled: true,
    },
    {
      flowKey: PrismaEmailFlowKey.APPLICATION_OFFER,
      templateType: PrismaEmailTemplateType.OFFER,
      enabled: orgIdx === 1,
    },
    {
      flowKey: PrismaEmailFlowKey.APPLICATION_REJECTED,
      templateType: PrismaEmailTemplateType.REJECTION,
      enabled: false,
    },
  ];

  return flows.map((flow, idx) => ({
    id: detUuid(ns, orgIdx, idx + 1),
    organizationId,
    flowKey: flow.flowKey,
    templateId: byType.get(flow.templateType) ?? null,
    enabled: flow.enabled,
    createdAt: clock.daysAgo(80),
    updatedAt: clock.daysAgo(5),
  }));
}

export interface EmailLogSeedRef {
  applicationId: string;
  candidateId: string;
  candidateName: string;
  candidateEmail: string;
  jobTitle: string;
  createdAt: Date;
}

export function buildEmailLogsSeed(
  orgIdx: 1 | 2,
  organizationId: string,
  fromName: string,
  fromEmail: string,
  locale: OrgLanguage,
  templates: readonly BuiltEmailTemplateSeed[],
  refs: readonly EmailLogSeedRef[],
  clock: SeedClock,
  detUuid: (
    ns: string,
    orgIdx: number,
    itemIdx: number,
    subIdx?: number,
  ) => string,
): Prisma.EmailLogCreateManyInput[] {
  const isVi = locale === "vi";
  const logs: Prisma.EmailLogCreateManyInput[] = [];
  const activeRefs = refs.slice(0, Math.min(18, refs.length));
  const statuses = ["SENT", "SIMULATED", "FAILED"] as const;

  activeRefs.forEach((ref, idx) => {
    const tpl = templates[idx % Math.min(5, templates.length)];
    const status = idx % 6 === 5 ? "FAILED" : statuses[idx % 2];
    const sentAt = clock.clampBetween(
      new Date(ref.createdAt.getTime() + (idx + 1) * 3_600_000),
      ref.createdAt,
      clock.now(),
    );

    logs.push({
      id: detUuid("1006", orgIdx, idx + 1),
      scope: "ORGANIZATION",
      organizationId,
      candidateId: ref.candidateId,
      applicationId: ref.applicationId,
      templateId: tpl.id,
      templateName: tpl.name,
      senderId: null,
      senderName: fromName,
      senderEmail: fromEmail,
      recipientEmail: ref.candidateEmail,
      recipientName: ref.candidateName,
      templateType: tpl.type,
      subject: tpl.subject
        .replace(/\{\{companyName\}\}/g, orgIdx === 1 ? "Demo 1" : "Demo 2")
        .replace(/\{\{jobTitle\}\}/g, ref.jobTitle),
      body: tpl.body
        .replace(/\{\{candidateName\}\}/g, ref.candidateName)
        .replace(/\{\{jobTitle\}\}/g, ref.jobTitle)
        .replace(/\{\{companyName\}\}/g, orgIdx === 1 ? "Demo 1" : "Demo 2"),
      status,
      errorMessage:
        status === "FAILED"
          ? "550 5.1.1 Mailbox unavailable (temporary SMTP bounce)"
          : null,
      sentAt,
      createdAt: sentAt,
      updatedAt: sentAt,
    });
  });

  // Add 2 SYSTEM-scope logs for Demo 1 only (to avoid duplicates across orgs)
  if (orgIdx === 1) {
    for (let s = 0; s < 2; s++) {
      const sentAt = clock.daysAgo(4 + s * 6);
      logs.push({
        id: detUuid("1006", 1, 90 + s),
        scope: "SYSTEM",
        organizationId: null,
        candidateId: null,
        applicationId: null,
        templateId: null,
        templateName: isVi
          ? "Thông báo bảo mật hệ thống"
          : "System Security Notice",
        senderId: null,
        senderName: "HaiHire Platform",
        senderEmail: "no-reply@haihire.vn",
        recipientEmail: "admin@tun.io.vn",
        recipientName: "Admin Demo",
        templateType: PrismaEmailTemplateType.CUSTOM,
        subject:
          s === 0
            ? "[HaiHire] Cảnh báo đăng nhập mới từ thiết bị khác"
            : "[HaiHire] Tóm tắt hệ thống hàng tuần",
        body:
          s === 0
            ? "<p>Tài khoản của bạn vừa đăng nhập từ trình duyệt Chrome trên Windows.</p>"
            : "<p>Báo cáo tổng hợp hiệu suất hệ thống tuần qua đã sẵn sàng.</p>",
        status: s === 0 ? "SENT" : "SIMULATED",
        errorMessage: null,
        sentAt,
        createdAt: sentAt,
        updatedAt: sentAt,
      });
    }
  }

  return logs;
}
