import { BRAND_CONFIG } from "./brand";
import { escapeHtml, interpolateEmailSubject } from "./email-templates";

export const EMAIL_SHELL_MARKER = "<!-- haihire-email-shell -->";

export const SYSTEM_EMAIL_KEYS = [
  "WORKSPACE_INVITATION",
  "ORGANIZATION_TEST_EMAIL",
  "SYSTEM_TEST_EMAIL",
] as const;

export type SystemEmailKey = (typeof SYSTEM_EMAIL_KEYS)[number];

export type EmailDocumentKind = "automated" | "manual" | "system";

export interface RenderEmailDocumentOptions {
  bodyHtml: string;
  brandName?: string;
  organizationName?: string;
  preheader?: string;
  footerText?: string;
  emailKind?: EmailDocumentKind;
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
}

export interface OrganizationTestEmailParams {
  organizationName?: string;
  provider: string;
  fromName: string;
  fromEmail: string;
}

export interface SystemTestEmailParams {
  provider: string;
  fromName: string;
  fromEmail: string;
}

export interface EmailVerificationEmailParams {
  recipientName: string;
  verifyUrl: string;
  expiresInHours: number;
  locale?: string | null;
}

export interface PasswordResetEmailParams {
  recipientName: string;
  resetUrl: string;
  expiresInMinutes: number;
  locale?: string | null;
}

