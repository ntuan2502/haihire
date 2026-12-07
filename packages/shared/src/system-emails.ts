import { BRAND_CONFIG } from "./brand";
import { escapeHtml, interpolateEmailSubject } from "./email-templates";

export const EMAIL_SHELL_MARKER = "<!-- haihire-email-shell -->";

export type EmailLocale = "vi" | "en";

export const SYSTEM_EMAIL_KEYS = [
  "WORKSPACE_INVITATION",
  "ORGANIZATION_TEST_EMAIL",
  "SYSTEM_TEST_EMAIL",
] as const;

export type SystemEmailKey = (typeof SYSTEM_EMAIL_KEYS)[number];

export interface RenderEmailDocumentOptions {
  bodyHtml: string;
  brandName?: string;
  preheader?: string;
  footerText?: string;
  locale?: EmailLocale;
}

export interface RenderedEmail {
  subject: string;
  html: string;
}

export interface WorkspaceInvitationEmailParams {
  organizationName: string;
  inviterName: string;
  roleLabel: string;
  joinUrl: string;
  expiresInDays: number | null;
  locale?: EmailLocale;
}

export interface OrganizationTestEmailParams {
  organizationName?: string;
  provider: string;
  fromName: string;
  fromEmail: string;
  locale?: EmailLocale;
}

export interface SystemTestEmailParams {
  provider: string;
  fromName: string;
  fromEmail: string;
  locale?: EmailLocale;
}

export interface SystemEmailPreviewOptions {
  locale?: EmailLocale;
  organizationName?: string;
  fromName?: string;
  fromEmail?: string;
  provider?: string;
}

export interface SystemEmailPreviewResult {
  key: SystemEmailKey;
  subject: string;
  html: string;
  senderName: string;
  senderEmail: string;
  recipientName: string;
  recipientEmail: string;
}

export function resolveEmailLocale(raw?: string | null): EmailLocale {
  return raw?.trim().toLowerCase().startsWith("en") ? "en" : "vi";
}

function sanitizeEmailActionUrl(url: string): string {
  const trimmed = url.trim();
  return /^https?:\/\//i.test(trimmed) ? trimmed : "#";
}

/**
 * Wraps an email body fragment inside HaiHire's table-based inline-CSS email
 * shell so sent emails and UI live previews render identically across mail clients.
 * Already-wrapped documents pass through unchanged (idempotent).
 */
export function renderEmailDocument(
  options: RenderEmailDocumentOptions,
): string {
  const { bodyHtml, brandName, preheader, footerText } = options;
  if (
    bodyHtml.includes(EMAIL_SHELL_MARKER) ||
    /^\s*<!doctype\s+html/i.test(bodyHtml)
  ) {
    return bodyHtml;
  }

  const locale: EmailLocale = resolveEmailLocale(options.locale);
  const safeBrand = escapeHtml(brandName?.trim() || BRAND_CONFIG.name);
  const defaultFooter =
    locale === "en"
      ? `Automated message sent via ${BRAND_CONFIG.name}. Please do not reply unless instructed.`
      : `Email tự động được gửi qua ${BRAND_CONFIG.name}.`;
  const safeFooter = escapeHtml(footerText?.trim() || defaultFooter);
  const safeCopyright = escapeHtml(`© ${BRAND_CONFIG.name}`);
  const preheaderHtml = preheader?.trim()
    ? `<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:#f8fafc;opacity:0;">${escapeHtml(preheader.trim())}</div>`
    : "";

  return [
    "<!doctype html>",
    `<html lang="${locale}">`,
    "<head>",
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width,initial-scale=1.0">',
    '<meta name="color-scheme" content="light">',
    '<meta name="supported-color-schemes" content="light">',
    EMAIL_SHELL_MARKER,
    `<title>${safeBrand}</title>`,
    "</head>",
    '<body style="margin:0;padding:0;background-color:#f8fafc;color:#0f172a;-webkit-font-smoothing:antialiased;">',
    preheaderHtml,
    '<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:#f8fafc;padding:24px 12px;">',
    "<tr>",
    '<td align="center" valign="top">',
    '<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:600px;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">',
    "<tr>",
    "<td style=\"padding:18px 28px;border-bottom:1px solid #e2e8f0;background-color:#ffffff;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;\">",
    `<span style="display:inline-block;font-size:16px;font-weight:700;letter-spacing:-0.01em;color:#0f172a;">${safeBrand}</span>`,
    "</td>",
    "</tr>",
    "<tr>",
    "<td style=\"padding:28px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:14px;line-height:1.65;color:#0f172a;word-break:break-word;\">",
    bodyHtml,
    "</td>",
    "</tr>",
    "<tr>",
    "<td style=\"padding:16px 28px;border-top:1px solid #e2e8f0;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:12px;line-height:1.5;color:#64748b;\">",
    `<p style="margin:0 0 4px 0;">${safeFooter}</p>`,
    `<p style="margin:0;color:#94a3b8;">${safeCopyright}</p>`,
    "</td>",
    "</tr>",
    "</table>",
    "</td>",
    "</tr>",
    "</table>",
    "</body>",
    "</html>",
  ].join("\n");
}

