"use client";

import { History, User } from "lucide-react";
import { type ScheduledInterviewInfo } from "@/lib/interviews";
import {
  InterviewDateTime,
  InterviewFormatBadge,
  InterviewRatingBadge,
  InterviewRecommendationBadge,
  InterviewRoundBadge,
} from "@/components/interviews/shared";
import { useI18n } from "@/i18n";

interface InterviewsTableSubrowProps {
  previousInterviews: ScheduledInterviewInfo[];
  visibleColumnCount: number;
}

export function InterviewsTableSubrow({
  previousInterviews,
  visibleColumnCount,
}: InterviewsTableSubrowProps) {
  const { t } = useI18n();

  return (
    <tr className="bg-muted/40 border-t border-border">
      <td colSpan={visibleColumnCount} className="px-6 py-3.5">
        <div className="space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-bold text-foreground">
            <History className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            <span>
              {t("interviews.previousRoundsCount", {
                count: previousInterviews.length,
              })}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {previousInterviews.map((prev, pIdx) => (
              <div
                key={prev.id || `${prev.scheduledAt}-${pIdx}`}
                className="p-3 rounded-xl bg-card text-card-foreground border border-border shadow-2xs space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <InterviewRoundBadge interview={prev} />
                  <InterviewFormatBadge interview={prev} />
                </div>

                <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                  <div className="flex items-center gap-1 min-w-0">
                    <User
                      className="h-3 w-3 text-muted-foreground shrink-0"
                      aria-hidden="true"
                    />
                    <span className="truncate">{prev.interviewer}</span>
                  </div>
                  <InterviewDateTime
                    scheduledAt={prev.scheduledAt}
                    showIcon={false}
                    className="text-[10px] font-normal text-muted-foreground shrink-0"
                  />
                </div>

                {prev.scorecard && (
                  <div className="pt-1.5 border-t border-border flex items-center justify-between gap-2">
                    <InterviewRatingBadge
                      rating={prev.scorecard.overallRating}
                    />
                    <InterviewRecommendationBadge
                      recommendation={prev.scorecard.recommendation}
                    />
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </td>
    </tr>
  );
}
