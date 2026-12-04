export const AUTH_COOKIE_NAMES = {
  ACCESS_TOKEN: "haihire_token",
  REFRESH_TOKEN: "haihire_refresh_token",
  HAS_ORG: "haihire_has_org",
} as const;

export const ACCESS_TOKEN_TTL_MS = 15 * 60 * 1000;
export const REFRESH_TOKEN_TTL_DAYS = 7;
export const REFRESH_TOKEN_TTL_SECONDS = REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60;
export const REFRESH_TOKEN_TTL_MS = REFRESH_TOKEN_TTL_SECONDS * 1000;