/**
 * Redacts one-time invitation and password-reset tokens before persisting
 * rendered email HTML into `EmailLog` rows.
 */
export function redactSensitiveEmailHtml(html: string): string {
  return html
    .replace(/(\/auth\/join\/)[A-Za-z0-9._~-]+/gi, "$1[REDACTED]")
    .replace(/(\/auth\/reset-password\/)[A-Za-z0-9._~-]+/gi, "$1[REDACTED]");
}

function formatInvitationExpiryCopy(
  expiresInDays: number | null,
  locale: EmailLocale,
): string {
  if (expiresInDays === null) {
    return locale === "en"
      ? "This invitation link does not expire and can be used once."
      : "Liên kết mời này không giới hạn thời gian và chỉ sử dụng một lần.";
  }
  if (locale === "en") {
    const unit = expiresInDays === 1 ? "day" : "days";
    return `This invitation link expires in ${expiresInDays} ${unit} and can be used once.`;
  }
  return `Liên kết mời này có hiệu lực trong ${expiresInDays} ngày và chỉ sử dụng một lần.`;
}

function renderSummaryRows(
  rows: ReadonlyArray<{ label: string; value: string }>,
): string {
  const rowHtml = rows
    .map(
      ({ label, value }) =>
        `<tr>
          <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;color:#64748b;font-size:13px;width:38%;vertical-align:top;">${escapeHtml(label)}</td>
          <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;color:#0f172a;font-size:13px;font-weight:600;word-break:break-word;">${escapeHtml(value)}</td>
        </tr>`,
    )
    .join("");

  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:16px 0;border:1px solid #e2e8f0;border-radius:8px;border-collapse:separate;overflow:hidden;background-color:#f8fafc;">
    ${rowHtml}
  </table>`;
}

export function renderWorkspaceInvitationEmail(
  params: WorkspaceInvitationEmailParams,
): RenderedEmail {
  const locale = resolveEmailLocale(params.locale);
  const safeOrg = escapeHtml(params.organizationName);
  const safeInviter = escapeHtml(params.inviterName);
  const safeRole = escapeHtml(params.roleLabel);
  const safeUrl = escapeHtml(sanitizeEmailActionUrl(params.joinUrl));
  const expiryText = escapeHtml(
    formatInvitationExpiryCopy(params.expiresInDays, locale),
  );

  const subject = interpolateEmailSubject(
    locale === "en"
      ? "Invitation to join {{org}} on {{brand}}"
      : "Lời mời tham gia {{org}} trên {{brand}}",
    {
      org: params.organizationName,
      brand: BRAND_CONFIG.name,
    },
  );

  const bodyHtml =
    locale === "en"
      ? `<p style="margin:0 0 14px 0;">Hello,</p>
<p style="margin:0 0 14px 0;"><strong>${safeInviter}</strong> has invited you to join <strong>${safeOrg}</strong> on ${escapeHtml(BRAND_CONFIG.name)} with the role <span style="display:inline-block;padding:2px 8px;border-radius:9999px;background-color:#f1f5f9;border:1px solid #cbd5e1;color:#0f172a;font-size:12px;font-weight:600;">${safeRole}</span>.</p>
<p style="margin:22px 0;">
  <a href="${safeUrl}" style="display:inline-block;padding:12px 24px;border-radius:8px;background-color:#0f172a;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;">Accept Invitation</a>
</p>
<p style="margin:0 0 8px 0;font-size:13px;color:#475569;">${expiryText}</p>
<p style="margin:0 0 8px 0;font-size:12px;color:#64748b;">If the button above does not work, copy and paste this link into your browser:</p>
<p style="margin:0 0 16px 0;padding:10px 12px;border-radius:6px;background-color:#f8fafc;border:1px solid #e2e8f0;font-size:12px;color:#0284c7;word-break:break-all;">${safeUrl}</p>
<p style="margin:0;font-size:12px;color:#64748b;">If you did not expect this invitation, you can safely ignore this email.</p>`
      : `<p style="margin:0 0 14px 0;">Xin chào,</p>
<p style="margin:0 0 14px 0;"><strong>${safeInviter}</strong> đã mời bạn tham gia tổ chức <strong>${safeOrg}</strong> trên ${escapeHtml(BRAND_CONFIG.name)} với vai trò <span style="display:inline-block;padding:2px 8px;border-radius:9999px;background-color:#f1f5f9;border:1px solid #cbd5e1;color:#0f172a;font-size:12px;font-weight:600;">${safeRole}</span>.</p>
<p style="margin:22px 0;">
  <a href="${safeUrl}" style="display:inline-block;padding:12px 24px;border-radius:8px;background-color:#0f172a;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;">Chấp nhận lời mời</a>
</p>
<p style="margin:0 0 8px 0;font-size:13px;color:#475569;">${expiryText}</p>
<p style="margin:0 0 8px 0;font-size:12px;color:#64748b;">Nếu nút phía trên không hoạt động, hãy sao chép và mở đường dẫn sau trên trình duyệt:</p>
<p style="margin:0 0 16px 0;padding:10px 12px;border-radius:6px;background-color:#f8fafc;border:1px solid #e2e8f0;font-size:12px;color:#0284c7;word-break:break-all;">${safeUrl}</p>
<p style="margin:0;font-size:12px;color:#64748b;">Nếu bạn không mong đợi lời mời này, vui lòng bỏ qua email.</p>`;

  return {
    subject,
    html: renderEmailDocument({
      bodyHtml,
      brandName: params.organizationName || BRAND_CONFIG.name,
      preheader: subject,
      locale,
    }),
  };
}

export function renderOrganizationTestEmail(
  params: OrganizationTestEmailParams,
): RenderedEmail {
  const locale = resolveEmailLocale(params.locale);
  const subject = interpolateEmailSubject(
    locale === "en"
      ? "[Test] Workspace email delivery check - {{fromName}}"
      : "[Test] Kiểm tra kết nối gửi email - {{fromName}}",
    { fromName: params.fromName },
  );

  const summaryTable = renderSummaryRows([
    {
      label: locale === "en" ? "Provider" : "Nhà cung cấp",
      value: params.provider,
    },
    {
      label: locale === "en" ? "From Name" : "Tên người gửi",
      value: params.fromName,
    },
    {
      label: locale === "en" ? "From Email" : "Email người gửi",
      value: params.fromEmail,
    },
  ]);

  const bodyHtml =
    locale === "en"
      ? `<h2 style="margin:0 0 12px 0;font-size:18px;font-weight:700;color:#0284c7;">Workspace email configuration verified</h2>
<p style="margin:0 0 12px 0;">This email was dispatched by the ATS to verify your workspace email delivery configuration.</p>
<p style="margin:0 0 4px 0;font-weight:600;">Active settings:</p>
${summaryTable}`
      : `<h2 style="margin:0 0 12px 0;font-size:18px;font-weight:700;color:#0284c7;">Kiểm tra cấu hình Email thành công</h2>
<p style="margin:0 0 12px 0;">Email này được gửi từ hệ thống ATS để xác thực cấu hình gửi thư của tổ chức.</p>
<p style="margin:0 0 4px 0;font-weight:600;">Cấu hình hiện tại:</p>
${summaryTable}`;

  return {
    subject,
    html: renderEmailDocument({
      bodyHtml,
      brandName: params.organizationName?.trim() || params.fromName,
      preheader: subject,
      locale,
    }),
  };
}

export function renderSystemTestEmail(
  params: SystemTestEmailParams,
): RenderedEmail {
  const locale = resolveEmailLocale(params.locale);
  const subject = interpolateEmailSubject(
    locale === "en"
      ? "[System Test] Platform email delivery check - {{fromName}}"
      : "[System Test] Kiểm tra kết nối gửi Email Hệ thống - {{fromName}}",
    { fromName: params.fromName },
  );

  const summaryTable = renderSummaryRows([
    {
      label: locale === "en" ? "Provider" : "Nhà cung cấp",
      value: params.provider,
    },
    {
      label: locale === "en" ? "From Name" : "Tên người gửi",
      value: params.fromName,
    },
    {
      label: locale === "en" ? "From Email" : "Email người gửi",
      value: params.fromEmail,
    },
  ]);

  const bodyHtml =
    locale === "en"
      ? `<h2 style="margin:0 0 12px 0;font-size:18px;font-weight:700;color:#0284c7;">Platform system email check succeeded</h2>
<p style="margin:0 0 12px 0;">This message validates platform-level environment email delivery settings.</p>
<p style="margin:0 0 4px 0;font-weight:600;">Current environment configuration:</p>
${summaryTable}`
      : `<h2 style="margin:0 0 12px 0;font-size:18px;font-weight:700;color:#0284c7;">Kiểm tra cấu hình System Email thành công</h2>
<p style="margin:0 0 12px 0;">Email này được gửi từ cấp độ toàn hệ thống (System Level) để xác thực cấu hình môi trường.</p>
<p style="margin:0 0 4px 0;font-weight:600;">Cấu hình hiện tại:</p>
${summaryTable}`;

  return {
    subject,
    html: renderEmailDocument({
      bodyHtml,
      brandName: params.fromName,
      preheader: subject,
      locale,
    }),
  };
}

/**
 * Generates an accurate rendered email preview for the UI.
 * `SYSTEM_TEST_EMAIL` always uses static placeholder configuration so server
 * environment values are never exposed to workspace admins.
 */
export function getSystemEmailPreview(
  key: SystemEmailKey,
  options?: SystemEmailPreviewOptions,
): SystemEmailPreviewResult {
  const locale = resolveEmailLocale(options?.locale);
  const orgName = options?.organizationName?.trim() || BRAND_CONFIG.name;
  const orgFromName = options?.fromName?.trim() || orgName;
  const orgFromEmail =
    options?.fromEmail?.trim() || `careers@${BRAND_CONFIG.domain}`;
  const orgProvider = options?.provider?.trim() || "SIMULATED";

  switch (key) {
    case "WORKSPACE_INVITATION": {
      const rendered = renderWorkspaceInvitationEmail({
        organizationName: orgName,
        inviterName: locale === "en" ? "Alex Nguyen" : "Nguyễn Minh Anh",
        roleLabel: "RECRUITER",
        joinUrl: `https://${BRAND_CONFIG.domain}/auth/join/sample-invite-token`,
        expiresInDays: 7,
        locale,
      });
      return {
        key,
        subject: rendered.subject,
        html: rendered.html,
        senderName: BRAND_CONFIG.systemEmailFromName,
        senderEmail: `noreply@${BRAND_CONFIG.domain}`,
        recipientName:
          locale === "en" ? "Invited Teammate" : "Thành viên được mời",
        recipientEmail: "teammate@example.com",
      };
    }
    case "ORGANIZATION_TEST_EMAIL": {
      const rendered = renderOrganizationTestEmail({
        organizationName: orgName,
        provider: orgProvider,
        fromName: orgFromName,
        fromEmail: orgFromEmail,
        locale,
      });
      return {
        key,
        subject: rendered.subject,
        html: rendered.html,
        senderName: orgFromName,
        senderEmail: orgFromEmail,
        recipientName:
          locale === "en" ? "Workspace Admin" : "Quản trị viên tổ chức",
        recipientEmail: "admin@example.com",
      };
    }
    case "SYSTEM_TEST_EMAIL": {
      const placeholderFromName = BRAND_CONFIG.systemEmailFromName;
      const placeholderFromEmail = "noreply@haihire.internal";
      const rendered = renderSystemTestEmail({
        provider: "SMTP",
        fromName: placeholderFromName,
        fromEmail: placeholderFromEmail,
        locale,
      });
      return {
        key,
        subject: rendered.subject,
        html: rendered.html,
        senderName: placeholderFromName,
        senderEmail: placeholderFromEmail,
        recipientName: "System Administrator",
        recipientEmail: "operator@example.com",
      };
    }
  }
}
