import { describe, expect, it } from "vitest";
import { BRAND_CONFIG } from "../brand";
import { DEFAULT_EMAIL_TEMPLATES, DEFAULT_TEMPLATES } from "../email-templates";
import {
  INTERVIEW_RESCHEDULED_SUBJECT_PREFIX,
  formatInterviewFormatLabel,
} from "../interviews";
import {
  EMAIL_SHELL_MARKER,
  applyInterviewMapHref,
  findUnresolvedTemplateVariables,
  getSystemEmailPreview,
  htmlToPlainText,
  redactSensitiveEmailHtml,
  renderEmailDocument,
  renderOrganizationTestEmail,
  renderSystemTestEmail,
  renderWorkspaceInvitationEmail,
  sanitizeEmailAnchors,
} from "../system-emails";

describe("shared system email builders & layout shell", () => {
  it("wraps fragments in EMAIL_SHELL_MARKER idempotently and escapes shell metadata", () => {
    const html = renderEmailDocument({
      bodyHtml: "<p>Hello candidate</p>",
      brandName: "Acme <script>alert(1)</script> & Co",
      preheader: "Preheader & <tag>",
      footerText: 'Footer "quoted"',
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

  it("renders workspace invitation email in English with accurate expiration copy and XSS escaping", () => {
    const oneDay = renderWorkspaceInvitationEmail({
      organizationName: "Alpha <Org> & Co",
      inviterName: 'Minh "Boss"',
      roleLabel: "RECRUITER",
      joinUrl: "https://haihire.tun.io.vn/auth/join/abc123token",
      expiresInDays: 1,
    });
    expect(oneDay.subject).toBe(
      `Invitation to join Alpha <Org> & Co on ${BRAND_CONFIG.name}`,
    );
    expect(oneDay.html).toContain(EMAIL_SHELL_MARKER);
    expect(oneDay.html).toContain("Alpha &lt;Org&gt; &amp; Co");
    expect(oneDay.html).toContain("Minh &quot;Boss&quot;");
    expect(oneDay.html).toContain("expires in 1 day");
    expect(oneDay.html).toContain(
      'href="https://haihire.tun.io.vn/auth/join/abc123token"',
    );

    const neverExpires = renderWorkspaceInvitationEmail({
      organizationName: "Beta Org",
      inviterName: "Alice",
      roleLabel: "HIRING_MANAGER",
      joinUrl: "javascript:alert(1)",
      expiresInDays: null,
    });
    expect(neverExpires.subject).toBe(
      `Invitation to join Beta Org on ${BRAND_CONFIG.name}`,
    );
    expect(neverExpires.html).toContain("does not expire");
    expect(neverExpires.html).toContain("Accept Invitation");
    expect(neverExpires.html).not.toContain("<a ");
    expect(neverExpires.html).not.toContain("javascript:");

    const thirtyDays = renderWorkspaceInvitationEmail({
      organizationName: "Gamma Org",
      inviterName: "Bob",
      roleLabel: "ADMIN",
      joinUrl: "https://example.com/auth/join/t1",
      expiresInDays: 30,
    });
    expect(thirtyDays.html).toContain("expires in 30 days");
  });

  it("renders organization and system test emails with escaped fields and expected subject prefixes", () => {
    const orgTest = renderOrganizationTestEmail({
      organizationName: "Acme Corp",
      provider: "SMTP",
      fromName: 'Team <script> & "HR"',
      fromEmail: "hr@acme.io",
    });
    expect(orgTest.subject).toContain("[Test]");
    expect(orgTest.html).toContain(EMAIL_SHELL_MARKER);
    expect(orgTest.html).toContain("Team &lt;script&gt; &amp; &quot;HR&quot;");

    const sysTest = renderSystemTestEmail({
      provider: "RESEND",
      fromName: "HaiHire <Admin>",
      fromEmail: "noreply@haihire.internal",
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
    });
    expect(invitePreview.html).toContain("TechCorp VN");
    expect(invitePreview.html).toContain("Accept Invitation");
    expect(invitePreview.html).toContain(EMAIL_SHELL_MARKER);

    const sysPreview = getSystemEmailPreview("SYSTEM_TEST_EMAIL", {
      provider: "RESEND",
      fromName: "SecretOrgFromName",
      fromEmail: "secret@internal.corp",
    });
    expect(sysPreview.html).not.toContain("SecretOrgFromName");
    expect(sysPreview.html).not.toContain("secret@internal.corp");
    expect(sysPreview.html).toContain("noreply@haihire.internal");
    expect(sysPreview.html).toContain("Automated system email from");
  });

  it("differentiates manual, automated, and system email footers and org copyright", () => {
    const manual = renderEmailDocument({
      bodyHtml: "<p>Hello</p>",
      brandName: "Acme Corp",
      organizationName: "Acme Corp",
      emailKind: "manual",
    });
    expect(manual).toContain("Message from Acme Corp");
    expect(manual).not.toContain("Automated email");
    expect(manual).toContain("© Acme Corp");

    const automated = renderEmailDocument({
      bodyHtml: "<p>Auto</p>",
      brandName: "Acme Corp",
      organizationName: "Acme Corp",
      emailKind: "automated",
    });
    expect(automated).toContain("Automated email from Acme Corp");
    expect(automated).toContain("© Acme Corp");
  });

  it("sanitizes broken anchors, upgrades legacy interview map hrefs, detects unresolved tokens, and outputs plain text", () => {
    const raw =
      '<p>Office: <a href="">Floor 5</a></p>' +
      '<p>Legacy: <a href="Floor 5, Cau Giay">Floor 5, Cau Giay</a></p>' +
      '<p>Token: <a href="{{interview_link}}">{{interview_link}}</a></p>' +
      '<p>Valid: <a href="https://meet.google.com/abc">Join Meet</a></p>';

    const upgraded = applyInterviewMapHref(raw, {
      interview_link: "Floor 5, Cau Giay",
      interview_link_href: "https://maps.google.com/?q=Cau+Giay",
    });
    const sanitized = sanitizeEmailAnchors(upgraded);
    expect(sanitized).toContain("<p>Office: Floor 5</p>");
    expect(sanitized).toContain(
      '<a href="https://maps.google.com/?q=Cau+Giay">Floor 5, Cau Giay</a>',
    );
    expect(sanitized).toContain("<p>Token: {{interview_link}}</p>");
    expect(sanitized).toContain(
      '<a href="https://meet.google.com/abc">Join Meet</a>',
    );

    expect(
      findUnresolvedTemplateVariables(
        "Hello {{candidate_name}} on {{interview_date}} & {{interview_date}}",
      ),
    ).toEqual(["{{candidate_name}}", "{{interview_date}}"]);

    const plain = htmlToPlainText(
      renderEmailDocument({
        bodyHtml:
          '<p>Hi <strong>Alex</strong></p><p><a href="https://meet.google.com/abc">Join Call</a></p>',
        brandName: "Acme",
        organizationName: "Acme",
        emailKind: "manual",
      }),
    );
    expect(plain).toContain("Hi Alex");
    expect(plain).toContain("Join Call (https://meet.google.com/abc)");
    expect(plain).not.toContain("<p>");
  });

  it("provides English default recruitment email templates and interview helpers", () => {
    expect(DEFAULT_EMAIL_TEMPLATES.APPLICATION_CONFIRMATION.subject).toContain(
      "[Confirmation]",
    );
    expect(DEFAULT_EMAIL_TEMPLATES.INTERVIEW_INVITATION.body).toContain(
      '<a href="{{interview_link_href}}">{{interview_link}}</a>',
    );
    expect(DEFAULT_EMAIL_TEMPLATES.REJECTION.name).toBe("Application Update");
    expect(DEFAULT_TEMPLATES).toHaveLength(5);

    expect(formatInterviewFormatLabel("OFFICE")).toBe("In-Person (At Office)");
    expect(formatInterviewFormatLabel("ZOOM")).toBe("Zoom");
    expect(formatInterviewFormatLabel("TEAMS")).toBe("Microsoft Teams");
    expect(formatInterviewFormatLabel("MEET")).toBe("Google Meet");
    expect(INTERVIEW_RESCHEDULED_SUBJECT_PREFIX).toBe("[Rescheduled] ");
  });
});
