import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { APP_ERROR_CODES } from "@haihire/shared";
import { env } from "../config/env";
import { CaptchaService, extractRequestIp } from "./captcha.service";

describe("CaptchaService", () => {
  const originalSiteKey = env.TURNSTILE_SITE_KEY;
  const originalSecretKey = env.TURNSTILE_SECRET_KEY;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    env.TURNSTILE_SITE_KEY = originalSiteKey;
    env.TURNSTILE_SECRET_KEY = originalSecretKey;
  });

  it("bypasses verification when Turnstile keys are not configured", async () => {
    env.TURNSTILE_SITE_KEY = undefined;
    env.TURNSTILE_SECRET_KEY = undefined;
    const service = new CaptchaService();

    expect(service.isEnabled()).toBe(false);
    expect(service.getSiteKey()).toBeNull();
    await expect(service.verify(undefined)).resolves.toBeUndefined();
  });

  it("throws CAPTCHA_REQUIRED when enabled and token is missing", async () => {
    env.TURNSTILE_SITE_KEY = "site-key";
    env.TURNSTILE_SECRET_KEY = "secret-key";
    const service = new CaptchaService();

    await expect(service.verify("")).rejects.toMatchObject({
      code: APP_ERROR_CODES.CAPTCHA_REQUIRED,
    });
  });

  it("passes when Cloudflare siteverify returns success: true", async () => {
    env.TURNSTILE_SITE_KEY = "site-key";
    env.TURNSTILE_SECRET_KEY = "secret-key";
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      json: async () => ({ success: true }),
    } as Response);
    const service = new CaptchaService();

    await expect(
      service.verify("cf-valid-token", "203.0.113.10"),
    ).resolves.toBeUndefined();
    expect(fetchSpy).toHaveBeenCalledWith(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("fails closed with CAPTCHA_VERIFICATION_FAILED on rejection or network failure", async () => {
    env.TURNSTILE_SITE_KEY = "site-key";
    env.TURNSTILE_SECRET_KEY = "secret-key";
    const service = new CaptchaService();

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        success: false,
        "error-codes": ["invalid-input-response"],
      }),
    } as Response);
    await expect(service.verify("bad-token")).rejects.toMatchObject({
      code: APP_ERROR_CODES.CAPTCHA_VERIFICATION_FAILED,
    });

    vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(
      new Error("network timeout"),
    );
    await expect(service.verify("timeout-token")).rejects.toMatchObject({
      code: APP_ERROR_CODES.CAPTCHA_VERIFICATION_FAILED,
    });
  });

  it("prefers Express-derived req.ip over spoofable leftmost X-Forwarded-For (CWE-807)", () => {
    expect(
      extractRequestIp({
        ip: "198.51.100.25",
        headers: { "x-forwarded-for": "203.0.113.1, 198.51.100.25" },
      }),
    ).toBe("198.51.100.25");

    expect(
      extractRequestIp({
        headers: { "x-forwarded-for": "203.0.113.9, 10.0.0.1" },
      }),
    ).toBe("203.0.113.9");
  });
});
