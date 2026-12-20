"use client";

import { AlertTriangle, Brain, Loader2 } from "lucide-react";
import { EmptySectionState } from "@/components/shared";
import {
  AI_CV_MAX_EXTRACTED_CHARS,
  formatNumberWithSeparators,
  type OrganizationLocalizationSettings,
} from "@haihire/shared";
import type { AiCriterionEvaluation, ApplicationAiEvaluation } from "@/types";
import { useI18n } from "@/i18n";
import { cn } from "@/lib/utils";
import {
  AiScoreCriteriaAccordion,
  AiScoreLegacyBreakdown,
  AiScoreLegacyStrengthsGaps,
  AiScoreQuestionsToggle,
} from "./ai-score-breakdown";
import { AiScoreTriggerButton } from "./ai-score-card-header";
import {
  formatScoredTimestamp,
  getScoreTextColorClass,
} from "./ai-score-helpers";

interface AiScoreCardBodyProps {
  isCompact: boolean;
  isCardCollapsed: boolean;
  isInFlight: boolean;
  isTakingLong: boolean;
  hasPollingTimedOut: boolean;
  isFailed: boolean;
  isUnscored: boolean;
  evaluation: ApplicationAiEvaluation | null;
  criteriaResults: AiCriterionEvaluation[] | null;
  expandedKeys: string[];
  onToggleCriterion: (key: string) => void;
  showQuestions: boolean;
  onToggleQuestions: () => void;
  aiStatusLoaded: boolean;
  isAiEnabled: boolean;
  canScore: boolean;
  isTriggerPending: boolean;
  onRunScore: () => void;
  localization: OrganizationLocalizationSettings;
  isLocalizationConfigured: boolean;
}

