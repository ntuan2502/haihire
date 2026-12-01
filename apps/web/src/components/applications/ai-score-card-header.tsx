"use client";

import Link from "next/link";
import {
  Brain,
  ChevronDown,
  ChevronUp,
  ChevronsUpDown,
  Loader2,
  RefreshCw,
  Settings,
  Sparkles,
} from "lucide-react";
import type { AiCriterionEvaluation, ApplicationAiEvaluation } from "@/types";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n";
import { cn } from "@/lib/utils";
import {
  getScoreBarColorClass,
  getScoreTextColorClass,
} from "./ai-score-helpers";

interface AiScoreTriggerButtonProps {
  label: string;
  icon: "run" | "rescore";
  canScore: boolean;
  isAiEnabled: boolean;
  isPending: boolean;
  isInFlight: boolean;
  onRunScore: () => void;
}

export function AiScoreTriggerButton({
  label,
  icon,
  canScore,
  isAiEnabled,
  isPending,
  isInFlight,
  onRunScore,
}: AiScoreTriggerButtonProps) {
  const { t } = useI18n();
  if (!canScore || !isAiEnabled) return null;

  return (
    <Button
      type="button"
      variant="default"
      size="sm"
      onClick={onRunScore}
      disabled={isPending || isInFlight}
      className="h-8 px-3 text-xs font-medium gap-1.5 cursor-pointer shrink-0"
    >
      {isPending ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
      ) : icon === "rescore" ? (
        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
      ) : (
        <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
      )}
      <span>
        {isPending ? t("applications.aiEvaluation.scoringButton") : label}
      </span>
    </Button>
  );
}

interface AiScoreCardHeaderProps {
  isCompact: boolean;
  isUnscored: boolean;
  hasScore: boolean;
  effectiveScore: number | null;
  criteriaResults: AiCriterionEvaluation[] | null;
  evaluation: ApplicationAiEvaluation | null;
  isCardCollapsed: boolean;
  onToggleCardCollapse: () => void;
  allExpanded: boolean;
  onToggleExpandAll: () => void;
  canScore: boolean;
  isAiEnabled: boolean;
  aiStatusLoaded: boolean;
  canManageIntegrations: boolean;
  isInFlight: boolean;
  isTriggerPending: boolean;
  onRunScore: () => void;
}

export function AiScoreCardHeader({
  isCompact,
  isUnscored,
  hasScore,
  effectiveScore,
  criteriaResults,
  evaluation,
  isCardCollapsed,
  onToggleCardCollapse,
  allExpanded,
  onToggleExpandAll,
  canScore,
  isAiEnabled,
  aiStatusLoaded,
  canManageIntegrations,
  isInFlight,
  isTriggerPending,
  onRunScore,
}: AiScoreCardHeaderProps) {
  const { t } = useI18n();

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-2.5 min-w-0">
        <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10 text-primary shrink-0">
          <Brain className="h-4 w-4" aria-hidden="true" />
        </div>
        <span className="text-sm font-semibold text-foreground">
          {t("applications.aiEvaluation.title")}
        </span>

        {isUnscored && (
          <span className="text-xs text-muted-foreground">
            {t("applications.aiEvaluation.notRunYet")}
          </span>
        )}

        {hasScore && typeof effectiveScore === "number" && (
          <>
            <span className="font-mono tabular-nums text-sm font-bold">
              <span className={getScoreTextColorClass(effectiveScore)}>
                {effectiveScore}
              </span>
              <span className="text-muted-foreground font-normal text-xs">
                /100
              </span>
            </span>

            {!isCompact && (
              <div className="h-2 w-24 sm:w-32 bg-muted rounded-full overflow-hidden shrink-0">
                <div
                  className={cn(
                    "h-full rounded-full transition-[width] duration-500",
                    getScoreBarColorClass(effectiveScore),
                  )}
                  style={{
                    width: `${Math.max(0, Math.min(100, effectiveScore))}%`,
                  }}
                />
              </div>
            )}

            {criteriaResults && criteriaResults.length > 0 && (
              <span className="text-xs text-muted-foreground">
                {t("applications.aiEvaluation.criteriaCount", {
                  count: criteriaResults.length,
                })}
              </span>
            )}
          </>
        )}

        {evaluation?.isStale && (
          <span
            title={t("applications.aiEvaluation.staleHint")}
            className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-amber-500/10 text-amber-700 dark:text-amber-300 shrink-0"
          >
            {t("applications.aiEvaluation.staleBadge")}
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1.5 max-w-full">
        {!isCompact &&
          criteriaResults &&
          criteriaResults.length > 0 &&
          !isCardCollapsed && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onToggleExpandAll}
              className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground gap-1 cursor-pointer"
            >
              <ChevronsUpDown className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {allExpanded
                  ? t("applications.aiEvaluation.collapseAll")
                  : t("applications.aiEvaluation.expandAll")}
              </span>
            </Button>
          )}

        {hasScore && !isInFlight && (
          <AiScoreTriggerButton
            label={t("applications.aiEvaluation.rescoreButton")}
            icon="rescore"
            canScore={canScore}
            isAiEnabled={isAiEnabled}
            isPending={isTriggerPending}
            isInFlight={isInFlight}
            onRunScore={onRunScore}
          />
        )}

        {isUnscored &&
          (aiStatusLoaded && !isAiEnabled ? (
            canManageIntegrations && (
              <Link
                href="/settings/integrations/ai"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline shrink-0"
              >
                <Settings className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t("applications.aiEvaluation.configureAiLink")}</span>
              </Link>
            )
          ) : (
            <AiScoreTriggerButton
              label={t("applications.aiEvaluation.scoreButton")}
              icon="run"
              canScore={canScore}
              isAiEnabled={isAiEnabled}
              isPending={isTriggerPending}
              isInFlight={isInFlight}
              onRunScore={onRunScore}
            />
          ))}

        {!isCompact && (hasScore || isUnscored) && (
          <button
            type="button"
            onClick={onToggleCardCollapse}
            aria-expanded={!isCardCollapsed}
            aria-label={
              isCardCollapsed
                ? t("applications.aiEvaluation.expandAll")
                : t("applications.aiEvaluation.collapseAll")
            }
            className="h-7 w-7 rounded-md flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-accent cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {isCardCollapsed ? (
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        )}
      </div>
    </div>
  );
}
