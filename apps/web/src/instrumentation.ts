import {
  ZERO_PII_DATA_COLLECTION,
  parseSentryTracesSampleRate,
  scrubSentryBreadcrumb,
  scrubSentryEvent,
} from "@haihire/shared";

let serverSentry: typeof import("@sentry/node") | null = null;

/**
 * Next.js 16 server instrumentation hook.
 * Dynamically imports `@sentry/node` only inside the Node.js runtime so Edge/client
 * bundles never pull in Node built-ins.
 */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== "nodejs") {
    return;
  }
  if (process.env.NODE_ENV === "test") {
    return;
  }

  const dsn =
    process.env.SENTRY_WEB_DSN?.trim() || process.env.SENTRY_DSN?.trim();
  if (!dsn) {
    return;
  }

  const sentry = await import("@sentry/node");
  sentry.init({
    dsn,
    environment:
      process.env.SENTRY_ENVIRONMENT?.trim() ||
      process.env.NODE_ENV ||
      "production",
    release: process.env.SENTRY_RELEASE?.trim() || undefined,
    dataCollection: { ...ZERO_PII_DATA_COLLECTION, httpBodies: [] },
    tracesSampleRate: parseSentryTracesSampleRate(
      process.env.SENTRY_TRACES_SAMPLE_RATE,
    ),
    beforeSend: (event) =>
      scrubSentryEvent(
        event as unknown as Record<string, unknown>,
      ) as unknown as typeof event,
    beforeBreadcrumb: (breadcrumb) =>
      scrubSentryBreadcrumb(
        breadcrumb as unknown as Record<string, unknown>,
      ) as unknown as typeof breadcrumb,
  });
  serverSentry = sentry;
}

export interface NextRequestErrorInfo {
  path?: string;
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
}

export interface NextRequestErrorContext {
  routerKind?: string;
  routePath?: string;
  routeType?: string;
}

/**
 * Captures Next.js SSR / Route Handler / Server Action errors with zero-PII tags.
 */
export function onRequestError(
  error: unknown,
  request: NextRequestErrorInfo,
  context: NextRequestErrorContext,
): void {
  if (!serverSentry) {
    return;
  }

  const rawRequestId = request?.headers?.["x-request-id"];
  const requestId = Array.isArray(rawRequestId)
    ? rawRequestId[0]
    : rawRequestId;

  serverSentry.withScope((scope) => {
    if (requestId) {
      scope.setTag("request_id", requestId);
    }
    if (context?.routerKind) {
      scope.setTag("router_kind", context.routerKind);
    }
    if (context?.routePath) {
      scope.setTag("route_path", context.routePath);
    }
    if (context?.routeType) {
      scope.setTag("route_type", context.routeType);
    }
    if (request?.method) {
      scope.setTag("http_method", request.method);
    }

    const normalized =
      error instanceof Error ? error : new Error(String(error));
    serverSentry?.captureException(normalized);
  });
}
