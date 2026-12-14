"use client";

import { Star, User } from "lucide-react";
import {
  InterviewDateTime,
  InterviewFormatBadge,
  InterviewLocationLine,
  InterviewRecommendationBadge,
  InterviewRoundBadge,
} from "@/components/interviews/shared";
import { cn } from "@/lib/utils";
import { useI18n } from "@/i18n";
import type { CalendarEventItem } from "../types";

export interface EventDetailsCardProps {
  event: CalendarEventItem;
  currentUserId?: string | null;
}

export function EventDetailsCard({
  event,
  currentUserId,
}: EventDetailsCardProps) {
  const { t } = useI18n();
  const isMine = Boolean(
    currentUserId &&
    event.interview.interviewerId &&
    event.interview.interviewerId === currentUserId,
  );

  return (
    <>
      <div className="p-3.5 sm:p-4 rounded-xl bg-card text-card-foreground border border-border space-y-2.5 text-xs shadow-2xs">
        {/* Row 1: Job title on left, Round label on right */}
        <div className="flex flex-wrap items-start justify-between gap-2">
          <span className="text-xs sm:text-sm font-bold text-foreground min-w-0 break-words">
            {event.job?.title || t("interviews.defaultJob")}
          </span>
          <InterviewRoundBadge
            interview={event.interview}
            className="shrink-0"
          />
        </div>

        {/* Row 2: Time with clock icon + relative badge on left, Format badge on right */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <InterviewDateTime
            scheduledAt={event.interview.scheduledAt}
            showIcon
            showRelativeBadge
          />
          <InterviewFormatBadge interview={event.interview} size="sm" />
        </div>

        {/* Row 3: Interviewer */}
        {event.interview.interviewer && (
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground min-w-0">
            <User className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span
              className={cn(
                "truncate",
                isMine && "font-medium text-foreground",
              )}
            >
              {event.interview.interviewer}
            </span>
            {isMine && (
              <span className="text-muted-foreground font-normal shrink-0">
                {t("dashboard.assignedToYou")}
              </span>
            )}
          </div>
        )}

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
            <p className="text-xs text-muted-foreground pt-1 line-clamp-2">
              &ldquo;{event.interview.scorecard.feedback}&rdquo;
            </p>
          )}
        </div>
      )}
    </>
  );
}
