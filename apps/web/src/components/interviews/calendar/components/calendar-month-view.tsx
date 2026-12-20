import { useMemo, useState } from "react";
import { Clock, Plus } from "lucide-react";
import { extractDateTimeInTimezone } from "@haihire/shared";
import { AppButton, CountBadge } from "@/components/shared";
import {
  InterviewFormatBadge,
  InterviewRoundBadge,
} from "@/components/interviews/shared";
import { useLocalization } from "@/components/providers";
import { useIsBelowLg } from "@/hooks/use-below-lg";
import { useIsMobile } from "@/hooks/use-mobile";
import {
  formatDate,
  formatTime,
  getCandidateDisplayName,
  resolveEffectiveTimezone,
} from "@/lib/utils";
import { useI18n } from "@/i18n";
import { CalendarEventChip } from "./calendar-event-chip";
import type {
  CalendarDateInfo,
  CalendarEventItem,
  DayDetailsInfo,
} from "../types";

export interface CalendarMonthViewProps {
  monthDays: CalendarDateInfo[];
  dayHeaders: string[];
  eventsByDate: Map<string, CalendarEventItem[]>;
  onSelectEvent: (event: CalendarEventItem) => void;
  onOpenDayDetails: (info: DayDetailsInfo) => void;
  onScheduleDate: (dateStr: string) => void;
  canEdit?: boolean;
}

