import { describe, expect, it } from "vitest";
import { BRAND_CONFIG } from "../brand";
import {
  EMAIL_SHELL_MARKER,
  getSystemEmailPreview,
  redactSensitiveEmailHtml,
  renderEmailDocument,
  renderOrganizationTestEmail,
  renderSystemTestEmail,
  renderWorkspaceInvitationEmail,
  resolveEmailLocale,
} from "../system-emails";

describe("shared system email builders & layout shell", () => {
  it("resolves email locales safely with vi default", () => {
    expect(resolveEmailLocale(undefined)).toBe("vi");
    expect(resolveEmailLocale("vi-VN")).toBe("vi");
    expect(resolveEmailLocale("en")).toBe("en");
    expect(resolveEmailLocale("en-US")).toBe("en");
  });

  it("wraps fragments in EMAIL_SHELL_MARKER idempotently and escapes shell metadata", () => {
    const html = renderEmailDocument({
      bodyHtml: "<p>Hello candidate</p>",
      brandName: "Acme <script>alert(1)</script> & Co",
      preheader: "Preheader & <tag>",
      footerText: 'Footer "quoted"',
      locale: "en",
    });

    expect(html).toContain(EMAIL_SHELL_MARKER);
    expect(html).toContain('<html lang="en">');
    expect(html).toContain(
      "Acme &lt;script&gt;alert(1)&lt;/script&gt; &amp; Co",
    );
    expect(html).toContain("Preheader &amp; &lt;tag&gt;");
    expect(html).toContain("Footer &quot;quoted&quot;");
    expect(html).toContain("<p>Hello candidate</p>");

    // Wrapping a second time returns identical HTML without duplicating the shell
    expect(renderEmailDocument({ bodyHtml: html, brandName: "Other" })).toBe(
      html,
    );
  });

  it("renders workspace invitation email in vi and en with accurate expiration copy and XSS escaping", () => {
    const viOneDay = renderWorkspaceInvitationEmail({
      organizationName: "Công ty <Alpha> & Co",
      inviterName: 'Minh "Boss"',
      roleLabel: "RECRUITER",
      joinUrl: "https://haihire.tun.io.vn/auth/join/abc123token",
      expiresInDays: 1,
      locale: "vi",
    });
    expect(viOneDay.subject).toBe(
      `Lời mời tham gia Công ty <Alpha> & Co trên ${BRAND_CONFIG.name}`,
    );
    expect(viOneDay.html).toContain(EMAIL_SHELL_MARKER);
    expect(viOneDay.html).toContain("Công ty &lt;Alpha&gt; &amp; Co");
    expect(viOneDay.html).toContain("Minh &quot;Boss&quot;");
    expect(viOneDay.html).toContain("trong 1 ngày");
    expect(viOneDay.html).toContain(
      'href="https://haihire.tun.io.vn/auth/join/abc123token"',
    );

    const enNever = renderWorkspaceInvitationEmail({
      organizationName: "Beta Org",
      inviterName: "Alice",
      roleLabel: "HIRING_MANAGER",
      joinUrl: "javascript:alert(1)",
      expiresInDays: null,
      locale: "en",
    });
    expect(enNever.subject).toBe(
      `Invitation to join Beta Org on ${BRAND_CONFIG.name}`,
    );
    expect(enNever.html).toContain("does not expire");
    expect(enNever.html).toContain('href="#"');
    expect(enNever.html).not.toContain("javascript:");

    const enDays = renderWorkspaceInvitationEmail({
      organizationName: "Gamma Org",
      inviterName: "Bob",
      roleLabel: "ADMIN",
      joinUrl: "https://example.com/auth/join/t1",
      expiresInDays: 30,
      locale: "en",
    });
    expect(enDays.html).toContain("expires in 30 days");
  });

  it("renders organization and system test emails with escaped fields and expected subject prefixes", () => {
    const orgTest = renderOrganizationTestEmail({
      organizationName: "Acme Corp",
      provider: "SMTP",
      fromName: 'Team <script> & "HR"',
      fromEmail: "hr@acme.io",
      locale: "vi",
    });
    expect(orgTest.subject).toContain("[Test]");
    expect(orgTest.html).toContain(EMAIL_SHELL_MARKER);
    expect(orgTest.html).toContain("Team &lt;script&gt; &amp; &quot;HR&quot;");

    const sysTest = renderSystemTestEmail({
      provider: "RESEND",
      fromName: "HaiHire <Admin>",
      fromEmail: "noreply@haihire.internal",
      locale: "en",
    });
    expect(sysTest.subject).toContain("[System Test]");
    expect(sysTest.html).toContain(EMAIL_SHELL_MARKER);
    expect(sysTest.html).toContain("HaiHire &lt;Admin&gt;");
  });

  it("redacts sensitive invite and reset-password tokens in email logs", () => {
    const rawHtml =
      '<a href="https://haihire.tun.io.vn/auth/join/9f8e7d6c5b4a3210">Join</a>' +
      "<p>https://haihire.tun.io.vn/auth/reset-password/token_ABC-123.xyz</p>";
    const redacted = redactSensitiveEmailHtml(rawHtml);

    expect(redacted).not.toContain("9f8e7d6c5b4a3210");
    expect(redacted).not.toContain("token_ABC-123.xyz");
    expect(redacted).toContain(
      "https://haihire.tun.io.vn/auth/join/[REDACTED]",
    );
    expect(redacted).toContain(
      "https://haihire.tun.io.vn/auth/reset-password/[REDACTED]",
    );
  });

  it("returns safe WYSIWYG previews for all system email keys", () => {
    const invitePreview = getSystemEmailPreview("WORKSPACE_INVITATION", {
      organizationName: "TechCorp VN",
      locale: "en",
    });
    expect(invitePreview.html).toContain("TechCorp VN");
    expect(invitePreview.html).toContain(EMAIL_SHELL_MARKER);

    const sysPreview = getSystemEmailPreview("SYSTEM_TEST_EMAIL", {
      provider: "RESEND",
      fromName: "SecretOrgFromName",
      fromEmail: "secret@internal.corp",
      locale: "vi",
    });
    expect(sysPreview.html).not.toContain("SecretOrgFromName");
    expect(sysPreview.html).not.toContain("secret@internal.corp");
    expect(sysPreview.html).toContain("noreply@haihire.internal");
  });
});
