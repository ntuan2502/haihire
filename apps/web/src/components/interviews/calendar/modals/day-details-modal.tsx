"use client";

import { useMemo } from "react";
import { extractDateTimeInTimezone } from "@haihire/shared";
import { Briefcase, CalendarPlus, Clock, User } from "lucide-react";
import { AppButton, DetailModal } from "@/components/shared";
import {
  InterviewFormatBadge,
  InterviewLocationLine,
  InterviewRatingBadge,
  InterviewRoundBadge,
} from "@/components/interviews/shared";
import { useLocalization } from "@/components/providers";
import {
  formatDate,
  formatTime,
  getCandidateDisplayName,
  resolveEffectiveTimezone,
} from "@/lib/utils";
import { useI18n } from "@/i18n";
import type { CalendarEventItem, DayDetailsInfo } from "../types";

export interface DayDetailsModalProps {
  isOpen: boolean;
  openDayDetails: DayDetailsInfo | null;
  events: CalendarEventItem[];
  onClose: () => void;
  onSelectEvent: (event: CalendarEventItem) => void;
  onScheduleDate: (dateStr: string) => void;
  canEdit?: boolean;
}

export function DayDetailsModal({
  isOpen,
  openDayDetails,
  events,
  onClose,
  onSelectEvent,
  onScheduleDate,
  canEdit = true,
}: DayDetailsModalProps) {
  const { t, locale } = useI18n();
  const { localization, isConfigured } = useLocalization();
  const locOverrides = isConfigured ? localization : undefined;
  const effectiveTimezone = resolveEffectiveTimezone(
    localization.timezone,
    isConfigured,
  );
  const todayYmd = extractDateTimeInTimezone(
    new Date().toISOString(),
    effectiveTimezone,
  ).date;

  const formattedDate = useMemo(() => {
    if (!openDayDetails) return "";
    return formatDate(openDayDetails.dateStr, "numeric", locOverrides);
  }, [openDayDetails, locOverrides]);

  const dayDetailsTitle = useMemo(() => {
    if (!openDayDetails) return "";
    const [y, m, d] = openDayDetails.dateStr.split("-").map(Number);
    const dateObj = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
    const weekday = dateObj.toLocaleDateString(
      locale === "vi" ? "vi-VN" : "en-US",
      {
        weekday: "long",
        timeZone: effectiveTimezone,
      },
    );
    return weekday ? `${weekday}, ${formattedDate}` : formattedDate;
  }, [openDayDetails, locale, effectiveTimezone, formattedDate]);

  return (
    <DetailModal
      isOpen={isOpen}
      onClose={onClose}
      title={dayDetailsTitle || t("common.details")}
      badge={
        events.length > 0 ? (
          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-secondary text-secondary-foreground">
            {events.length}
          </span>
        ) : undefined
      }
      headerActions={
        canEdit && openDayDetails && openDayDetails.dateStr >= todayYmd ? (
          <AppButton
            type="button"
            variant="default"
            size="sm"
            icon={CalendarPlus}
            responsiveIconOnly
            onClick={() => {
              const d = openDayDetails.dateStr;
              onClose();
              onScheduleDate(d);
            }}
            className="justify-center whitespace-nowrap"
          >
            {t("interviews.scheduleNew")}
          </AppButton>
        ) : undefined
      }
      footer={
        <AppButton
          type="button"
          variant="outline"
          size="sm"
          onClick={onClose}
          className="w-full sm:w-auto px-4"
        >
          {t("common.close")}
        </AppButton>
      }
      size="lg"
      bodyClassName="p-3 sm:p-5 bg-background space-y-2.5 sm:space-y-3"
    >
      {/* Detailed Event list */}
      <div className="space-y-3">
        {events.length === 0 ? (
          <div className="py-12 text-center flex flex-col items-center justify-center space-y-2">
            <Clock
              className="h-8 w-8 text-muted-foreground/50"
              aria-hidden="true"
            />
            <p className="text-xs text-muted-foreground">
              {t("interviews.noScheduleForDay")}
            </p>
          </div>
        ) : (
          events.map((evt, idx) => {
            const candidateName = getCandidateDisplayName(
              evt.application,
              locOverrides,
            );
            const hasScorecard = Boolean(evt.interview.scorecard);
            const formattedTime = formatTime(
              evt.interview.scheduledAt,
              locOverrides,
            );

            const handleOpenDetail = () => {
              onClose();
              onSelectEvent(evt);
            };

            return (
              <div
                key={evt.interview.id || `${evt.application.id}-${idx}`}
                className={`w-full text-left p-3 sm:p-4 rounded-xl border transition-colors hover:border-primary/50 space-y-2.5 shadow-2xs ${
                  hasScorecard
                    ? "bg-emerald-50/70 hover:bg-emerald-100/70 dark:bg-emerald-950/30 dark:hover:bg-emerald-950/50 border-emerald-200/80 dark:border-emerald-800/60"
                    : "bg-card hover:bg-muted/40 border-border text-card-foreground"
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2.5">
                  {/* Clickable summary button kept separate from external links (valid interactive nesting) */}
                  <button
                    type="button"
                    onClick={handleOpenDetail}
                    aria-label={t("interviews.interviewEventAria", {
                      candidate: candidateName,
                      time: formattedTime,
                    })}
                    className="w-full sm:flex-1 min-w-0 text-left space-y-2 cursor-pointer rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <div className="flex items-start gap-2 min-w-0">
                      <span className="font-bold text-primary shrink-0 font-mono text-xs px-2 py-0.5 rounded-md bg-primary/10 border border-primary/20">
                        {formattedTime}
                      </span>
                      <span className="font-semibold text-sm text-foreground leading-5 break-words min-w-0">
                        {candidateName}
                      </span>
                    </div>

                    <div>
                      <InterviewRoundBadge
                        interview={evt.interview}
                        className="whitespace-normal break-words"
                      />
                    </div>

                    <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-y-1 sm:gap-x-4 text-xs text-muted-foreground">
                      <span className="inline-flex items-start gap-1.5 min-w-0">
                        <Briefcase
                          className="h-3.5 w-3.5 text-muted-foreground/80 shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                        <span className="font-medium text-foreground/90 break-words leading-snug">
                          {evt.job?.title || t("interviews.defaultJob")}
                        </span>
                      </span>

                      {evt.interview.interviewer && (
                        <span className="inline-flex items-start gap-1.5 min-w-0">
                          <User
                            className="h-3.5 w-3.5 text-muted-foreground/80 shrink-0 mt-0.5"
                            aria-hidden="true"
                          />
                          <span className="break-words leading-snug">
                            {t("interviews.tableHeaders.interviewer")}:{" "}
                            <strong className="font-semibold text-foreground">
                              {evt.interview.interviewer}
                            </strong>
                          </span>
                        </span>
                      )}
                    </div>
                  </button>

                  <div className="flex flex-wrap items-center justify-between sm:justify-end gap-1.5 shrink-0 pt-2 sm:pt-0 border-t border-border/60 sm:border-t-0">
                    <InterviewFormatBadge interview={evt.interview} size="sm" />
                    {evt.interview.scorecard && (
                      <InterviewRatingBadge
                        rating={evt.interview.scorecard.overallRating}
                      />
                    )}
                  </div>
                </div>

                <InterviewLocationLine
                  interview={evt.interview}
                  className="pt-2 border-t border-border/70"
                />
              </div>
            );
          })
        )}
      </div>
    </DetailModal>
  );
}
