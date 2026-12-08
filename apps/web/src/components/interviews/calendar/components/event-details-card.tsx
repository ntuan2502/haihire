"use client";

import { Star } from "lucide-react";
import {
  InterviewDateTime,
  InterviewFormatBadge,
  InterviewLocationLine,
  InterviewRecommendationBadge,
  InterviewRoundBadge,
} from "@/components/interviews/shared";
import { useI18n } from "@/i18n";
import type { CalendarEventItem } from "../types";

export interface EventDetailsCardProps {
  event: CalendarEventItem;
}

export function EventDetailsCard({ event }: EventDetailsCardProps) {
  const { t } = useI18n();

  return (
    <>
      <div className="p-3.5 sm:p-4 rounded-xl bg-card text-card-foreground border border-border space-y-2.5 text-xs shadow-2xs">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-0.5 sm:gap-3">
          <span className="text-muted-foreground shrink-0">
            {t("interviews.role")}:
          </span>
          <span className="font-bold text-foreground min-w-0 sm:truncate sm:text-right break-words">
            {event.job?.title || t("interviews.defaultJob")}
          </span>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-0.5 sm:gap-3">
          <span className="text-muted-foreground shrink-0">
            {t("interviews.timeLabel")}:
          </span>
          <InterviewDateTime
            scheduledAt={event.interview.scheduledAt}
            showIcon={false}
            showRelativeBadge
            className="text-primary sm:justify-end"
          />
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 sm:gap-3">
          <span className="text-muted-foreground shrink-0">
            {t("interviews.roundType")}:
          </span>
          <div className="sm:flex sm:justify-end">
            <InterviewRoundBadge
              interview={event.interview}
              className="whitespace-normal break-words"
            />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-0.5 sm:gap-3">
          <span className="text-muted-foreground shrink-0">
            {t("interviews.tableHeaders.interviewer")}:
          </span>
          <span className="font-semibold text-foreground min-w-0 sm:truncate sm:text-right">
            {event.interview.interviewer}
          </span>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 sm:gap-3">
          <span className="text-muted-foreground shrink-0">
            {t("interviews.formatLabel")}:
          </span>
          <div className="sm:flex sm:justify-end">
            <InterviewFormatBadge interview={event.interview} size="sm" />
          </div>
        </div>

        <InterviewLocationLine
          interview={event.interview}
          className="pt-2 border-t border-border"
        />

        {event.interview.notes?.trim() && (
          <div className="pt-2 border-t border-border space-y-1">
            <span className="text-muted-foreground block">
              {t("interviews.notesAttached")}
            </span>
            <p className="font-medium text-foreground whitespace-pre-wrap break-words leading-relaxed">
              {event.interview.notes}
            </p>
          </div>
        )}
      </div>

      {/* Existing Scorecard Overview if present */}
      {event.interview.scorecard && (
        <div className="p-3.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/60 space-y-1 text-xs">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1">
              <Star
                className="h-3.5 w-3.5 fill-amber-500 text-amber-500"
                aria-hidden="true"
              />
              <span>
                {t("interviews.ratingResult", {
                  score: event.interview.scorecard.overallRating,
                })}
              </span>
            </span>
            <InterviewRecommendationBadge
              recommendation={event.interview.scorecard.recommendation}
            />
          </div>
          {event.interview.scorecard.feedback && (
            <p className="text-[11px] text-muted-foreground pt-1 line-clamp-2">
              &ldquo;{event.interview.scorecard.feedback}&rdquo;
            </p>
          )}
        </div>
      )}
    </>
  );
}
