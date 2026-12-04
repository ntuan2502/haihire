import axios from "axios";
import {
  CANDIDATE_PHONE_MAX_DIGITS,
  CANDIDATE_PHONE_MIN_DIGITS,
  ORG_NAME_MIN_LENGTH,
  ORG_SLUG_MIN_LENGTH,
  PASSWORD_MIN_LENGTH,
  SOFT_DELETE_RECOVERY_DAYS,
  type ApiErrorPayload,
} from "@haihire/shared";
import type { TranslationKey } from "@/i18n";

export type AppErrorSource =
  | { code: string; params?: Record<string, string | number>; message?: string }
  | { response?: { data?: ApiErrorPayload } }
  | Error
  | string
  | unknown;

export type ApiTranslateFn = (
  key: TranslationKey,
  params?: Record<string, string | number>,
) => string;

const TIMEOUT_ERROR_CODES = new Set([
  "ECONNABORTED",
  "ETIMEDOUT",
  "ERR_TIMEOUT",
]);

const NETWORK_ERROR_CODES = new Set([
  "ERR_NETWORK",
  "ECONNREFUSED",
  "ECONNRESET",
  "ENOTFOUND",
  "EAI_AGAIN",
]);

function isHtmlOrOversizedString(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return true;
  if (trimmed.length > 300) return true;
  return (
    /^<!doctype\s+html/i.test(trimmed) ||
    /^<html[\s>]/i.test(trimmed) ||
    /<\/(html|body|head|title|div|p|h1|pre)>/i.test(trimmed)
  );
}

interface NormalizedResponsePayload {
  payload: (ApiErrorPayload & { message?: string | string[] }) | null;
  rawString: string | null;
  status?: number;
}

function extractResponsePayload(
  error: AppErrorSource,
): NormalizedResponsePayload | null {
  if (typeof error !== "object" || error === null || !("response" in error)) {
    return null;
  }
  const axiosErr = error as {
    response?: { data?: unknown; status?: number };
  };
  if (!axiosErr.response) return null;

  let data = axiosErr.response.data;
  if (typeof data === "string") {
    try {
      data = JSON.parse(data);
    } catch {
      // Keep as string
    }
  }

  return {
    payload:
      data && typeof data === "object"
        ? (data as ApiErrorPayload & { message?: string | string[] })
        : null,
    rawString: typeof data === "string" ? data : null,
    status: axiosErr.response.status,
  };
}

/**
 * Extracts the machine-readable error code (e.g. "VALIDATION_ERROR") from an API error.
 */
export function getApiErrorCode(error: AppErrorSource): string | null {
  if (!error || typeof error !== "object") return null;
  const extracted = extractResponsePayload(error);
  if (extracted?.payload?.code && typeof extracted.payload.code === "string") {
    return extracted.payload.code;
  }
  if (
    !("response" in error) &&
    "code" in error &&
    typeof (error as { code?: unknown }).code === "string"
  ) {
    return (error as { code: string }).code;
  }
  return null;
}

/**
 * Extracts structured `fieldErrors` (`{ field: rawMessage }`) from an API error payload.
 * Falls back to parsing `"fieldPath: message"` lines inside `VALIDATION_ERROR` message arrays.
 */
export function getApiFieldErrors(
  error: AppErrorSource,
): Record<string, string> {
  const out: Record<string, string> = {};
  const extracted = extractResponsePayload(error);
  const payload = extracted?.payload;
  if (!payload) return out;

  if (payload.fieldErrors && typeof payload.fieldErrors === "object") {
    for (const [key, val] of Object.entries(payload.fieldErrors)) {
      if (key && typeof val === "string" && val.trim()) {
        out[key] = val.trim();
      }
    }
  }

  if (
    Object.keys(out).length === 0 &&
    payload.code === "VALIDATION_ERROR" &&
    Array.isArray(payload.message)
  ) {
    for (const entry of payload.message) {
      if (typeof entry !== "string") continue;
      const match = entry.match(/^([a-zA-Z_][\w.-]*)\s*:\s*(.+)$/);
      if (match) {
        const [, fieldPath, msg] = match;
        if (fieldPath && !(fieldPath in out) && msg.trim()) {
          out[fieldPath] = msg.trim();
        }
      }
    }
  }

  return out;
}

