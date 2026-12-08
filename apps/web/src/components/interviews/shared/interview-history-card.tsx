"use client";

import { User } from "lucide-react";
import { cn } from "cn";
import type { ScheduledInterviewInfo } from "@/lib/interviews";
import { InterviewDateTime } from "./interview-date-time";
import { InterviewFormatBadge } from "./interview-format-badge";
import { InterviewRoundBadge } from "./interview-round-badge";
import {
  InterviewRatingBadge,
  InterviewRecommendationBadge,
} from "./interview-scorecard-badges";

export interface InterviewHistoryCardProps {
  interview: ScheduledInterviewInfo;
  variant?: "card" | "subtle";
  className?: string;
}

/**
 * Compact card summarizing a previous interview round (shared across desktop subrows and mobile cards).
 */
export function InterviewHistoryCard({
  interview,
  variant = "card",
  className,
}: InterviewHistoryCardProps) {
  return (
    <div
      className={cn(
        "border border-border space-y-2",
        variant === "card"
          ? "p-3 rounded-xl bg-card text-card-foreground shadow-2xs"
          : "p-2.5 rounded-lg bg-muted/40 text-card-foreground",
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <InterviewRoundBadge interview={interview} />
        <InterviewFormatBadge interview={interview} />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
        {interview.interviewer ? (
          <div className="flex items-center gap-1 min-w-0">
            <User
              className="h-3 w-3 text-muted-foreground shrink-0"
              aria-hidden="true"
            />
            <span className="truncate">{interview.interviewer}</span>
          </div>
        ) : (
          <span />
        )}
        <InterviewDateTime
          scheduledAt={interview.scheduledAt}
          showIcon={false}
          className="text-[11px] font-normal text-muted-foreground shrink-0"
        />
      </div>

      {interview.scorecard && (
        <div className="pt-1.5 border-t border-border/80 flex flex-wrap items-center justify-between gap-2">
          <InterviewRatingBadge rating={interview.scorecard.overallRating} />
          <InterviewRecommendationBadge
            recommendation={interview.scorecard.recommendation}
          />
        </div>
      )}
    </div>
  );
}
