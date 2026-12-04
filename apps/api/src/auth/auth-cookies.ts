import type { Response } from "express";
import {
  ACCESS_TOKEN_TTL_MS,
  AUTH_COOKIE_NAMES,
  REFRESH_TOKEN_TTL_MS,
} from "@haihire/shared";
import { env } from "../config/env";

/**
 * Sets the readable organization-membership indicator cookie consumed by the
 * Next.js Edge proxy for routing between onboarding and dashboard.
 */
export function setHasOrgCookie(
  res: Response | undefined,
  hasOrg: boolean,
): void {
  if (!res?.cookie) return;
  res.cookie(AUTH_COOKIE_NAMES.HAS_ORG, hasOrg ? "true" : "false", {
    httpOnly: false,
    secure: env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: REFRESH_TOKEN_TTL_MS,
    path: "/",
  });
}

/**
 * Issues authentication cookies (`haihire_token`, optional `haihire_refresh_token`,
 * and optional `haihire_has_org` flag).
 */
export function setAuthCookies(
  res: Response | undefined,
  accessToken: string,
  refreshToken?: string,
  hasOrg?: boolean,
): void {
  if (!res?.cookie) return;
  const secure = env.NODE_ENV === "production";
  res.cookie(AUTH_COOKIE_NAMES.ACCESS_TOKEN, accessToken, {
    httpOnly: true,
    secure,
    sameSite: "lax",
    maxAge: ACCESS_TOKEN_TTL_MS,
    path: "/",
  });
  if (refreshToken) {
    res.cookie(AUTH_COOKIE_NAMES.REFRESH_TOKEN, refreshToken, {
      httpOnly: true,
      secure,
      sameSite: "lax",
      maxAge: REFRESH_TOKEN_TTL_MS,
      path: "/",
    });
  }
  if (typeof hasOrg === "boolean") {
    setHasOrgCookie(res, hasOrg);
  }
}

/**
 * Clears all authentication and organization indicator cookies (HttpOnly + readable)
 * to recover cleanly from logout or expired/revoked sessions.
 */
export function clearAuthCookies(res: Response | undefined): void {
  if (!res?.cookie) return;
  const baseOptions = {
    secure: env.NODE_ENV === "production",
    sameSite: "lax" as const,
    maxAge: 0,
    path: "/",
  };
  res.cookie(AUTH_COOKIE_NAMES.ACCESS_TOKEN, "", {
    ...baseOptions,
    httpOnly: true,
  });
  res.cookie(AUTH_COOKIE_NAMES.REFRESH_TOKEN, "", {
    ...baseOptions,
    httpOnly: true,
  });
  res.cookie(AUTH_COOKIE_NAMES.HAS_ORG, "", {
    ...baseOptions,
    httpOnly: false,
  });
}