export function AiScoreCardBody({
  isCompact,
  isCardCollapsed,
  isInFlight,
  isTakingLong,
  hasPollingTimedOut,
  isFailed,
  isUnscored,
  evaluation,
  criteriaResults,
  expandedKeys,
  onToggleCriterion,
  showQuestions,
  onToggleQuestions,
  aiStatusLoaded,
  isAiEnabled,
  canScore,
  isTriggerPending,
  onRunScore,
  localization,
  isLocalizationConfigured,
}: AiScoreCardBodyProps) {
  const { t, locale } = useI18n();

  const warningText =
    evaluation?.warningCode === "NO_CV" ||
    evaluation?.warningCode === "CV_UNREADABLE_SCANNED" ||
    evaluation?.warningCode === "CV_TRUNCATED"
      ? t(
          `applications.aiEvaluation.warnings.${evaluation.warningCode}`,
          evaluation.warningCode === "CV_TRUNCATED"
            ? {
                max: formatNumberWithSeparators(AI_CV_MAX_EXTRACTED_CHARS, {
                  locale,
                }),
              }
            : undefined,
        )
      : null;

  const legacyBreakdownEntries =
    !criteriaResults && evaluation?.breakdown
      ? ([
          ["skills", evaluation.breakdown.skills],
          ["experience", evaluation.breakdown.experience],
          ["screening", evaluation.breakdown.screening],
          ["presentation", evaluation.breakdown.presentation],
        ] as const)
      : [];

  return (
    <>
      {isInFlight &&
        (isTakingLong || hasPollingTimedOut ? (
          <div className="flex items-center justify-between gap-2.5 rounded-lg border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              {hasPollingTimedOut ? (
                <AlertTriangle
                  className="h-3.5 w-3.5 shrink-0"
                  aria-hidden="true"
                />
              ) : (
                <Loader2
                  className="h-3.5 w-3.5 animate-spin shrink-0"
                  aria-hidden="true"
                />
              )}
              <span className="min-w-0 break-words">
                {hasPollingTimedOut
                  ? t("applications.aiEvaluation.scoringTimedOut")
                  : t("applications.aiEvaluation.scoringTakingLong")}
              </span>
            </div>
            <AiScoreTriggerButton
              label={t("applications.aiEvaluation.retryButton")}
              icon="rescore"
              responsiveIconOnly
              canScore={canScore}
              isAiEnabled={isAiEnabled}
              isPending={isTriggerPending}
              isInFlight={false}
              onRunScore={onRunScore}
            />
          </div>
        ) : (
          <div className="flex items-center gap-2 rounded-lg border border-primary/20 bg-primary/5 px-3 py-2.5 text-xs text-primary">
            <Loader2
              className="h-3.5 w-3.5 animate-spin shrink-0"
              aria-hidden="true"
            />
            <span>{t("applications.aiEvaluation.scoringInProgress")}</span>
          </div>
        ))}

      {isFailed && !isInFlight && (
        <div className="flex items-center justify-between gap-2.5 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive">
          <span className="min-w-0 flex-1 break-words">
            {evaluation?.errorMessage || t("errors.GENERIC_ERROR")}
          </span>
          <AiScoreTriggerButton
            label={t("applications.aiEvaluation.retryButton")}
            icon="rescore"
            responsiveIconOnly
            canScore={canScore}
            isAiEnabled={isAiEnabled}
            isPending={isTriggerPending}
            isInFlight={isInFlight}
            onRunScore={onRunScore}
          />
        </div>
      )}

      {isUnscored && !isCardCollapsed && (
        <EmptySectionState
          icon={Brain}
          title={
            aiStatusLoaded && !isAiEnabled
              ? t("applications.aiEvaluation.notConfiguredHint")
              : t("applications.aiEvaluation.unscoredHint")
          }
        />
      )}

      {!isCardCollapsed && (
        <>
          {evaluation?.isStale && !isInFlight && (
            <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
              <AlertTriangle
                className="h-3.5 w-3.5 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span>{t("applications.aiEvaluation.staleHint")}</span>
            </div>
          )}

          {warningText && (
            <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
              <AlertTriangle
                className="h-3.5 w-3.5 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span>{warningText}</span>
            </div>
          )}

          {isCompact && evaluation?.summary && (
            <p className="text-xs text-foreground/90 leading-relaxed break-words">
              {evaluation.summary}
            </p>
          )}

          {isCompact && criteriaResults && criteriaResults.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {criteriaResults.map((crit) => {
                const pct =
                  crit.maxScore > 0
                    ? Math.round((crit.score / crit.maxScore) * 100)
                    : 0;
                return (
                  <span
                    key={crit.key}
                    className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-2 py-1 text-xs"
                  >
                    <span className="truncate max-w-[140px] text-foreground">
                      {crit.title}
                    </span>
                    <span
                      className={cn(
                        "font-mono font-semibold tabular-nums",
                        getScoreTextColorClass(pct),
                      )}
                    >
                      {crit.score}/{crit.maxScore}
                    </span>
                  </span>
                );
              })}
            </div>
          )}

          {!isCompact && criteriaResults && criteriaResults.length > 0 && (
            <AiScoreCriteriaAccordion
              criteriaResults={criteriaResults}
              expandedKeys={expandedKeys}
              onToggleCriterion={onToggleCriterion}
            />
          )}

          {!isCompact && legacyBreakdownEntries.length > 0 && (
            <AiScoreLegacyBreakdown entries={legacyBreakdownEntries} />
          )}

          {!isCompact && evaluation?.summary && (
            <div className="rounded-lg border border-border bg-background/50 p-3 space-y-1">
              <div className="text-xs font-semibold text-muted-foreground">
                {t("applications.aiEvaluation.summaryLabel")}
              </div>
              <p className="text-xs text-foreground/90 leading-relaxed break-words">
                {evaluation.summary}
              </p>
            </div>
          )}

          {!isCompact &&
            !criteriaResults &&
            ((evaluation?.strengths?.length ?? 0) > 0 ||
              (evaluation?.gaps?.length ?? 0) > 0) && (
              <AiScoreLegacyStrengthsGaps evaluation={evaluation} />
            )}

          {!isCompact && (evaluation?.suggestedQuestions?.length ?? 0) > 0 && (
            <AiScoreQuestionsToggle
              questions={evaluation?.suggestedQuestions ?? []}
              showQuestions={showQuestions}
              onToggle={onToggleQuestions}
            />
          )}

          {evaluation?.modelId && (
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground pt-0.5 break-words">
              <span>
                {evaluation.provider
                  ? `${evaluation.provider.toLowerCase()} · ${evaluation.modelId}`
                  : t("applications.aiEvaluation.scoredWith", {
                      model: evaluation.modelId,
                    })}
              </span>
              {evaluation.scoredAt && (
                <span className="tabular-nums">
                  {formatScoredTimestamp(
                    evaluation.scoredAt,
                    isLocalizationConfigured ? localization : undefined,
                  )}
                </span>
              )}
            </div>
          )}
        </>
      )}
    </>
  );
}