export interface SystemEmailPreviewOptions {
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

function sanitizeEmailActionUrl(url: string): string {
  const trimmed = url.trim();
  return /^https?:\/\//i.test(trimmed) ? trimmed : "#";
}

function isSafeClickableEmailHref(rawHref: string): boolean {
  const trimmed = rawHref.trim();
  if (!trimmed || trimmed.includes("{{") || trimmed.includes("}}")) {
    return false;
  }
  return /^(?:https?:\/\/|mailto:)/i.test(trimmed);
}

/**
 * Unwraps `<a>` elements whose `href` is empty, unresolved (`{{...}}`), or not an
 * `http://`, `https://`, or `mailto:` URL so plain-text addresses and broken
 * placeholders render as non-clickable text rather than broken links.
 */
export function sanitizeEmailAnchors(html: string): string {
  return html.replace(
    /<a\b[^>]*\bhref=(["'])([^"']*)\1[^>]*>([\s\S]*?)<\/a>/gi,
    (fullMatch, _quote: string, hrefValue: string, innerHtml: string) =>
      isSafeClickableEmailHref(hrefValue) ? fullMatch : innerHtml,
  );
}

/**
 * Upgrades legacy `<a href="{{interview_link}}">{{interview_link}}</a>` anchors in
 * customized DB templates to use `interview_link_href` (e.g. an optional Google Maps
 * URL for in-person interviews) when both variables are populated.
 */
export function applyInterviewMapHref(
  html: string,
  variables?: Record<string, string | number | undefined | null>,
): string {
  if (!variables) return html;
  const rawLabel = variables.interview_link;
  const rawHref = variables.interview_link_href;
  if (
    rawLabel === undefined ||
    rawLabel === null ||
    rawHref === undefined ||
    rawHref === null
  ) {
    return html;
  }
  const labelStr = String(rawLabel).trim();
  const hrefStr = String(rawHref).trim();
  if (!labelStr || !isSafeClickableEmailHref(hrefStr) || labelStr === hrefStr) {
    return html;
  }
  const escapedLabel = escapeHtml(labelStr);
  const escapedHref = escapeHtml(hrefStr);
  const regexFriendly = escapedLabel.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(
    `(<a\\b[^>]*\\bhref=)(["'])${regexFriendly}\\2([^>]*>${regexFriendly}<\\/a>)`,
    "gi",
  );
  return html.replace(pattern, `$1$2${escapedHref}$2$3`);
}

export function findUnresolvedTemplateVariables(text: string): string[] {
  const seen = new Set<string>();
  const matches = text.match(/\{\{\s*[a-zA-Z0-9_.]+\s*\}\}/g) ?? [];
  for (const token of matches) {
    seen.add(token.trim());
  }
  return Array.from(seen);
}

/**
 * Converts rendered email HTML into readable plain-text fallback (`text/plain`)
 * for multipart SMTP/Resend/SendGrid delivery.
 */
export function htmlToPlainText(html: string): string {
  let text = html
    .replace(/<head\b[\s\S]*?<\/head>/gi, "")
    .replace(/<style\b[\s\S]*?<\/style>/gi, "")
    .replace(/<script\b[\s\S]*?<\/script>/gi, "")
    .replace(/<div[^>]*display\s*:\s*none[^>]*>[\s\S]*?<\/div>/gi, "")
    .replace(/<!--[\s\S]*?-->/g, "");

  text = text.replace(
    /<a\b[^>]*\bhref=(["'])([^"']*)\1[^>]*>([\s\S]*?)<\/a>/gi,
    (_m, _q: string, href: string, inner: string) => {
      const label = inner.replace(/<[^>]+>/g, "").trim();
      const trimmedHref = href.trim();
      if (!isSafeClickableEmailHref(trimmedHref)) {
        return label;
      }
      if (!label || label === trimmedHref) {
        return trimmedHref;
      }
      return `${label} (${trimmedHref})`;
    },
  );

  text = text
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(?:p|div|h[1-6]|tr|table|ul|ol)>/gi, "\n")
    .replace(/<li\b[^>]*>/gi, "• ")
    .replace(/<\/li>/gi, "\n")
    .replace(/<[^>]+>/g, "");

  return text
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#039;/gi, "'")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function buildDefaultFooterCopy(
  emailKind: EmailDocumentKind,
  orgName: string,
): string {
  if (emailKind === "system") {
    return `Automated system email from ${BRAND_CONFIG.name}.`;
  }
  if (emailKind === "manual") {
    return `Message from ${orgName} · Sent via ${BRAND_CONFIG.name}.`;
  }
  return `Automated email from ${orgName} · Powered by ${BRAND_CONFIG.name}.`;
}

/**
 * Wraps an email body fragment inside HaiHire's table-based inline-CSS email
 * shell so sent emails and UI live previews render identically across mail clients.
 * Already-wrapped documents have their anchors sanitized and pass through unchanged.
 */
export function renderEmailDocument(
  options: RenderEmailDocumentOptions,
): string {
  const { bodyHtml, brandName, organizationName, preheader, footerText } =
    options;
  const sanitizedBody = sanitizeEmailAnchors(bodyHtml);
  if (
    sanitizedBody.includes(EMAIL_SHELL_MARKER) ||
    /^\s*<!doctype\s+html/i.test(sanitizedBody)
  ) {
    return sanitizedBody;
  }

  const emailKind: EmailDocumentKind = options.emailKind ?? "automated";
  const resolvedBrandName =
    brandName?.trim() || organizationName?.trim() || BRAND_CONFIG.name;
  const resolvedOrgName = organizationName?.trim() || resolvedBrandName;
  const safeBrand = escapeHtml(resolvedBrandName);
  const defaultFooter = buildDefaultFooterCopy(emailKind, resolvedOrgName);
  const safeFooter = escapeHtml(footerText?.trim() || defaultFooter);
  const copyrightOwner =
    emailKind === "system" ? BRAND_CONFIG.name : resolvedOrgName;
  const safeCopyright = escapeHtml(`© ${copyrightOwner}`);
  const preheaderHtml = preheader?.trim()
    ? `<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:#f8fafc;opacity:0;">${escapeHtml(preheader.trim())}</div>`
    : "";

  return [
    "<!doctype html>",
    '<html lang="en">',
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
    sanitizedBody,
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
 * Redacts one-time invitation, email-verification, and password-reset tokens
 * before persisting rendered email HTML into `EmailLog` rows.
 */
export function redactSensitiveEmailHtml(html: string): string {
  return html
    .replace(/(\/auth\/join\/)[A-Za-z0-9._~-]+/gi, "$1[REDACTED]")
    .replace(/(\/auth\/verify-email\/)[A-Za-z0-9._~-]+/gi, "$1[REDACTED]")
    .replace(/(\/auth\/reset-password\/)[A-Za-z0-9._~-]+/gi, "$1[REDACTED]");
}

function formatInvitationExpiryCopy(expiresInDays: number | null): string {
  if (expiresInDays === null) {
    return "This invitation link does not expire and can be used once.";
  }
  const unit = expiresInDays === 1 ? "day" : "days";
  return `This invitation link expires in ${expiresInDays} ${unit} and can be used once.`;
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
  const safeOrg = escapeHtml(params.organizationName);
  const safeInviter = escapeHtml(params.inviterName);
  const safeBrand = escapeHtml(BRAND_CONFIG.name);
  const safeRole = escapeHtml(params.roleLabel);
  const safeUrl = escapeHtml(sanitizeEmailActionUrl(params.joinUrl));
  const expiryText = escapeHtml(
    formatInvitationExpiryCopy(params.expiresInDays),
  );

  const subject = interpolateEmailSubject(
    "Invitation to join {{org}} on {{brand}}",
    {
      org: params.organizationName,
      brand: BRAND_CONFIG.name,
    },
  );

  const bodyHtml = `<p style="margin:0 0 14px 0;">Hello,</p>
<p style="margin:0 0 14px 0;"><strong>${safeInviter}</strong> has invited you to join <strong>${safeOrg}</strong> on ${safeBrand} with the role <span style="display:inline-block;padding:2px 8px;border-radius:9999px;background-color:#f1f5f9;border:1px solid #cbd5e1;color:#0f172a;font-size:12px;font-weight:600;">${safeRole}</span>.</p>
<p style="margin:22px 0;">
  <a href="${safeUrl}" style="display:inline-block;padding:12px 24px;border-radius:8px;background-color:#0f172a;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;">Accept Invitation</a>
</p>
<p style="margin:0 0 8px 0;font-size:13px;color:#475569;">${expiryText}</p>
<p style="margin:0 0 8px 0;font-size:12px;color:#64748b;">If the button above does not work, copy and paste this link into your browser:</p>
<p style="margin:0 0 16px 0;padding:10px 12px;border-radius:6px;background-color:#f8fafc;border:1px solid #e2e8f0;font-size:12px;color:#0284c7;word-break:break-all;">${safeUrl}</p>
<p style="margin:0;font-size:12px;color:#64748b;">If you did not expect this invitation, you can safely ignore this email.</p>`;

  return {
    subject,
    html: renderEmailDocument({
      bodyHtml,
      brandName: params.organizationName || BRAND_CONFIG.name,
      organizationName: params.organizationName || BRAND_CONFIG.name,
      preheader: subject,
      emailKind: "automated",
    }),
  };
}

export function renderOrganizationTestEmail(
  params: OrganizationTestEmailParams,
): RenderedEmail {
  const subject = interpolateEmailSubject(
    "[Test] Workspace email delivery check - {{fromName}}",
    {
      fromName: params.fromName,
    },
  );

  const summaryTable = renderSummaryRows([
    { label: "Provider", value: params.provider },
    { label: "From Name", value: params.fromName },
    { label: "From Email", value: params.fromEmail },
  ]);

  const bodyHtml = `<h2 style="margin:0 0 12px 0;font-size:18px;font-weight:700;color:#0284c7;">Workspace email configuration verified</h2>
<p style="margin:0 0 12px 0;">This email was dispatched by the ATS to verify your workspace email delivery configuration.</p>
<p style="margin:0 0 4px 0;font-weight:600;">Active settings:</p>
${summaryTable}`;

  const resolvedOrg = params.organizationName?.trim() || params.fromName;
  return {
    subject,
    html: renderEmailDocument({
      bodyHtml,
      brandName: resolvedOrg,
      organizationName: resolvedOrg,
      preheader: subject,
      emailKind: "automated",
    }),
  };
}

export function renderSystemTestEmail(
  params: SystemTestEmailParams,
): RenderedEmail {
  const subject = interpolateEmailSubject(
    "[System Test] Platform email delivery check - {{fromName}}",
    {
      fromName: params.fromName,
    },
  );

  const summaryTable = renderSummaryRows([
    { label: "Provider", value: params.provider },
    { label: "From Name", value: params.fromName },
    { label: "From Email", value: params.fromEmail },
  ]);

  const bodyHtml = `<h2 style="margin:0 0 12px 0;font-size:18px;font-weight:700;color:#0284c7;">Platform system email check succeeded</h2>
<p style="margin:0 0 12px 0;">This message validates platform-level environment email delivery settings.</p>
<p style="margin:0 0 4px 0;font-weight:600;">Current environment configuration:</p>
${summaryTable}`;

  return {
    subject,
    html: renderEmailDocument({
      bodyHtml,
      brandName: params.fromName,
      preheader: subject,
      emailKind: "system",
    }),
  };
}

function isVietnameseLocale(locale?: string | null): boolean {
  return Boolean(locale && locale.toLowerCase().trim().startsWith("vi"));
}

export function renderEmailVerificationEmail(
  params: EmailVerificationEmailParams,
): RenderedEmail {
  const isVi = isVietnameseLocale(params.locale);
  const safeName = escapeHtml(
    params.recipientName.trim() || (isVi ? "bạn" : "there"),
  );
  const safeBrand = escapeHtml(BRAND_CONFIG.name);
  const safeUrl = escapeHtml(sanitizeEmailActionUrl(params.verifyUrl));
  const hours = params.expiresInHours;
  const hourUnit = hours === 1 ? "hour" : "hours";

  const subject = interpolateEmailSubject(
    isVi
      ? "Xác thực địa chỉ email trên {{brand}}"
      : "Verify your email address on {{brand}}",
    { brand: BRAND_CONFIG.name },
  );

  const greeting = isVi
    ? `Xin chào <strong>${safeName}</strong>,`
    : `Hello <strong>${safeName}</strong>,`;
  const lead = isVi
    ? `Cảm ơn bạn đã đăng ký tài khoản trên <strong>${safeBrand}</strong>. Vui lòng xác thực địa chỉ email của bạn để kích hoạt đầy đủ tính năng tạo không gian làm việc và mời thành viên.`
    : `Thanks for creating an account on <strong>${safeBrand}</strong>. Please verify your email address to unlock workspace creation and team invitations.`;
  const ctaLabel = isVi ? "Xác thực email" : "Verify Email Address";
  const expiryText = isVi
    ? `Liên kết xác thực này có hiệu lực trong ${hours} giờ và chỉ sử dụng được một lần.`
    : `This verification link expires in ${hours} ${hourUnit} and can only be used once.`;
  const fallbackLabel = isVi
    ? "Nếu nút phía trên không hoạt động, hãy sao chép và dán liên kết này vào trình duyệt:"
    : "If the button above does not work, copy and paste this link into your browser:";
  const ignoreNote = isVi
    ? "Nếu bạn không tạo tài khoản này, bạn có thể bỏ qua email này."
    : "If you did not create this account, you can safely ignore this email.";

  const bodyHtml = `<p style="margin:0 0 14px 0;">${greeting}</p>
<p style="margin:0 0 14px 0;">${lead}</p>
<p style="margin:22px 0;">
  <a href="${safeUrl}" style="display:inline-block;padding:12px 24px;border-radius:8px;background-color:#0f172a;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;">${ctaLabel}</a>
</p>
<p style="margin:0 0 8px 0;font-size:13px;color:#475569;">${escapeHtml(expiryText)}</p>
<p style="margin:0 0 8px 0;font-size:12px;color:#64748b;">${escapeHtml(fallbackLabel)}</p>
<p style="margin:0 0 16px 0;padding:10px 12px;border-radius:6px;background-color:#f8fafc;border:1px solid #e2e8f0;font-size:12px;color:#0284c7;word-break:break-all;">${safeUrl}</p>
<p style="margin:0;font-size:12px;color:#64748b;">${escapeHtml(ignoreNote)}</p>`;

  return {
    subject,
    html: renderEmailDocument({
      bodyHtml,
      brandName: BRAND_CONFIG.name,
      preheader: subject,
      emailKind: "system",
    }),
  };
}

export function renderPasswordResetEmail(
  params: PasswordResetEmailParams,
): RenderedEmail {
  const isVi = isVietnameseLocale(params.locale);
  const safeName = escapeHtml(
    params.recipientName.trim() || (isVi ? "bạn" : "there"),
  );
  const safeBrand = escapeHtml(BRAND_CONFIG.name);
  const safeUrl = escapeHtml(sanitizeEmailActionUrl(params.resetUrl));
  const minutes = params.expiresInMinutes;
  const minUnit = minutes === 1 ? "minute" : "minutes";

  const subject = interpolateEmailSubject(
    isVi
      ? "Đặt lại mật khẩu {{brand}} của bạn"
      : "Reset your {{brand}} password",
    { brand: BRAND_CONFIG.name },
  );

  const greeting = isVi
    ? `Xin chào <strong>${safeName}</strong>,`
    : `Hello <strong>${safeName}</strong>,`;
  const lead = isVi
    ? `Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản <strong>${safeBrand}</strong> của bạn.`
    : `We received a request to reset the password for your <strong>${safeBrand}</strong> account.`;
  const ctaLabel = isVi ? "Đặt lại mật khẩu" : "Reset Password";
  const expiryText = isVi
    ? `Liên kết này có hiệu lực trong ${minutes} phút và chỉ sử dụng được một lần. Sau khi đặt lại, mọi phiên đăng nhập cũ sẽ bị đăng xuất.`
    : `This link expires in ${minutes} ${minUnit} and can only be used once. Resetting your password signs out all existing sessions.`;
  const fallbackLabel = isVi
    ? "Nếu nút phía trên không hoạt động, hãy sao chép và dán liên kết này vào trình duyệt:"
    : "If the button above does not work, copy and paste this link into your browser:";
  const ignoreNote = isVi
    ? "Nếu bạn không yêu cầu đặt lại mật khẩu, hãy bỏ qua email này — mật khẩu của bạn vẫn an toàn."
    : "If you did not request a password reset, you can safely ignore this email — your password remains unchanged.";

  const bodyHtml = `<p style="margin:0 0 14px 0;">${greeting}</p>
<p style="margin:0 0 14px 0;">${lead}</p>
<p style="margin:22px 0;">
  <a href="${safeUrl}" style="display:inline-block;padding:12px 24px;border-radius:8px;background-color:#0f172a;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;">${ctaLabel}</a>
</p>
<p style="margin:0 0 8px 0;font-size:13px;color:#475569;">${escapeHtml(expiryText)}</p>
<p style="margin:0 0 8px 0;font-size:12px;color:#64748b;">${escapeHtml(fallbackLabel)}</p>
<p style="margin:0 0 16px 0;padding:10px 12px;border-radius:6px;background-color:#f8fafc;border:1px solid #e2e8f0;font-size:12px;color:#0284c7;word-break:break-all;">${safeUrl}</p>
<p style="margin:0;font-size:12px;color:#64748b;">${escapeHtml(ignoreNote)}</p>`;

  return {
    subject,
    html: renderEmailDocument({
      bodyHtml,
      brandName: BRAND_CONFIG.name,
      preheader: subject,
      emailKind: "system",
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
  const orgName = options?.organizationName?.trim() || BRAND_CONFIG.name;
  const orgFromName = options?.fromName?.trim() || orgName;
  const orgFromEmail =
    options?.fromEmail?.trim() || `careers@${BRAND_CONFIG.domain}`;
  const orgProvider = options?.provider?.trim() || "SIMULATED";

  switch (key) {
    case "WORKSPACE_INVITATION": {
      const rendered = renderWorkspaceInvitationEmail({
        organizationName: orgName,
        inviterName: "Alex Nguyen",
        roleLabel: "RECRUITER",
        joinUrl: `https://${BRAND_CONFIG.domain}/auth/join/sample-invite-token`,
        expiresInDays: 7,
      });
      return {
        key,
        subject: rendered.subject,
        html: rendered.html,
        senderName: BRAND_CONFIG.systemEmailFromName,
        senderEmail: `noreply@${BRAND_CONFIG.domain}`,
        recipientName: "Invited Teammate",
        recipientEmail: "teammate@example.com",
      };
    }
    case "ORGANIZATION_TEST_EMAIL": {
      const rendered = renderOrganizationTestEmail({
        organizationName: orgName,
        provider: orgProvider,
        fromName: orgFromName,
        fromEmail: orgFromEmail,
      });
      return {
        key,
        subject: rendered.subject,
        html: rendered.html,
        senderName: orgFromName,
        senderEmail: orgFromEmail,
        recipientName: "Workspace Admin",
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
