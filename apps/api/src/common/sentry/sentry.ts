import * as Sentry from "@sentry/node";
import {
  ZERO_PII_DATA_COLLECTION,
  scrubSentryBreadcrumb,
  scrubSentryEvent,
} from "@haihire/shared";
import { env } from "../../config/env";

export interface ApiSentryContext {
  requestId?: string;
  organizationId?: string;
  userId?: string;
  queue?: string;
  jobName?: string;
  method?: string;
  route?: string;
  statusCode?: number;
  tags?: Record<string, string>;
  extra?: Record<string, unknown>;
}

let initialized = false;

/**
 * Initializes Sentry / GlitchTip error tracking for the NestJS API when `SENTRY_DSN` is set.
 * Enforces `sendDefaultPii: false` and zero-PII scrubbing on all events and breadcrumbs.
 */
export function initApiSentry(): boolean {
  if (initialized) {
    return true;
  }
  if (!env.SENTRY_DSN || env.NODE_ENV === "test") {
    return false;
  }

  Sentry.init({
    dsn: env.SENTRY_DSN,
    environment: env.SENTRY_ENVIRONMENT ?? env.NODE_ENV,
    release: env.SENTRY_RELEASE,
    dataCollection: { ...ZERO_PII_DATA_COLLECTION, httpBodies: [] },
    tracesSampleRate: env.SENTRY_TRACES_SAMPLE_RATE,
    beforeSend: (event) =>
      scrubSentryEvent(
        event as unknown as Record<string, unknown>,
      ) as unknown as typeof event,
    beforeBreadcrumb: (breadcrumb) =>
      scrubSentryBreadcrumb(
        breadcrumb as unknown as Record<string, unknown>,
      ) as unknown as typeof breadcrumb,
  });

  initialized = true;
  return true;
}

export function isApiSentryEnabled(): boolean {
  return initialized;
}

/**
 * Captures an exception with zero-PII contextual tags (IDs, route template, queue name).
 * Safely no-ops when Sentry is not initialized.
 */
export function captureApiException(
  error: unknown,
  context?: ApiSentryContext,
): void {
  if (!initialized) {
    return;
  }

  Sentry.withScope((scope) => {
    if (context?.requestId) {
      scope.setTag("request_id", context.requestId);
    }
    if (context?.organizationId) {
      scope.setTag("organization_id", context.organizationId);
    }
    if (context?.userId) {
      scope.setUser({ id: context.userId });
    }
    if (context?.queue) {
      scope.setTag("queue", context.queue);
    }
    if (context?.jobName) {
      scope.setTag("job_name", context.jobName);
    }
    if (context?.method) {
      scope.setTag("http_method", context.method);
    }
    if (context?.route) {
      scope.setTag("http_route", context.route);
    }
    if (typeof context?.statusCode === "number") {
      scope.setTag("http_status", String(context.statusCode));
    }
    if (context?.tags) {
      for (const [key, value] of Object.entries(context.tags)) {
        scope.setTag(key, value);
      }
    }
    if (context?.extra) {
      for (const [key, value] of Object.entries(context.extra)) {
        scope.setExtra(key, value);
      }
    }

    const normalized =
      error instanceof Error ? error : new Error(String(error));
    Sentry.captureException(normalized);
  });
}

/**
 * Flushes buffered Sentry events during shutdown. Non-throwing.
 */
export async function flushApiSentry(timeoutMs = 2000): Promise<void> {
  if (!initialized) {
    return;
  }
  try {
    await Sentry.flush(timeoutMs);
  } catch {
    // Non-fatal during shutdown
  }
}

/** @internal Test helper for resetting initialization state. */
export function __setApiSentryInitializedForTests(value: boolean): void {
  initialized = value;
}
