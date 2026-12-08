import { Plus } from "lucide-react";
import { extractDateTimeInTimezone } from "@haihire/shared";
import { useLocalization } from "@/components/providers";
import { useIsMobile } from "@/hooks/use-mobile";
import { formatDate, resolveEffectiveTimezone } from "@/lib/utils";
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

  if (isMobile) {
    return (
      <div className="rounded-xl border border-border bg-card text-card-foreground shadow-xs overflow-hidden">
        <div className="grid grid-cols-7 border-b border-border bg-muted/50 text-center py-2 text-[11px] font-bold text-muted-foreground">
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
            const visibleDots = Math.min(events.length, 3);

            return (
              <button
                key={`${day.dateStr}-${idx}`}
                type="button"
                onClick={() =>
                  onOpenDayDetails({
                    dateStr: day.dateStr,
                    dayNumber: day.dayNumber,
                  })
                }
                aria-label={`${formatDate(day.dateStr, "numeric", locOverrides)}${
                  events.length > 0 ? ` (${events.length})` : ""
                }`}
                className={`min-h-[58px] p-1.5 flex flex-col items-center justify-between transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring ${
                  day.isCurrentMonth
                    ? isWeekend
                      ? "bg-muted/20 hover:bg-muted/40"
                      : "bg-card hover:bg-muted/30"
                    : "bg-muted/40 text-muted-foreground"
                } ${day.isToday ? "ring-2 ring-inset ring-primary/40 bg-primary/5" : ""}`}
              >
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

                {events.length > 0 ? (
                  <div className="flex flex-col items-center gap-0.5 mt-1">
                    <span className="px-1.5 py-0.5 rounded-full bg-primary/15 text-primary text-[10px] font-bold leading-none tabular-nums">
                      {events.length}
                    </span>
                    <span
                      className="flex items-center gap-0.5"
                      aria-hidden="true"
                    >
                      {Array.from({ length: visibleDots }).map((_, dotIdx) => (
                        <span
                          key={dotIdx}
                          className="h-1 w-1 rounded-full bg-primary"
                        />
                      ))}
                    </span>
                  </div>
                ) : (
                  <span className="h-4" aria-hidden="true" />
                )}
              </button>
            );
          })}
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
                      className="mt-1 text-center text-[11px] font-bold text-primary hover:bg-primary/10 py-0.5 rounded transition-colors cursor-pointer w-full"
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
