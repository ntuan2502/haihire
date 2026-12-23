/**
 * Strict zero-PII `dataCollection` policy for Sentry SDK v11+ (`@sentry/node`, `@sentry/browser`).
 * Explicitly disables automatic collection of user info, cookies, headers, HTTP bodies, query params,
 * database query data, queue payloads, GenAI inputs/outputs, MCP content, and stack frame variables.
 */
export const ZERO_PII_DATA_COLLECTION = {
  userInfo: false,
  cookies: false,
  httpHeaders: false,
  httpBodies: [] as [],
  urlQueryParams: false,
  graphQL: { document: false, variables: false },
  genAI: { inputs: false, outputs: false },
  mcp: { inputs: false, outputs: false },
  databaseQueryData: false,
  queues: false,
  stackFrameVariables: false,
  frameContextLines: 5,
} as const;

const SENSITIVE_HEADER_KEYS = new Set([
  "authorization",
  "cookie",
  "set-cookie",
  "x-csrf-token",
  "x-api-key",
  "proxy-authorization",
]);

const SENSITIVE_DATA_KEY_PATTERN =
  /pass(word)?|token|secret|cookie|authorization|email|phone|resume|cv|api[-_]?key|credential/i;

const EMAIL_PATTERN = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const BEARER_PATTERN = /Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi;
const SENSITIVE_QUERY_PARAM_PATTERN =
  /(\b(?:token|password|secret|code|key|signature|access_token|refresh_token)=)([^&\s]+)/gi;

const MAX_SCRUB_DEPTH = 6;

