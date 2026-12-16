"use client";

import { useMemo } from "react";
import { extractDateTimeInTimezone } from "@haihire/shared";
import { CalendarPlus, Clock, User } from "lucide-react";
import { AppButton, DetailModal } from "@/components/shared";
import {
  InterviewFormatBadge,
  InterviewLocationLine,
  InterviewRateButton,
  InterviewRatingBadge,
  InterviewRoundBadge,
} from "@/components/interviews/shared";
import { useAuth } from "@/context/auth-context";
import { useHasPermission } from "@/hooks/use-has-permission";
import {
  canEditInterviewScorecard,
  type ScheduledInterviewInfo,
} from "@/lib/interviews";
import { useLocalization } from "@/components/providers";
import {
  cn,
  formatDate,
  formatTime,
  getCandidateDisplayName,
  resolveEffectiveTimezone,
} from "@/lib/utils";
import { useI18n } from "@/i18n";
import type { Application } from "@/types";
import type { CalendarEventItem, DayDetailsInfo } from "../types";

export interface DayDetailsModalProps {
  isOpen: boolean;
  openDayDetails: DayDetailsInfo | null;
  events: CalendarEventItem[];
  onClose: () => void;
  onSelectEvent: (event: CalendarEventItem) => void;
  onScheduleDate: (dateStr: string) => void;
  onOpenScorecard?: (
    app: Application,
    interview: ScheduledInterviewInfo,
  ) => void;
  canEdit?: boolean;
}

export function DayDetailsModal({
  isOpen,
  openDayDetails,
  events,
  onClose,
  onSelectEvent,
  onScheduleDate,
  onOpenScorecard,
  canEdit = true,
}: DayDetailsModalProps) {
  const { t, locale } = useI18n();
  const { user } = useAuth();
  const canSubmitScorecard = useHasPermission("interview:scorecard_submit");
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
          <span className="text-xs font-semibold px-1.5 py-0.5 rounded-full bg-secondary text-secondary-foreground">
            {events.length}
          </span>
        ) : undefined
      }
      headerActions={
        canEdit && openDayDetails && openDayDetails.dateStr >= todayYmd ? (
          <AppButton
            type="button"
            variant="default"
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
          onClick={onClose}
          className="w-full sm:w-auto"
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
            const isMine = Boolean(
              user?.id &&
              evt.interview.interviewerId &&
              evt.interview.interviewerId === user.id,
            );
            const canRate =
              !hasScorecard &&
              Boolean(onOpenScorecard) &&
              canEditInterviewScorecard({
                userId: user?.id,
                interviewerId: evt.interview.interviewerId,
                hasSubmitPermission: canSubmitScorecard,
                applicationStage: evt.application.stage,
              });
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
                className="w-full text-left p-3 sm:p-4 rounded-xl border border-border bg-card text-card-foreground hover:bg-muted/40 hover:border-primary/50 transition-colors space-y-2 shadow-2xs"
              >
                {/* Row 1: Candidate & Job on left, Round label on right */}
                <button
                  type="button"
                  onClick={handleOpenDetail}
                  aria-label={t("interviews.interviewEventAria", {
                    candidate: candidateName,
                    time: formattedTime,
                  })}
                  className="w-full flex items-start justify-between gap-2 text-left cursor-pointer rounded-md group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <span className="text-xs sm:text-sm font-bold text-foreground group-hover:text-primary transition-colors truncate block">
                      {candidateName}
                    </span>
                    <p className="text-xs text-muted-foreground truncate">
                      {evt.job?.title || t("interviews.defaultJob")}
                    </p>
                  </div>
                  <InterviewRoundBadge
                    interview={evt.interview}
                    className="shrink-0"
                  />
                </button>

                {/* Row 2: Time on left, Format badge on right */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-foreground tabular-nums">
                    <Clock
                      className="h-3.5 w-3.5 text-primary shrink-0"
                      aria-hidden="true"
                    />
                    <span>{formattedTime}</span>
                  </span>
                  <InterviewFormatBadge interview={evt.interview} />
                </div>

                {/* Row 3: Interviewer on left, Rating badge or Rate button on right */}
                {(evt.interview.interviewer || hasScorecard || canRate) && (
                  <div className="flex items-center justify-between gap-2 min-w-0">
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground min-w-0">
                      {evt.interview.interviewer && (
                        <>
                          <User
                            className="h-3 w-3 shrink-0"
                            aria-hidden="true"
                          />
                          <span
                            className={cn(
                              "truncate",
                              isMine && "font-medium text-foreground",
                            )}
                          >
                            {evt.interview.interviewer}
                          </span>
                        </>
                      )}
                      {isMine && (
                        <span className="text-muted-foreground font-normal shrink-0">
                          {t("dashboard.assignedToYou")}
                        </span>
                      )}
                    </div>
                    {evt.interview.scorecard ? (
                      <InterviewRatingBadge
                        rating={evt.interview.scorecard.overallRating}
                        onClick={
                          onOpenScorecard
                            ? () => {
                                onClose();
                                onOpenScorecard(evt.application, evt.interview);
                              }
                            : undefined
                        }
                        title={t("interviews.scorecardTooltip")}
                        ariaLabel={`${t("interviews.scorecardTooltip")} - ${candidateName}`}
                      />
                    ) : canRate ? (
                      <InterviewRateButton
                        onClick={() => {
                          onClose();
                          onOpenScorecard?.(evt.application, evt.interview);
                        }}
                        ariaLabel={`${t("interviews.rateNow")} - ${candidateName}`}
                      />
                    ) : null}
                  </div>
                )}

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
