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
type RuntimeState = "pending" | "enabled" | "disabled";

const MAX_PENDING_EXCEPTIONS = 20;

let sentryModule: BrowserSentryModule | null = null;
let initializedDsn: string | null = null;
let initializedConfigKey: string | null = null;
let latestRequestedConfig: WebSentryConfig | null = null;
let initPromise: Promise<boolean> | null = null;
let bootstrapPromise: Promise<boolean> | null = null;
let runtimeState: RuntimeState = "pending";
let pendingUser: { id?: string; organizationId?: string | null } | null = null;
const pendingExceptions: Array<{
  error: unknown;
  context?: WebSentryErrorContext;
}> = [];

function normalizeConfig(config: WebSentryConfig) {
  const dsn = config.dsn?.trim() || "";
  const environment = config.environment?.trim() || "production";
  const release = config.release?.trim() || undefined;
  const tracesSampleRate = parseSentryTracesSampleRate(config.tracesSampleRate);
  const key = JSON.stringify({ dsn, environment, release, tracesSampleRate });
  return { dsn, environment, release, tracesSampleRate, key };
}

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

function flushPendingExceptions(mod: BrowserSentryModule): void {
  while (pendingExceptions.length > 0) {
    const queued = pendingExceptions.shift();
    if (queued) {
      sendException(mod, queued.error, queued.context);
    }
  }
}

function enqueuePendingException(
  error: unknown,
  context?: WebSentryErrorContext,
): void {
  if (pendingExceptions.length >= MAX_PENDING_EXCEPTIONS) {
    pendingExceptions.shift();
  }
  pendingExceptions.push({ error, context });
}

/**
 * Marks browser Sentry as explicitly disabled (e.g. after `/auth/public-config`
 * confirms no DSN is configured) and discards queued startup exceptions.
 */
export function markWebSentryDisabled(): void {
  runtimeState = "disabled";
  pendingExceptions.length = 0;
}

/**
 * Lazily initializes `@sentry/browser` at runtime (no build-time DSN baked into Docker image).
 * Safely reapplies updated runtime settings (environment, release, sample rate) if called
 * after an earlier fallback initialization with the same DSN.
 */
export async function initWebSentry(config: WebSentryConfig): Promise<boolean> {
  const normalized = normalizeConfig(config);
  if (!normalized.dsn || typeof window === "undefined") {
    return false;
  }

  latestRequestedConfig = config;

  if (initializedConfigKey === normalized.key && sentryModule) {
    runtimeState = "enabled";
    flushPendingExceptions(sentryModule);
    return true;
  }

  if (initPromise) {
    await initPromise;
    if (
      latestRequestedConfig &&
      normalizeConfig(latestRequestedConfig).key !== initializedConfigKey
    ) {
      return initWebSentry(latestRequestedConfig);
    }
    return Boolean(sentryModule && initializedDsn);
  }

  initPromise = (async () => {
    try {
      const mod = await import("@sentry/browser");
      mod.init({
        dsn: normalized.dsn,
        environment: normalized.environment,
        release: normalized.release,
        dataCollection: { ...ZERO_PII_DATA_COLLECTION, httpBodies: [] },
        tracesSampleRate: normalized.tracesSampleRate,
        integrations: (defaultIntegrations) =>
          defaultIntegrations.map((integration) =>
            integration.name === "Breadcrumbs" &&
            typeof mod.breadcrumbsIntegration === "function"
              ? mod.breadcrumbsIntegration({ dom: false })
              : integration,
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

      sentryModule = mod;
      initializedDsn = normalized.dsn;
      initializedConfigKey = normalized.key;
      runtimeState = "enabled";
      applyUserScope(mod, pendingUser);
      flushPendingExceptions(mod);
      return true;
    } catch {
      return false;
    } finally {
      initPromise = null;
    }
  })();

  const result = await initPromise;
  if (
    result &&
    latestRequestedConfig &&
    normalizeConfig(latestRequestedConfig).key !== initializedConfigKey
  ) {
    return initWebSentry(latestRequestedConfig);
  }
  return result;
}

/**
 * Bootstraps browser Sentry directly from `/auth/public-config` for root-layout
 * failures (`global-error.tsx`) where `ErrorTrackingProvider` never mounted.
 */
export async function bootstrapWebSentryFromPublicConfig(): Promise<boolean> {
  if (typeof window === "undefined") {
    return false;
  }
  if (sentryModule && initializedDsn) {
    return true;
  }
  if (runtimeState === "disabled") {
    return false;
  }
  if (bootstrapPromise) {
    return bootstrapPromise;
  }

  bootstrapPromise = (async () => {
    try {
      const apiBase = (process.env.NEXT_PUBLIC_API_URL || "/api").replace(
        /\/+$/,
        "",
      );
      const res = await fetch(`${apiBase}/auth/public-config`, {
        method: "GET",
        credentials: "omit",
        signal: AbortSignal.timeout(3000),
      });
      if (!res.ok) {
        return false;
      }
      const cfg = (await res.json()) as {
        sentryDsn?: string | null;
        sentryEnvironment?: string | null;
        sentryRelease?: string | null;
        sentryTracesSampleRate?: number;
      };
      if (!cfg?.sentryDsn?.trim()) {
        markWebSentryDisabled();
        return false;
      }
      return initWebSentry({
        dsn: cfg.sentryDsn,
        environment: cfg.sentryEnvironment,
        release: cfg.sentryRelease,
        tracesSampleRate: cfg.sentryTracesSampleRate,
      });
    } catch {
      return false;
    } finally {
      bootstrapPromise = null;
    }
  })();

  return bootstrapPromise;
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
 * Queues errors while runtime initialization is pending (bounded FIFO) and
 * bootstraps directly from `/auth/public-config` for `global-error.tsx`.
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
  if (runtimeState === "disabled") {
    return;
  }

  enqueuePendingException(error, context);

  const fallbackDsn = process.env.NEXT_PUBLIC_SENTRY_DSN?.trim();
  if (fallbackDsn) {
    void initWebSentry({
      dsn: fallbackDsn,
      environment: process.env.NODE_ENV,
    });
  } else if (context?.boundary === "fullscreen") {
    void bootstrapWebSentryFromPublicConfig();
  }
}

/** @internal Test helper for resetting module state between tests. */
export function __resetWebSentryForTests(): void {
  sentryModule = null;
  initializedDsn = null;
  initializedConfigKey = null;
  latestRequestedConfig = null;
  initPromise = null;
  bootstrapPromise = null;
  runtimeState = "pending";
  pendingUser = null;
  pendingExceptions.length = 0;
}
