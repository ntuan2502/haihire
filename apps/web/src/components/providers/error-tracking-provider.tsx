"use client";

import { useEffect } from "react";
import { useAuth } from "@/context/auth-context";
import { usePublicAuthConfig } from "@/hooks/use-public-auth-config";
import {
  initWebSentry,
  markWebSentryDisabled,
  setWebSentryUser,
} from "@/lib/sentry-client";

/**
 * Bootstraps browser Sentry / GlitchTip error tracking at runtime using
 * `/auth/public-config` (with `NEXT_PUBLIC_SENTRY_DSN` fallback for local dev).
 * Keeps zero-PII user context synced with the authenticated session.
 */
export function ErrorTrackingProvider() {
  const { user } = useAuth();
  const { data: publicConfig, isFetched } = usePublicAuthConfig();

  const fallbackDsn = process.env.NEXT_PUBLIC_SENTRY_DSN ?? null;
  const dsn = publicConfig?.sentryDsn ?? fallbackDsn;
  const environment =
    publicConfig?.sentryEnvironment ?? process.env.NODE_ENV ?? "production";
  const release = publicConfig?.sentryRelease ?? null;
  const tracesSampleRate = publicConfig?.sentryTracesSampleRate ?? 0;

  useEffect(() => {
    if (dsn) {
      void initWebSentry({
        dsn,
        environment,
        release,
        tracesSampleRate,
      });
      return;
    }
    if (isFetched && !fallbackDsn) {
      markWebSentryDisabled();
    }
  }, [dsn, environment, fallbackDsn, isFetched, release, tracesSampleRate]);

  useEffect(() => {
    setWebSentryUser(
      user ? { id: user.id, organizationId: user.organizationId } : null,
    );
  }, [user]);

  return null;
}