/**
 * Maps known English backend validation messages (Zod / class-validator) onto
 * localized UI validation strings instead of surfacing raw English or generic text.
 */
export function translateBackendFieldMessage(
  rawMessage: string,
  t: ApiTranslateFn,
): string {
  const normalized = rawMessage.trim().toLowerCase();
  if (!normalized) return t("errors.VALIDATION_ERROR");

  if (normalized.includes("email")) {
    return t("validation.emailInvalid");
  }
  if (normalized.includes("phone")) {
    return t("candidates.errors.validPhoneRequired", {
      minDigits: CANDIDATE_PHONE_MIN_DIGITS,
      maxDigits: CANDIDATE_PHONE_MAX_DIGITS,
    });
  }
  if (
    normalized.includes("password") &&
    normalized.includes(String(PASSWORD_MIN_LENGTH))
  ) {
    return t("auth.errorPasswordMinLength", { min: PASSWORD_MIN_LENGTH });
  }
  if (normalized.includes("password")) {
    return t("validation.passwordRequired");
  }
  if (normalized.includes("slug")) {
    return t("validation.orgSlugInvalid", { min: ORG_SLUG_MIN_LENGTH });
  }
  if (
    normalized.includes("organization name") &&
    normalized.includes(String(ORG_NAME_MIN_LENGTH))
  ) {
    return t("validation.orgNameMinLength", { min: ORG_NAME_MIN_LENGTH });
  }
  if (normalized.includes("organization name")) {
    return t("settings.orgNameRequiredError");
  }
  if (normalized.includes("first name") && normalized.includes("required")) {
    return t("candidates.errors.firstNameRequired");
  }
  if (normalized.includes("last name") && normalized.includes("required")) {
    return t("candidates.errors.lastNameRequired");
  }
  if (normalized.includes("url")) {
    return t("validation.invalidUrl");
  }
  if (normalized.includes("required")) {
    return t("validation.requiredField");
  }
  return rawMessage;
}

export interface MapApiFieldErrorsOptions<F extends string> {
  fieldMap: Partial<Record<string, F>>;
  codeToField?: Partial<Record<string, F>>;
  translateFieldError?: (field: F, rawMessage: string) => string;
  t: ApiTranslateFn;
}

/**
 * Maps backend `fieldErrors` and known field-specific error codes onto UI field keys.
 */
export function mapApiFieldErrors<F extends string>(
  error: AppErrorSource,
  options: MapApiFieldErrorsOptions<F>,
): Partial<Record<F, string>> {
  const { fieldMap, codeToField, translateFieldError, t } = options;
  const result: Partial<Record<F, string>> = {};
  const rawFieldErrors = getApiFieldErrors(error);

  for (const [rawKey, rawMsg] of Object.entries(rawFieldErrors)) {
    const targetField = fieldMap[rawKey];
    if (!targetField || targetField in result) continue;
    result[targetField] = translateFieldError
      ? translateFieldError(targetField, rawMsg)
      : translateBackendFieldMessage(rawMsg, t);
  }

  if (codeToField) {
    const code = getApiErrorCode(error);
    if (code) {
      const targetField = codeToField[code];
      if (targetField && !(targetField in result)) {
        result[targetField] = getApiErrorMessage(error, t);
      }
    }
  }

  return result;
}

/**
 * Extract localized error message from API error response or client error descriptor,
 * mapping machine-readable error codes to localized translation strings.
 */
