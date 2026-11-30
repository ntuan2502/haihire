import axios from "axios";
import type { TranslationKey } from "@/i18n";
import type { ApiErrorPayload } from "@haihire/shared";

export type AppErrorSource =
  | { code: string; params?: Record<string, string | number>; message?: string }
  | { response?: { data?: ApiErrorPayload } }
  | Error
  | string
  | unknown;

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

/**
 * Extract localized error message from API error response or client error descriptor,
 * mapping machine-readable error codes to localized translation strings.
 */
export function getApiErrorMessage(
  error: AppErrorSource,
  t: (key: TranslationKey, params?: Record<string, string | number>) => string,
  defaultFallbackKey: TranslationKey = "errors.generic",
): string {
  if (!error) return "";

  if (typeof error === "object" && error !== null) {
    // 1. Axios / HTTP error response with response.data
    if ("response" in error && (error as { response?: unknown }).response) {
      const axiosErr = error as { response?: { data?: unknown } };
      let data = axiosErr.response?.data;
      let skippedRawBody = false;

      // Handle cases where response body might be a JSON string
      if (typeof data === "string") {
        try {
          data = JSON.parse(data);
        } catch {
          // Keep as string
        }
      }

      const status = (axiosErr.response as { status?: number })?.status;

      if (data && typeof data === "object") {
        const payload = data as ApiErrorPayload & {
          message?: string | string[];
        };
        if (payload.code && typeof payload.code === "string") {
          const errorKey = `errors.${payload.code}` as TranslationKey;
          try {
            const translated = t(errorKey, payload.params);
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
      } else if (typeof data === "string" && data.trim()) {
        if (!isHtmlOrOversizedString(data)) {
          return data;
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
      try {
        const translated = t(errorKey, errObj.params);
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
