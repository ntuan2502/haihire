import { describe, expect, it } from "vitest";
import {
  parseSentryTracesSampleRate,
  redactSensitiveText,
  scrubSentryBreadcrumb,
  scrubSentryEvent,
} from "../sentry";

describe("shared sentry zero-PII utilities", () => {
  it("redacts emails, bearer tokens, and sensitive query params from free-form text", () => {
    const raw =
      "Failed login for alice.nguyen@company.vn with Bearer eyJhbGciOiJIUzI1NiJ9.abc.def at /verify?token=secret123&ok=1";
    const cleaned = redactSensitiveText(raw);

    expect(cleaned).not.toContain("alice.nguyen@company.vn");
    expect(cleaned).not.toContain("eyJhbGciOiJIUzI1NiJ9");
    expect(cleaned).not.toContain("secret123");
    expect(cleaned).toContain("[redacted-email]");
    expect(cleaned).toContain("Bearer [redacted]");
    expect(cleaned).toContain("token=[redacted]");
    expect(cleaned).toContain("ok=1");
  });

  it("clamps traces sample rate safely to [0, 1] and defaults to 0", () => {
    expect(parseSentryTracesSampleRate(undefined)).toBe(0);
    expect(parseSentryTracesSampleRate("")).toBe(0);
    expect(parseSentryTracesSampleRate("not-a-number")).toBe(0);
    expect(parseSentryTracesSampleRate(-0.5)).toBe(0);
    expect(parseSentryTracesSampleRate("0.15")).toBe(0.15);
    expect(parseSentryTracesSampleRate(2)).toBe(1);
  });

  it("scrubs cookies, auth headers, request body, user PII, and nested sensitive keys", () => {
    const circular: Record<string, unknown> = { email: "bob@example.com" };
    circular.self = circular;

    const event = {
      message: "Crash for user@example.com",
      exception: {
        values: [
          { type: "Error", value: "Invalid Bearer tok_123 for hr@haihire.vn" },
        ],
      },
      request: {
        url: "https://ats.example.com/auth/reset?token=abc123",
        query_string: "token=abc123&page=1",
        data: { password: "Password123!", email: "victim@example.com" },
        cookies: { haihire_token: "jwt-cookie" },
        headers: {
          Authorization: "Bearer super-secret",
          Cookie: "haihire_token=jwt-cookie",
          "X-CSRF-Token": "csrf-val",
          "X-Request-ID": "req-123",
        },
      },
      user: {
        id: "user-uuid-1",
        email: "alice@example.com",
        username: "alice",
        ip_address: "203.0.113.10",
      },
      tags: {
        request_id: "req-123",
        organization_id: "org-uuid-1",
      },
      breadcrumbs: [
        {
          message: "POST /login for alice@example.com",
          data: { password: "Password123!", status: 500 },
        },
      ],
      extra: {
        nested: circular,
        resumeUrl: "https://s3/tenants/org/resumes/cv.pdf",
        safeCount: 3,
      },
    };

    const scrubbed = scrubSentryEvent(event);

    expect(scrubbed.message).toBe("Crash for [redacted-email]");
    expect(scrubbed.exception.values[0].value).toBe(
      "Invalid Bearer [redacted] for [redacted-email]",
    );
    expect(scrubbed.request.data).toBeUndefined();
    expect(scrubbed.request.cookies).toBeUndefined();
    expect(scrubbed.request.headers).toEqual({ "X-Request-ID": "req-123" });
    expect(scrubbed.request.url).toContain("token=[redacted]");
    expect(scrubbed.request.query_string).toBe("token=[redacted]&page=1");
    expect(scrubbed.user).toEqual({ id: "user-uuid-1" });
    expect(scrubbed.tags).toEqual({
      request_id: "req-123",
      organization_id: "org-uuid-1",
    });
    expect(scrubbed.breadcrumbs[0].message).toBe(
      "POST /login for [redacted-email]",
    );
    expect(scrubbed.breadcrumbs[0].data).toEqual({
      password: "[redacted]",
      status: 500,
    });
    expect((scrubbed.extra as Record<string, unknown>).resumeUrl).toBe(
      "[redacted]",
    );
    expect((scrubbed.extra as Record<string, unknown>).safeCount).toBe(3);
    expect(
      (
        (scrubbed.extra as Record<string, unknown>).nested as Record<
          string,
          unknown
        >
      ).self,
    ).toBe("[circular]");
  });

  it("removes user object entirely when id is missing", () => {
    const scrubbed = scrubSentryEvent({
      user: { email: "anon@example.com", ip_address: "10.0.0.1" },
    });
    expect(scrubbed.user).toBeUndefined();
  });

  it("scrubs standalone breadcrumbs", () => {
    const crumb = scrubSentryBreadcrumb({
      message: "Email sent to candidate@example.com",
      data: { apiKey: "sk-123", code: 200 },
    });
    expect(crumb?.message).toBe("Email sent to [redacted-email]");
    expect(crumb?.data).toEqual({ apiKey: "[redacted]", code: 200 });
  });
});