export function CalendarMonthView({
  monthDays,
  dayHeaders,
  eventsByDate,
  onSelectEvent,
  onOpenDayDetails,
  onScheduleDate,
  canEdit = true,
}: CalendarMonthViewProps) {
  const { t } = useI18n();
  const isMobile = useIsMobile();
  const isBelowLg = useIsBelowLg();
  const useCompactLayout = isMobile || isBelowLg;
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

  const monthKey = monthDays[10]?.dateStr?.slice(0, 7) ?? todayYmd.slice(0, 7);
  const defaultMobileDate = useMemo(() => {
    const hasToday = monthDays.some((d) => d.dateStr === todayYmd);
    if (hasToday) return todayYmd;
    const firstWithEvents = monthDays.find(
      (d) => d.isCurrentMonth && (eventsByDate.get(d.dateStr)?.length ?? 0) > 0,
    );
    if (firstWithEvents) return firstWithEvents.dateStr;
    return (
      monthDays.find((d) => d.isCurrentMonth)?.dateStr ??
      monthDays[0]?.dateStr ??
      todayYmd
    );
  }, [monthDays, eventsByDate, todayYmd]);

  const [mobileSelection, setMobileSelection] = useState<{
    monthKey: string;
    dateStr: string;
  }>({ monthKey, dateStr: defaultMobileDate });

  const selectedMobileDate =
    mobileSelection.monthKey === monthKey
      ? mobileSelection.dateStr
      : defaultMobileDate;

  if (useCompactLayout) {
    const selectedDayEvents = eventsByDate.get(selectedMobileDate) || [];
    const selectedDayNumber = Number(selectedMobileDate.slice(-2)) || 1;
    const formattedSelectedDate = formatDate(
      selectedMobileDate,
      "numeric",
      locOverrides,
    );

    return (
      <div className="space-y-3">
        <div className="rounded-xl border border-border bg-card text-card-foreground shadow-xs overflow-hidden">
          <div className="grid grid-cols-7 border-b border-border bg-muted/50 text-center py-2 text-xs font-bold text-muted-foreground">
            {dayHeaders.map((day, idx) => (
              <div
                key={day}
                data-weekend={idx >= 5 ? "true" : undefined}
                className={
                  idx >= 5 ? "text-rose-500/80 dark:text-rose-400/80" : ""
                }
              >
                {day}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 divide-x divide-y divide-border">
            {monthDays.map((day, idx) => {
              const events = eventsByDate.get(day.dateStr) || [];
              const isWeekend = idx % 7 === 5 || idx % 7 === 6;
              const isSelected = selectedMobileDate === day.dateStr;
              const allScored =
                events.length > 0 &&
                events.every((evt) => Boolean(evt.interview.scorecard));

              return (
                <button
                  key={`${day.dateStr}-${idx}`}
                  type="button"
                  onClick={() => {
                    if (isSelected && events.length > 0) {
                      onOpenDayDetails({
                        dateStr: day.dateStr,
                        dayNumber: day.dayNumber,
                      });
                      return;
                    }
                    setMobileSelection({ monthKey, dateStr: day.dateStr });
                  }}
                  aria-pressed={isSelected}
                  aria-label={`${formatDate(day.dateStr, "numeric", locOverrides)}${
                    events.length > 0 ? ` (${events.length})` : ""
                  }`}
                  className={`min-h-[56px] p-1.5 flex flex-col items-center justify-between transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring ${
                    day.isCurrentMonth
                      ? isWeekend
                        ? "bg-muted/20 hover:bg-muted/40"
                        : "bg-card hover:bg-muted/30"
                      : "bg-muted/40 text-muted-foreground"
                  } ${
                    isSelected
                      ? "ring-2 ring-inset ring-primary bg-primary/10"
                      : day.isToday
                        ? "ring-2 ring-inset ring-primary/40 bg-primary/5"
                        : ""
                  }`}
                >
                  <span
                    className={`inline-flex items-center justify-center text-xs font-bold rounded-md ${
                      day.isToday
                        ? "h-6 w-6 bg-primary text-primary-foreground shadow-2xs"
                        : isSelected
                          ? "text-primary"
                          : day.isCurrentMonth
                            ? "text-foreground"
                            : "text-muted-foreground"
                    }`}
                  >
                    {day.dayNumber}
                  </span>

                  {events.length > 0 ? (
                    <CountBadge
                      count={events.length}
                      tone={allScored ? "muted" : "primary"}
                      className={
                        allScored
                          ? "mt-1 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-bold"
                          : "mt-1 bg-primary/15 font-bold"
                      }
                    />
                  ) : (
                    <span className="h-4" aria-hidden="true" />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Day Inline Agenda */}
        <div className="rounded-xl border border-border bg-card text-card-foreground shadow-xs overflow-hidden">
          <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-border bg-muted/30">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-xs font-semibold text-foreground tabular-nums truncate">
                {formattedSelectedDate}
              </span>
              {selectedDayEvents.length > 0 && (
                <CountBadge
                  count={selectedDayEvents.length}
                  size="sm"
                  className="border border-border"
                />
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {selectedDayEvents.length > 0 && (
                <AppButton
                  type="button"
                  variant="ghost"
                  onClick={() =>
                    onOpenDayDetails({
                      dateStr: selectedMobileDate,
                      dayNumber: selectedDayNumber,
                    })
                  }
                >
                  {t("common.details")}
                </AppButton>
              )}
              {canEdit && selectedMobileDate >= todayYmd && (
                <AppButton
                  type="button"
                  variant="outline"
                  size="icon"
                  icon={Plus}
                  onClick={() => onScheduleDate(selectedMobileDate)}
                  aria-label={`${t("interviews.scheduleNew")} ${formattedSelectedDate}`}
                  title={`${t("interviews.scheduleNew")} ${formattedSelectedDate}`}
                />
              )}
            </div>
          </div>

          {selectedDayEvents.length === 0 ? (
            <div className="px-4 py-6 text-center flex flex-col items-center justify-center gap-1.5">
              <Clock
                className="h-4 w-4 text-muted-foreground/60"
                aria-hidden="true"
              />
              <p className="text-xs text-muted-foreground">
                {t("interviews.noScheduleForDay")}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-border">
              {selectedDayEvents.map((evt, idx) => {
                const candidateName = getCandidateDisplayName(
                  evt.application,
                  locOverrides,
                );
                const formattedTime = formatTime(
                  evt.interview.scheduledAt,
                  locOverrides,
                );

                return (
                  <button
                    key={evt.interview.id || `${evt.application.id}-${idx}`}
                    type="button"
                    onClick={() => onSelectEvent(evt)}
                    aria-label={t("interviews.interviewEventAria", {
                      candidate: candidateName,
                      time: formattedTime,
                    })}
                    className="w-full text-left px-3.5 py-2.5 hover:bg-muted/40 transition-colors cursor-pointer space-y-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                  >
                    <div className="space-y-1">
                      <div className="min-w-0">
                        <span className="text-xs font-semibold text-foreground truncate block">
                          {candidateName}
                        </span>
                        <span className="text-xs text-muted-foreground truncate block">
                          {evt.job?.title || t("interviews.defaultJob")}
                        </span>
                      </div>
                      <InterviewRoundBadge
                        interview={evt.interview}
                        className="whitespace-normal break-words text-muted-foreground"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-foreground tabular-nums">
                        <Clock
                          className="h-3 w-3 text-muted-foreground shrink-0"
                          aria-hidden="true"
                        />
                        <span>{formattedTime}</span>
                      </span>
                      <InterviewFormatBadge interview={evt.interview} />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-border bg-card text-card-foreground shadow-xs overflow-hidden">
      <div className="overflow-x-auto">
        <div className="min-w-[680px]">
          {/* Day Names Row */}
          <div className="grid grid-cols-7 border-b border-border bg-muted/50 text-center py-2.5 text-xs font-bold text-muted-foreground">
            {dayHeaders.map((day, idx) => (
              <div
                key={day}
                data-weekend={idx >= 5 ? "true" : undefined}
                className={
                  idx >= 5 ? "text-rose-500/80 dark:text-rose-400/80" : ""
                }
              >
                {day}
              </div>
            ))}
          </div>

          {/* Days Grid */}
          <div className="grid grid-cols-7 divide-x divide-y divide-border">
            {monthDays.map((day, idx) => {
              const events = eventsByDate.get(day.dateStr) || [];
              const isWeekend = idx % 7 === 5 || idx % 7 === 6;
              const maxDisplay = 4;
              const visibleEvents = events.slice(0, maxDisplay);
              const remainingCount = events.length - maxDisplay;

              return (
                <div
                  key={`${day.dateStr}-${idx}`}
                  className={`min-h-[125px] sm:min-h-[145px] p-1.5 sm:p-2 flex flex-col justify-start transition-colors relative group ${
                    day.isCurrentMonth
                      ? isWeekend
                        ? "bg-muted/20"
                        : "bg-card"
                      : "bg-muted/40 text-muted-foreground"
                  } ${day.isToday ? "ring-2 ring-inset ring-primary/30 bg-primary/5" : ""}`}
                >
                  {/* Top Bar inside cell: Date number & Add Button */}
                  <div className="flex items-center justify-between mb-1.5">
                    <span
                      className={`inline-flex items-center justify-center text-xs font-bold rounded-md ${
                        day.isToday
                          ? "h-6 w-6 bg-primary text-primary-foreground shadow-2xs"
                          : day.isCurrentMonth
                            ? "text-foreground"
                            : "text-muted-foreground"
                      }`}
                    >
                      {day.dayNumber}
                    </span>

                    {canEdit && day.dateStr >= todayYmd && (
                      <button
                        type="button"
                        onClick={() => onScheduleDate(day.dateStr)}
                        className="opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring h-7 w-7 sm:h-6 sm:w-6 rounded-md hover:bg-primary/10 text-primary flex items-center justify-center transition-colors cursor-pointer"
                        aria-label={`${t("interviews.scheduleNew")} ${formatDate(day.dateStr, "numeric", locOverrides)}`}
                        title={`${t("interviews.scheduleNew")} ${formatDate(day.dateStr, "numeric", locOverrides)}`}
                      >
                        <Plus className="h-3 w-3" aria-hidden="true" />
                      </button>
                    )}
                  </div>

                  {/* 1-Line Event Strips (Outlook style, max 4) */}
                  <div className="space-y-1 w-full flex-1">
                    {visibleEvents.map((evt, eIdx) => (
                      <CalendarEventChip
                        key={`${evt.application.id}-${eIdx}`}
                        event={evt}
                        onClick={() => onSelectEvent(evt)}
                      />
                    ))}
                  </div>

                  {/* Outlook-style +N more indicator */}
                  {remainingCount > 0 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenDayDetails({
                          dateStr: day.dateStr,
                          dayNumber: day.dayNumber,
                        });
                      }}
                      className="mt-1 text-center text-xs font-bold text-primary hover:bg-primary/10 py-0.5 rounded transition-colors cursor-pointer w-full"
                    >
                      +{remainingCount}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
