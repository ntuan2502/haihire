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
import {
  AppButton,
  type AppButtonSize,
  type AppButtonVariant,
} from "@/components/shared";
import { useI18n } from "@/i18n";
import { getScoreTextColorClass } from "./ai-score-helpers";

interface AiScoreTriggerButtonProps {
  label: string;
  icon: "run" | "rescore";
  variant?: AppButtonVariant;
  size?: AppButtonSize;
  canScore: boolean;
  isAiEnabled: boolean;
  isPending: boolean;
  isInFlight: boolean;
  responsiveIconOnly?: boolean;
  onRunScore: () => void;
}

export function AiScoreTriggerButton({
  label,
  icon,
  variant = "outline",
  size = "default",
  canScore,
  isAiEnabled,
  isPending,
  isInFlight,
  responsiveIconOnly = false,
  onRunScore,
}: AiScoreTriggerButtonProps) {
  const { t } = useI18n();
  if (!canScore || !isAiEnabled) return null;

  return (
    <AppButton
      type="button"
      variant={variant}
      size={size}
      icon={icon === "rescore" ? RefreshCw : Sparkles}
      responsiveIconOnly={responsiveIconOnly}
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
  collapsible?: boolean;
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
  collapsible = true,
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
    <div className="flex flex-wrap items-center justify-between gap-2.5 min-h-8">
      <div className="flex flex-wrap items-center gap-2.5 min-w-0">
        <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10 text-primary shrink-0">
          <Brain className="h-4 w-4" aria-hidden="true" />
        </div>
        <h3 className="text-sm font-semibold text-foreground">
          {t("applications.aiEvaluation.title")}
        </h3>

        {hasScore && typeof effectiveScore === "number" && (
          <span className="font-mono tabular-nums text-sm font-bold">
            <span className={getScoreTextColorClass(effectiveScore)}>
              {effectiveScore}
            </span>
            <span className="text-muted-foreground font-normal text-xs">
              /100
            </span>
          </span>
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
        {hasScore && !isInFlight && (
          <AiScoreTriggerButton
            label={t("applications.aiEvaluation.rescoreButton")}
            icon="rescore"
            responsiveIconOnly
            canScore={canScore}
            isAiEnabled={isAiEnabled}
            isPending={isTriggerPending}
            isInFlight={isInFlight}
            onRunScore={onRunScore}
          />
        )}

        {!isCompact &&
          criteriaResults &&
          criteriaResults.length > 0 &&
          !isCardCollapsed && (
            <AppButton
              type="button"
              variant="ghost"
              icon={ChevronsUpDown}
              responsiveIconOnly
              onClick={onToggleExpandAll}
              className="text-muted-foreground hover:text-foreground"
            >
              {allExpanded
                ? t("applications.aiEvaluation.collapseAll")
                : t("applications.aiEvaluation.expandAll")}
            </AppButton>
          )}

        {isUnscored &&
          (aiStatusLoaded && !isAiEnabled ? (
            canManageIntegrations && (
              <AppButton
                href="/settings/integrations/ai"
                variant="outline"
                icon={Settings}
                responsiveIconOnly
                className="shrink-0"
              >
                {t("applications.aiEvaluation.configureAiLink")}
              </AppButton>
            )
          ) : (
            <AiScoreTriggerButton
              label={t("applications.aiEvaluation.scoreButton")}
              icon="run"
              responsiveIconOnly
              canScore={canScore}
              isAiEnabled={isAiEnabled}
              isPending={isTriggerPending}
              isInFlight={isInFlight}
              onRunScore={onRunScore}
            />
          ))}

        {!isCompact && collapsible && (hasScore || isUnscored) && (
          <AppButton
            type="button"
            variant="ghost"
            size="icon"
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
