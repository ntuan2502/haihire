import { describe, expect, it } from "vitest";
import { sanitizeLogPath } from "./sanitize-log-path";

describe("sanitizeLogPath (L-01)", () => {
  it("redacts public and join organization invite-link tokens", () => {
    expect(
      sanitizeLogPath("/organizations/invite-links/public/secret-tok-123"),
    ).toBe("/organizations/invite-links/public/[REDACTED]");
    expect(
      sanitizeLogPath(
        "/organizations/invite-links/join/550e8400-e29b-41d4-a716-446655440000",
      ),
    ).toBe("/organizations/invite-links/join/[REDACTED]");
    expect(
      sanitizeLogPath("/api/organizations/invite-links/public/abc?utm=1"),
    ).toBe("/api/organizations/invite-links/public/[REDACTED]?utm=1");
    expect(sanitizeLogPath("/invites/join/legacy-secret-token")).toBe(
      "/invites/join/[REDACTED]",
    );
  });

  it("normalizes UUID and numeric path segments while keeping empty paths safe", () => {
    expect(
      sanitizeLogPath(
        "/jobs/550e8400-e29b-41d4-a716-446655440000/candidates/42",
      ),
    ).toBe("/jobs/:id/candidates/:id");
    expect(sanitizeLogPath("")).toBe("/");
  });
});
