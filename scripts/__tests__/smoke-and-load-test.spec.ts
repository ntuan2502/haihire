import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildLoadTestTargets,
  buildSmokeApplyFormData,
  cleanupSmokeOrg,
} from "../smoke-and-load-test.ts";

describe("smoke-and-load-test helpers", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("builds public application FormData aligned with PublicApplyDto (firstName/lastName)", () => {
    const formData = buildSmokeApplyFormData("job-123", 1700000000);
    expect(formData.get("jobId")).toBe("job-123");
    expect(formData.get("firstName")).toBe("Alex");
    expect(formData.get("lastName")).toBe("DevOps");
    expect(formData.get("email")).toBe("alex_1700000000@candidate.test");
    expect(formData.get("phone")).toBe("+84988776655");
    expect(formData.get("candidateName")).toBeNull();
    expect(formData.get("resume")).toBeTruthy();
  });

  it("selects @SkipThrottle() endpoints for load testing and includes /metrics when configured", () => {
    const basicTargets = buildLoadTestTargets(
      "http://127.0.0.1:8080/api/",
      "jwt-1",
    );
    expect(basicTargets).toEqual([
      { url: "http://127.0.0.1:8080/api/health" },
      {
        url: "http://127.0.0.1:8080/api/auth/me",
        headers: { Authorization: "Bearer jwt-1" },
      },
    ]);
    expect(basicTargets.some((t) => t.url.endsWith("/jobs"))).toBe(false);

    const withMetrics = buildLoadTestTargets(
      "http://127.0.0.1:8080/api",
      "jwt-1",
      "http://127.0.0.1:3001/",
      "metrics-secret",
    );
    expect(withMetrics).toHaveLength(3);
    expect(withMetrics[2]).toEqual({
      url: "http://127.0.0.1:3001/metrics",
      headers: { Authorization: "Bearer metrics-secret" },
    });
  });

  it("calls DELETE /organizations/my (not /organizations/me) during smoke org cleanup", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue({ status: 200 } as Response);

    await cleanupSmokeOrg("jwt-1", "http://127.0.0.1:8080/api");

    expect(fetchSpy).toHaveBeenCalledWith(
      "http://127.0.0.1:8080/api/organizations/my",
      {
        method: "DELETE",
        headers: { Authorization: "Bearer jwt-1" },
      },
    );
  });
});