export function getApiErrorMessage(
  error: AppErrorSource,
  t: ApiTranslateFn,
  defaultFallbackKey: TranslationKey = "errors.generic",
): string {
  if (!error) return "";

  if (typeof error === "object" && error !== null) {
    // 1. Axios / HTTP error response with response.data
    const extracted = extractResponsePayload(error);
    if (extracted) {
      const { payload, rawString, status } = extracted;
      let skippedRawBody = false;

      if (payload) {
        if (payload.code && typeof payload.code === "string") {
          const errorKey = `errors.${payload.code}` as TranslationKey;
          const params = {
            ...(payload.code === "RECOVERY_WINDOW_EXPIRED"
              ? { days: SOFT_DELETE_RECOVERY_DAYS }
              : {}),
            ...payload.params,
          };
          try {
            const translated = t(errorKey, params);
            if (translated && translated !== errorKey) {
              return translated;
            }
          } catch {
            // Fallthrough to message
          }
        }

        if (Array.isArray(payload.message)) {
          return payload.message.join("; ");
        }

        if (payload.message && typeof payload.message === "string") {
          return payload.message;
        }
      } else if (rawString && rawString.trim()) {
        if (!isHtmlOrOversizedString(rawString)) {
          return rawString;
        }
        skippedRawBody = true;
      }

      // Status code fallback if no usable payload code/message provided
      if (status) {
        if (status === 408) return t("errors.requestTimeout");
        if (status === 429) return t("errors.TOO_MANY_REQUESTS");
        if (status === 401) return t("errors.UNAUTHORIZED");
        if (status === 403) return t("errors.FORBIDDEN");
        if (status === 404) return t("errors.RESOURCE_NOT_FOUND");
        if (status >= 500) return t("errors.GENERIC_ERROR");
      }

      if (skippedRawBody) {
        return t(defaultFallbackKey);
      }
    }

    // 2. Transport / timeout errors (AxiosError without response, or Node/fetch network error codes)
    const errCode =
      "code" in error && typeof (error as { code?: unknown }).code === "string"
        ? (error as { code: string }).code
        : "";
    const errMessage =
      "message" in error &&
      typeof (error as { message?: unknown }).message === "string"
        ? (error as { message: string }).message
        : "";

    const hasResponse =
      "response" in error &&
      Boolean((error as { response?: unknown }).response);
    const isTimeoutError =
      TIMEOUT_ERROR_CODES.has(errCode) || /\btimeout\b/i.test(errMessage);
    const isNetworkError =
      NETWORK_ERROR_CODES.has(errCode) || errMessage.includes("Network Error");
    const isAxiosWithoutResponse =
      !hasResponse &&
      (axios.isAxiosError(error) ||
        errCode.startsWith("ERR_") ||
        errCode.startsWith("ECONN") ||
        TIMEOUT_ERROR_CODES.has(errCode) ||
        NETWORK_ERROR_CODES.has(errCode));

    if (isAxiosWithoutResponse) {
      if (isTimeoutError) {
        return t("errors.requestTimeout");
      }
      if (isNetworkError || axios.isAxiosError(error)) {
        return t("errors.networkError");
      }
      return t(defaultFallbackKey);
    }

    // 3. Direct code descriptor: { code: "ORG_NAME_REQUIRED", params?: ... }
    if (
      "code" in error &&
      typeof (error as { code?: unknown }).code === "string" &&
      !("response" in error)
    ) {
      const errObj = error as {
        code: string;
        params?: Record<string, string | number>;
        message?: string;
      };
      const errorKey = `errors.${errObj.code}` as TranslationKey;
      const params = {
        ...(errObj.code === "RECOVERY_WINDOW_EXPIRED"
          ? { days: SOFT_DELETE_RECOVERY_DAYS }
          : {}),
        ...errObj.params,
      };
      try {
        const translated = t(errorKey, params);
        if (translated && translated !== errorKey) {
          return translated;
        }
      } catch {
        // Fallthrough
      }
      if (errObj.message) return errObj.message;
    }
  }

  // 4. Error instance
  if (error instanceof Error) {
    if (/\btimeout\b/i.test(error.message)) {
      return t("errors.requestTimeout");
    }
    if (error.message.includes("Network Error")) {
      return t("errors.networkError");
    }
    if (isHtmlOrOversizedString(error.message)) {
      return t(defaultFallbackKey);
    }
    return error.message;
  }

  // 5. Plain string fallback
  if (typeof error === "string") {
    if (isHtmlOrOversizedString(error)) {
      return t(defaultFallbackKey);
    }
    return error;
  }

  return t(defaultFallbackKey);
}
