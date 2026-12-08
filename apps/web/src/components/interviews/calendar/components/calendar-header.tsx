import { useMemo } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { AppButton, CustomSelect } from "@/components/shared";
import { useI18n } from "@/i18n";
import type { CalendarViewMode } from "../types";

export interface CalendarHeaderProps {
  calendarMode: CalendarViewMode;
  setCalendarMode: (mode: CalendarViewMode) => void;
  currentYear: number;
  currentMonth: number;
  onSelectMonthYear: (year: number, monthIndex: number) => void;
  monthTitle: string;
  weekTitle: string;
  handlePrevMonth: () => void;
  handleNextMonth: () => void;
  handleToday: () => void;
}

export function CalendarHeader({
  calendarMode,
  setCalendarMode,
  currentYear,
  currentMonth,
  onSelectMonthYear,
  monthTitle,
  weekTitle,
  handlePrevMonth,
  handleNextMonth,
  handleToday,
}: CalendarHeaderProps) {
  const { t, locale } = useI18n();

  const monthOptions = useMemo(() => {
    const formatter = new Intl.DateTimeFormat(
      locale === "vi" ? "vi-VN" : "en-US",
      { month: "long", timeZone: "UTC" },
    );
    return Array.from({ length: 12 }, (_, idx) => {
      const raw = formatter.format(new Date(Date.UTC(2026, idx, 15)));
      const label = raw.charAt(0).toUpperCase() + raw.slice(1);
      return { value: String(idx), label };
    });
  }, [locale]);

  const yearOptions = useMemo(() => {
    const startYear = currentYear - 3;
    return Array.from({ length: 7 }, (_, i) => {
      const y = startYear + i;
      return { value: String(y), label: String(y) };
    });
  }, [currentYear]);

  return (
    <div className="flex flex-wrap lg:flex-nowrap items-center justify-between gap-2.5 sm:gap-3 p-3 sm:p-4 rounded-xl bg-card text-card-foreground border border-border shadow-2xs">
      {/* Date Nav Arrows + Today */}
      <div className="order-1 flex items-center gap-2 shrink-0">
        <div className="flex items-center gap-1">
          <AppButton
            type="button"
            variant="outline"
            size="icon-sm"
            icon={ChevronLeft}
            onClick={handlePrevMonth}
            className="h-9 w-9 sm:h-8 sm:w-8 text-muted-foreground hover:text-accent-foreground"
            aria-label={t("interviews.prevPeriod")}
            title={t("interviews.prevPeriod")}
          />
          <AppButton
            type="button"
            variant="outline"
            size="icon-sm"
            icon={ChevronRight}
            onClick={handleNextMonth}
            className="h-9 w-9 sm:h-8 sm:w-8 text-muted-foreground hover:text-accent-foreground"
            aria-label={t("interviews.nextPeriod")}
            title={t("interviews.nextPeriod")}
          />
        </div>

        <AppButton
          type="button"
          size="sm"
          variant="outline"
          onClick={handleToday}
          className="font-bold h-9 sm:h-8"
        >
          {t("interviews.today")}
        </AppButton>
      </div>

      {/* Period Heading (hidden visually on mobile Month mode to avoid repeating selects below) */}
      <h2
        className={
          calendarMode === "month"
            ? "sr-only lg:not-sr-only lg:order-2 text-base lg:text-lg font-semibold text-foreground whitespace-nowrap"
            : "order-3 w-full lg:order-2 lg:w-auto text-sm sm:text-lg font-semibold text-foreground"
        }
      >
        {calendarMode === "month" ? monthTitle : weekTitle}
      </h2>

      {/* Month/Year Selectors (Month mode) */}
      {calendarMode === "month" && (
        <div className="order-3 w-full lg:w-auto lg:ml-auto flex items-center gap-1.5 min-w-0">
          <CustomSelect
            size="sm"
            aria-label={t("interviews.selectMonth")}
            value={String(currentMonth)}
            onChange={(val) =>
              onSelectMonthYear(currentYear, Number.parseInt(val, 10))
            }
            options={monthOptions}
            className="flex-1 min-w-0 lg:flex-initial lg:w-32"
            triggerClassName="text-xs font-semibold h-9 sm:h-8"
          />
          <CustomSelect
            size="sm"
            aria-label={t("interviews.selectYear")}
            value={String(currentYear)}
            onChange={(val) =>
              onSelectMonthYear(Number.parseInt(val, 10), currentMonth)
            }
            options={yearOptions}
            className="w-24 lg:w-22 shrink-0"
            triggerClassName="text-xs font-semibold h-9 sm:h-8 tabular-nums"
          />
        </div>
      )}

      {/* View Mode Switcher */}
      <div
        className={`order-2 lg:order-4 flex items-center p-1 rounded-lg bg-muted border border-border shrink-0 ${
          calendarMode === "week" ? "lg:ml-auto" : ""
        }`}
      >
        <button
          type="button"
          onClick={() => setCalendarMode("month")}
          className={`px-3 py-1 rounded-md text-xs font-bold transition-colors cursor-pointer ${
            calendarMode === "month"
              ? "bg-card text-primary shadow-2xs"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          {t("interviews.month")}
        </button>
        <button
          type="button"
          onClick={() => setCalendarMode("week")}
          className={`px-3 py-1 rounded-md text-xs font-bold transition-colors cursor-pointer ${
            calendarMode === "week"
              ? "bg-card text-primary shadow-2xs"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          {t("interviews.week")}
        </button>
      </div>
    </div>
  );
}
