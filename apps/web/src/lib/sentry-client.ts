import {
  ZERO_PII_DATA_COLLECTION,
  parseSentryTracesSampleRate,
  scrubSentryBreadcrumb,
  scrubSentryEvent,
} from "@haihire/shared";

export interface WebSentryConfig {
  dsn?: string | null;
  environment?: string | null;
  release?: string | null;
  tracesSampleRate?: number;
}

export interface WebSentryErrorContext {
  boundary?: string;
  digest?: string;
}

type BrowserSentryModule = typeof import("@sentry/browser");

let sentryModule: BrowserSentryModule | null = null;
let initializedDsn: string | null = null;
let initPromise: Promise<boolean> | null = null;
let pendingUser: { id?: string; organizationId?: string | null } | null = null;
const pendingExceptions: Array<{
  error: unknown;
  context?: WebSentryErrorContext;
}> = [];

function applyUserScope(
  mod: BrowserSentryModule,
  user: { id?: string; organizationId?: string | null } | null,
): void {
  if (user?.id) {
    mod.setUser({ id: user.id });
  } else {
    mod.setUser(null);
  }
  mod.setTag("organization_id", user?.organizationId ?? "");
}

function sendException(
  mod: BrowserSentryModule,
  error: unknown,
  context?: WebSentryErrorContext,
): void {
  mod.withScope((scope) => {
    if (context?.boundary) {
      scope.setTag("error_boundary", context.boundary);
    }
    if (context?.digest) {
      scope.setTag("nextjs_digest", context.digest);
    }
    const normalized =
      error instanceof Error ? error : new Error(String(error));
    mod.captureException(normalized);
  });
}

/**
 * Lazily initializes `@sentry/browser` at runtime (no build-time DSN baked into Docker image).
 * Safely no-ops when DSN is empty or unset.
 */
export async function initWebSentry(config: WebSentryConfig): Promise<boolean> {
  const dsn = config.dsn?.trim();
  if (!dsn || typeof window === "undefined") {
    return false;
  }
  if (initializedDsn === dsn && sentryModule) {
    return true;
  }
  if (initPromise) {
    return initPromise;
  }

  initPromise = (async () => {
    try {
      const mod = await import("@sentry/browser");
      mod.init({
        dsn,
        environment: config.environment?.trim() || "production",
        release: config.release?.trim() || undefined,
        dataCollection: { ...ZERO_PII_DATA_COLLECTION, httpBodies: [] },
        tracesSampleRate: parseSentryTracesSampleRate(config.tracesSampleRate),
        beforeSend: (event) =>
          scrubSentryEvent(
            event as unknown as Record<string, unknown>,
          ) as unknown as typeof event,
        beforeBreadcrumb: (breadcrumb) =>
          scrubSentryBreadcrumb(
            breadcrumb as unknown as Record<string, unknown>,
          ) as unknown as typeof breadcrumb,
      });

      sentryModule = mod;
      initializedDsn = dsn;
      applyUserScope(mod, pendingUser);

      while (pendingExceptions.length > 0) {
        const queued = pendingExceptions.shift();
        if (queued) {
          sendException(mod, queued.error, queued.context);
        }
      }
      return true;
    } catch {
      return false;
    } finally {
      initPromise = null;
    }
  })();

  return initPromise;
}

/**
 * Associates only opaque user/organization IDs with browser error events (zero PII).
 */
export function setWebSentryUser(
  user: { id?: string; organizationId?: string | null } | null,
): void {
  pendingUser = user;
  if (sentryModule && initializedDsn) {
    applyUserScope(sentryModule, user);
  }
}

/**
 * Captures a browser error boundary or client exception when Sentry is enabled.
 * Falls back to `NEXT_PUBLIC_SENTRY_DSN` if runtime config has not finished loading yet.
 */
export function captureWebException(
  error: unknown,
  context?: WebSentryErrorContext,
): void {
  if (typeof window === "undefined") {
    return;
  }
  if (sentryModule && initializedDsn) {
    sendException(sentryModule, error, context);
    return;
  }

  const fallbackDsn = process.env.NEXT_PUBLIC_SENTRY_DSN?.trim();
  if (fallbackDsn) {
    pendingExceptions.push({ error, context });
    void initWebSentry({
      dsn: fallbackDsn,
      environment: process.env.NODE_ENV,
    });
  }
}

/** @internal Test helper for resetting module state between tests. */
export function __resetWebSentryForTests(): void {
  sentryModule = null;
  initializedDsn = null;
  initPromise = null;
  pendingUser = null;
  pendingExceptions.length = 0;
}
