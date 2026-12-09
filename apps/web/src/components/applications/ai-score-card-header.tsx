"use client";

import {
  Brain,
  ChevronDown,
  ChevronUp,
  ChevronsUpDown,
  RefreshCw,
  Settings,
  Sparkles,
} from "lucide-react";
import type { AiCriterionEvaluation, ApplicationAiEvaluation } from "@/types";
import { AppButton } from "@/components/shared";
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
    <AppButton
      type="button"
      variant="default"
      icon={icon === "rescore" ? RefreshCw : Sparkles}
      pending={isPending}
      disabled={isInFlight}
      onClick={onRunScore}
      className="shrink-0"
    >
      {isPending ? t("applications.aiEvaluation.scoringButton") : label}
    </AppButton>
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
        <h3 className="text-sm font-semibold text-foreground">
          {t("applications.aiEvaluation.title")}
        </h3>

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
              <div
                role="progressbar"
                aria-valuenow={Math.max(0, Math.min(100, effectiveScore))}
                aria-valuemin={0}
                aria-valuemax={100}
                className="h-2 w-24 sm:w-32 bg-muted rounded-full overflow-hidden shrink-0"
              >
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
            className="px-2 py-0.5 rounded-full text-xs font-medium bg-amber-500/10 text-amber-700 dark:text-amber-300 shrink-0"
          >
            {t("applications.aiEvaluation.staleBadge")}
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-end gap-1.5 ml-auto max-w-full">
        {!isCompact &&
          criteriaResults &&
          criteriaResults.length > 0 &&
          !isCardCollapsed && (
            <AppButton
              type="button"
              variant="ghost"
              size="sm"
              icon={ChevronsUpDown}
              onClick={onToggleExpandAll}
              className="text-muted-foreground hover:text-foreground"
            >
              {allExpanded
                ? t("applications.aiEvaluation.collapseAll")
                : t("applications.aiEvaluation.expandAll")}
            </AppButton>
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
              <AppButton
                href="/settings/integrations/ai"
                variant="outline"
                size="sm"
                icon={Settings}
                className="shrink-0"
              >
                {t("applications.aiEvaluation.configureAiLink")}
              </AppButton>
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
          <AppButton
            type="button"
            variant="ghost"
            size="icon-sm"
            icon={isCardCollapsed ? ChevronDown : ChevronUp}
            onClick={onToggleCardCollapse}
            aria-expanded={!isCardCollapsed}
            aria-label={
              isCardCollapsed ? t("common.expand") : t("common.collapse")
            }
            className="text-muted-foreground hover:text-foreground"
          />
        )}
      </div>
    </div>
  );
}
