"use client";

import { useEffect, useRef } from "react";
import { useTheme } from "next-themes";
import { useOptionalI18n } from "@/i18n/optional";
import { usePublicAuthConfig } from "@/hooks/use-public-auth-config";
import { FieldError } from "./field-error";

interface TurnstileApi {
  render: (
    container: HTMLElement,
    options: {
      sitekey: string;
      theme?: "light" | "dark" | "auto";
      language?: string;
      callback?: (token: string) => void;
      "expired-callback"?: () => void;
      "error-callback"?: () => void;
    },
  ) => string;
  reset: (widgetId: string) => void;
  remove: (widgetId: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const TURNSTILE_SCRIPT_SRC =
  "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
let turnstileScriptPromise: Promise<void> | null = null;

function loadTurnstileScript(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (window.turnstile) return Promise.resolve();
  if (turnstileScriptPromise) return turnstileScriptPromise;

  turnstileScriptPromise = new Promise<void>((resolve, reject) => {
    const cleanupFailedScript = (scriptEl: HTMLScriptElement) => {
      scriptEl.onload = null;
      scriptEl.onerror = null;
      scriptEl.remove();
      turnstileScriptPromise = null;
      reject(new Error("Failed to load Turnstile script"));
    };

    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${TURNSTILE_SCRIPT_SRC}"]`,
    );
    if (existing) {
      const handleLoad = () => resolve();
      const handleError = () => cleanupFailedScript(existing);
      existing.addEventListener("load", handleLoad, { once: true });
      existing.addEventListener("error", handleError, { once: true });
      return;
    }

    const script = document.createElement("script");
    script.src = TURNSTILE_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => cleanupFailedScript(script);
    document.head.appendChild(script);
  });

  return turnstileScriptPromise;
}

export interface TurnstileWidgetProps {
  id?: string;
  onToken: (token: string) => void;
  onExpire?: () => void;
  onError?: () => void;
  resetKey?: number;
  error?: string | null;
}

export function TurnstileWidget({
  id = "turnstile-widget",
  onToken,
  onExpire,
  onError,
  resetKey = 0,
  error,
}: TurnstileWidgetProps) {
  const { data: config } = usePublicAuthConfig();
  const { resolvedTheme } = useTheme();
  const { locale } = useOptionalI18n();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const widgetIdRef = useRef<string | null>(null);
  const callbacksRef = useRef({ onToken, onExpire, onError });

  useEffect(() => {
    callbacksRef.current = { onToken, onExpire, onError };
  }, [onToken, onExpire, onError]);

  const enabled = Boolean(config?.turnstileEnabled && config.turnstileSiteKey);
  const siteKey = config?.turnstileSiteKey ?? null;
  const widgetTheme: "light" | "dark" =
    resolvedTheme === "dark" ? "dark" : "light";
  const widgetLang = locale === "vi" ? "vi" : "en";

  useEffect(() => {
    if (!enabled || !siteKey || !containerRef.current) return;
    let cancelled = false;
    const container = containerRef.current;

    loadTurnstileScript()
      .then(() => {
        if (cancelled || !window.turnstile || !container) return;
        if (widgetIdRef.current) {
          try {
            window.turnstile.remove(widgetIdRef.current);
          } catch {
            // Ignore stale widget removal
          }
          widgetIdRef.current = null;
        }
        widgetIdRef.current = window.turnstile.render(container, {
          sitekey: siteKey,
          theme: widgetTheme,
          language: widgetLang,
          callback: (token) => callbacksRef.current.onToken(token),
          "expired-callback": () => callbacksRef.current.onExpire?.(),
          "error-callback": () => callbacksRef.current.onError?.(),
        });
      })
      .catch(() => {
        if (!cancelled) {
          callbacksRef.current.onError?.();
        }
      });

    return () => {
      cancelled = true;
      if (widgetIdRef.current && window.turnstile) {
        try {
          window.turnstile.remove(widgetIdRef.current);
        } catch {
          // Ignore stale widget removal
        }
        widgetIdRef.current = null;
      }
    };
  }, [enabled, siteKey, widgetTheme, widgetLang]);

  useEffect(() => {
    if (resetKey > 0 && widgetIdRef.current && window.turnstile) {
      try {
        window.turnstile.reset(widgetIdRef.current);
      } catch {
        // Ignore reset failures during unmount
      }
    }
  }, [resetKey]);

  const errorId = `${id}-error`;

  if (!enabled) {
    if (!error) {
      return null;
    }
    return (
      <div id={id} aria-describedby={errorId}>
        <FieldError id={errorId} message={error} />
      </div>
    );
  }

  return (
    <div
      className="space-y-1.5"
      id={id}
      aria-describedby={error ? errorId : undefined}
    >
      <div ref={containerRef} className="min-h-[65px]" />
      {error && <FieldError id={errorId} message={error} />}
    </div>
  );
}