const INVITE_LINK_PATH_PATTERN =
  /(\/(?:organizations\/)?invite-links\/(?:public|join))\/[^/?#\s]+/gi;
const INVITE_JOIN_PATH_PATTERN = /(\/invites\/join)\/[^/?#\s]+/gi;
const AUTH_TOKEN_PATH_PATTERN =
  /(\/auth\/(?:reset-password|verify-email|join))\/[^/?#\s]+/gi;

/**
 * Redacts invite/auth path tokens, bearer tokens, sensitive query parameters,
 * and email addresses from free-form text.
 */
export function redactSensitiveText(input: string): string {
  return input
    .replace(INVITE_LINK_PATH_PATTERN, "$1/[redacted]")
    .replace(INVITE_JOIN_PATH_PATTERN, "$1/[redacted]")
    .replace(AUTH_TOKEN_PATH_PATTERN, "$1/[redacted]")
    .replace(BEARER_PATTERN, "Bearer [redacted]")
    .replace(SENSITIVE_QUERY_PARAM_PATTERN, "$1[redacted]")
    .replace(EMAIL_PATTERN, "[redacted-email]");
}

/**
 * Parses and clamps a Sentry traces sample rate to `[0, 1]`, defaulting to `0`.
 */
export function parseSentryTracesSampleRate(
  raw: string | number | undefined | null,
): number {
  if (raw === undefined || raw === null || raw === "") {
    return 0;
  }
  const num = typeof raw === "number" ? raw : Number(String(raw).trim());
  if (!Number.isFinite(num) || num <= 0) {
    return 0;
  }
  if (num >= 1) {
    return 1;
  }
  return num;
}

function scrubValue(
  value: unknown,
  seen: WeakSet<object>,
  depth: number,
): unknown {
  if (typeof value === "string") {
    return redactSensitiveText(value);
  }
  if (value === null || typeof value !== "object") {
    return value;
  }
  if (seen.has(value)) {
    return "[circular]";
  }
  if (depth >= MAX_SCRUB_DEPTH) {
    return "[truncated]";
  }

  seen.add(value);
  if (Array.isArray(value)) {
    return value.map((item) => scrubValue(item, seen, depth + 1));
  }

  const record = value as Record<string, unknown>;
  const cleaned: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(record)) {
    if (SENSITIVE_DATA_KEY_PATTERN.test(key)) {
      cleaned[key] = "[redacted]";
    } else {
      cleaned[key] = scrubValue(entry, seen, depth + 1);
    }
  }
  return cleaned;
}

/**
 * Scrubs PII from a Sentry breadcrumb before attaching it to an event.
 */
export function scrubSentryBreadcrumb<T extends Record<string, unknown>>(
  breadcrumb: T,
): T | null {
  if (
    breadcrumb.category === "ui.click" ||
    breadcrumb.category === "ui.input"
  ) {
    return null;
  }

  const seen = new WeakSet<object>();
  const copy: Record<string, unknown> = { ...breadcrumb };

  if (typeof copy.message === "string") {
    copy.message = redactSensitiveText(copy.message);
  }

  if (copy.data && typeof copy.data === "object") {
    copy.data = scrubValue(copy.data, seen, 0);
  }

  return copy as T;
}

/**
 * Enforces HaiHire zero-PII guarantees on outgoing Sentry / GlitchTip events.
 * Strips cookies, auth headers, request bodies, user emails/IPs, and redacts sensitive fields.
 */
export function scrubSentryEvent<T extends Record<string, unknown>>(
  event: T,
): T {
  const seen = new WeakSet<object>();
  const copy: Record<string, unknown> = { ...event };

  // Message & exception messages
  if (typeof copy.message === "string") {
    copy.message = redactSensitiveText(copy.message);
  }

  if (copy.exception && typeof copy.exception === "object") {
    const exceptionObj = copy.exception as Record<string, unknown>;
    if (Array.isArray(exceptionObj.values)) {
      copy.exception = {
        ...exceptionObj,
        values: exceptionObj.values.map((val) => {
          if (!val || typeof val !== "object") return val;
          const v = val as Record<string, unknown>;
          return {
            ...v,
            ...(typeof v.value === "string"
              ? { value: redactSensitiveText(v.value) }
              : {}),
          };
        }),
      };
    }
  }

  // Request scrubbing
  if (copy.request && typeof copy.request === "object") {
    const req = { ...(copy.request as Record<string, unknown>) };
    delete req.data;
    delete req.cookies;

    if (typeof req.url === "string") {
      req.url = redactSensitiveText(req.url);
    }
    if (typeof req.query_string === "string") {
      req.query_string = redactSensitiveText(req.query_string);
    } else if (req.query_string && typeof req.query_string === "object") {
      req.query_string = scrubValue(req.query_string, seen, 0);
    }

    if (req.headers && typeof req.headers === "object") {
      const cleanedHeaders: Record<string, unknown> = {};
      for (const [key, val] of Object.entries(
        req.headers as Record<string, unknown>,
      )) {
        if (SENSITIVE_HEADER_KEYS.has(key.toLowerCase())) {
          continue;
        }
        cleanedHeaders[key] =
          typeof val === "string" ? redactSensitiveText(val) : val;
      }
      req.headers = cleanedHeaders;
    }

    copy.request = req;
  }

  // User scrubbing: keep ONLY opaque ID
  if (copy.user && typeof copy.user === "object") {
    const userObj = copy.user as Record<string, unknown>;
    if (userObj.id !== undefined && userObj.id !== null && userObj.id !== "") {
      copy.user = { id: String(userObj.id) };
    } else {
      delete copy.user;
    }
  }

  // Tags: preserve opaque IDs while redacting emails, tokens, and sensitive keys
  if (copy.tags && typeof copy.tags === "object") {
    const cleanedTags: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(
      copy.tags as Record<string, unknown>,
    )) {
      if (SENSITIVE_DATA_KEY_PATTERN.test(key)) {
        cleanedTags[key] = "[redacted]";
      } else if (typeof val === "string") {
        cleanedTags[key] = redactSensitiveText(val);
      } else {
        cleanedTags[key] = val;
      }
    }
    copy.tags = cleanedTags;
  }

  // Breadcrumbs
  if (Array.isArray(copy.breadcrumbs)) {
    copy.breadcrumbs = copy.breadcrumbs
      .map((crumb) =>
        crumb && typeof crumb === "object"
          ? scrubSentryBreadcrumb(crumb as Record<string, unknown>)
          : crumb,
      )
      .filter((crumb) => crumb !== null);
  }

  // Extra & Contexts
  if (copy.extra && typeof copy.extra === "object") {
    copy.extra = scrubValue(copy.extra, seen, 0);
  }
  if (copy.contexts && typeof copy.contexts === "object") {
    copy.contexts = scrubValue(copy.contexts, seen, 0);
  }

  return copy as T;
}
