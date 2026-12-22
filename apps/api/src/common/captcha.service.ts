import { Injectable, Logger } from "@nestjs/common";
import { APP_ERROR_CODES } from "@haihire/shared";
import { AppBadRequestException } from "./app-exception";
import { env } from "../config/env";

const TURNSTILE_VERIFY_URL =
  "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const TURNSTILE_TIMEOUT_MS = 5000;

interface TurnstileVerifyResponse {
  success?: boolean;
  "error-codes"?: string[];
}

export function extractRequestIp(req?: {
  ip?: string;
  headers?: { "x-forwarded-for"?: string | string[] };
}): string | undefined {
  // Prefer Express proxy-derived req.ip (respects trust proxy hop count) over raw X-Forwarded-For
  const direct = req?.ip?.trim();
  if (direct) {
    return direct.slice(0, 128);
  }
  const forwarded = req?.headers?.["x-forwarded-for"];
  const rawForwarded = Array.isArray(forwarded) ? forwarded[0] : forwarded;
  if (rawForwarded) {
    const first = rawForwarded.split(",")[0]?.trim();
    if (first) return first.slice(0, 128);
  }
  return undefined;
}

@Injectable()
export class CaptchaService {
  private readonly logger = new Logger(CaptchaService.name);

  isEnabled(): boolean {
    return Boolean(env.TURNSTILE_SITE_KEY && env.TURNSTILE_SECRET_KEY);
  }

  getSiteKey(): string | null {
    return this.isEnabled() ? (env.TURNSTILE_SITE_KEY ?? null) : null;
  }

  async verify(token?: string | null, remoteIp?: string | null): Promise<void> {
    if (!this.isEnabled()) {
      return;
    }

    const normalizedToken = token?.trim();
    if (!normalizedToken) {
      throw new AppBadRequestException(
        APP_ERROR_CODES.CAPTCHA_REQUIRED,
        "Please complete the security verification challenge.",
      );
    }

    const body = new URLSearchParams({
      secret: env.TURNSTILE_SECRET_KEY!,
      response: normalizedToken,
    });
    if (remoteIp?.trim()) {
      body.set("remoteip", remoteIp.trim());
    }

    let payload: TurnstileVerifyResponse;
    try {
      const response = await fetch(TURNSTILE_VERIFY_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: body.toString(),
        signal: AbortSignal.timeout(TURNSTILE_TIMEOUT_MS),
      });
      if (!response.ok) {
        this.logger.warn(
          `Turnstile siteverify returned HTTP ${response.status}`,
        );
        throw new AppBadRequestException(
          APP_ERROR_CODES.CAPTCHA_VERIFICATION_FAILED,
          "Security verification failed. Please try again.",
        );
      }
      payload = (await response.json()) as TurnstileVerifyResponse;
    } catch (err) {
      if (err instanceof AppBadRequestException) throw err;
      this.logger.warn(
        `Turnstile siteverify request failed: ${err instanceof Error ? err.message : String(err)}`,
      );
      throw new AppBadRequestException(
        APP_ERROR_CODES.CAPTCHA_VERIFICATION_FAILED,
        "Security verification failed. Please try again.",
      );
    }

    if (payload?.success !== true) {
      const codes = Array.isArray(payload?.["error-codes"])
        ? payload["error-codes"].join(",")
        : "unknown";
      this.logger.warn(`Turnstile verification rejected (codes: ${codes})`);
      throw new AppBadRequestException(
        APP_ERROR_CODES.CAPTCHA_VERIFICATION_FAILED,
        "Security verification failed. Please try again.",
      );
    }
  }
}
