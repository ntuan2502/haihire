"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp, History, Star } from "lucide-react";
import type { InterviewScorecardEditHistoryEntry } from "@haihire/shared";
import { InterviewRecommendationBadge } from "@/components/interviews/shared";
import { useLocalization } from "@/components/providers";
import { useI18n } from "@/i18n";
import { formatDate } from "@/lib/utils";

export interface ScorecardEditHistorySectionProps {
  history: InterviewScorecardEditHistoryEntry[];
}

export function ScorecardEditHistorySection({
  history,
}: ScorecardEditHistorySectionProps) {
  const { t } = useI18n();
  const { localization, isConfigured } = useLocalization();
  const locOverrides = isConfigured ? localization : undefined;
  const [isExpanded, setIsExpanded] = useState(false);

  if (history.length === 0) return null;

  const chronologicalDesc = history
    .map((entry, originalIdx) => ({ entry, originalIdx }))
    .reverse();

  return (
    <div className="rounded-xl border border-border bg-card overflow-hidden">
      <button
        type="button"
        aria-expanded={isExpanded}
        onClick={() => setIsExpanded((prev) => !prev)}
        className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-muted/40 transition-colors cursor-pointer"
      >
        <span className="inline-flex items-center gap-2 text-xs font-semibold text-foreground">
          <History
            className="h-4 w-4 text-muted-foreground"
            aria-hidden="true"
          />
          <span>
            {t("interviews.scorecardEditHistory", { count: history.length })}
          </span>
        </span>
        {isExpanded ? (
          <ChevronUp
            className="h-4 w-4 text-muted-foreground shrink-0"
            aria-hidden="true"
          />
        ) : (
          <ChevronDown
            className="h-4 w-4 text-muted-foreground shrink-0"
            aria-hidden="true"
          />
        )}
      </button>

      {isExpanded && (
        <div className="px-4 pb-4 pt-2 border-t border-border/70 space-y-3 bg-muted/20">
          {chronologicalDesc.map(({ entry, originalIdx }) => (
            <div
              key={`${entry.editedAt}-${originalIdx}`}
              className="rounded-lg border border-border bg-card p-3 space-y-2 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center rounded-full border border-border bg-muted/50 px-2 py-0.5 text-xs font-medium text-muted-foreground">
                    {originalIdx === 0
                      ? t("interviews.scorecardOriginalVersion")
                      : t("interviews.scorecardPreviousVersion", {
                          version: originalIdx + 1,
                        })}
                  </span>
                  {entry.editedByName && (
                    <span className="text-xs font-medium text-foreground">
                      {entry.editedByName}
                    </span>
                  )}
                </div>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {formatDate(entry.editedAt, "standard", locOverrides)}
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
                  <Star
                    className="h-3.5 w-3.5 fill-amber-400 text-amber-400"
                    aria-hidden="true"
                  />
                  <span>{entry.overallRating}/5</span>
                </span>
                <InterviewRecommendationBadge
                  recommendation={entry.recommendation}
                />
              </div>

              {(entry.technicalScore !== undefined ||
                entry.communicationScore !== undefined ||
                entry.cultureScore !== undefined ||
                entry.problemSolvingScore !== undefined) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-xs text-muted-foreground pt-1 border-t border-border/60">
                  {entry.technicalScore !== undefined && (
                    <div className="flex items-center justify-between gap-2">
                      <span>{t("interviews.technicalCriteria")}</span>
                      <span className="font-medium text-foreground tabular-nums">
                        {entry.technicalScore}/5
                      </span>
                    </div>
                  )}
                  {entry.communicationScore !== undefined && (
                    <div className="flex items-center justify-between gap-2">
                      <span>{t("interviews.communicationCriteria")}</span>
                      <span className="font-medium text-foreground tabular-nums">
                        {entry.communicationScore}/5
                      </span>
                    </div>
                  )}
                  {entry.cultureScore !== undefined && (
                    <div className="flex items-center justify-between gap-2">
                      <span>{t("interviews.cultureFitCriteria")}</span>
                      <span className="font-medium text-foreground tabular-nums">
                        {entry.cultureScore}/5
                      </span>
                    </div>
                  )}
                  {entry.problemSolvingScore !== undefined && (
                    <div className="flex items-center justify-between gap-2">
                      <span>{t("interviews.problemSolvingCriteria")}</span>
                      <span className="font-medium text-foreground tabular-nums">
                        {entry.problemSolvingScore}/5
                      </span>
                    </div>
                  )}
                </div>
              )}

              {entry.feedback && (
                <p className="text-xs text-foreground/90 leading-relaxed whitespace-pre-wrap break-words pt-1 border-t border-border/60">
                  {entry.feedback}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
