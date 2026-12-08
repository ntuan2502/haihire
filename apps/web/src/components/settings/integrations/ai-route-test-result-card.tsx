"use client";

import type { TestAiRouteResponse } from "@haihire/shared";
import { CheckCircle2, XCircle } from "lucide-react";
import { useI18n } from "@/i18n";
import { cn } from "@/lib/utils";

export interface AiRouteTestResultCardProps {
  result: TestAiRouteResponse;
}

/**
 * Shared inline route test latency and per-connection result summary card.
 */
export function AiRouteTestResultCard({ result }: AiRouteTestResultCardProps) {
  const { t } = useI18n();
  const okCount = result.attempts.filter((a) => a.ok).length;

  return (
    <div className="rounded-lg border border-border bg-background/80 p-3 space-y-2 text-xs">
      <div
        className={cn(
          "font-medium flex items-center gap-1.5",
          result.ok
            ? "text-emerald-700 dark:text-emerald-400"
            : "text-destructive",
        )}
      >
        {result.ok ? (
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        ) : (
          <XCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        )}
        <span>
          {result.ok
            ? t("settings.integrations.ai.routeTestOk", {
                ok: okCount,
                total: result.attempts.length,
              })
            : t("settings.integrations.ai.routeTestFailed", {
                total: result.attempts.length,
              })}
        </span>
      </div>

      <div className="space-y-1">
        {result.attempts.map((attempt) => (
          <div
            key={attempt.connectionId}
            className="flex flex-wrap items-center justify-between gap-2 text-[11px]"
          >
            <span className="text-foreground font-medium truncate">
              {attempt.connectionName} ({attempt.modelId})
            </span>
            {attempt.ok ? (
              <span className="text-emerald-700 dark:text-emerald-400 font-mono tabular-nums">
                {t("settings.integrations.ai.routeResultLatency", {
                  ms: attempt.latencyMs,
                })}
              </span>
            ) : (
              <span className="text-destructive break-words max-w-md">
                {attempt.error}
              </span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
