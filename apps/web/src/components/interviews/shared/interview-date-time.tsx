"use client";

import { useState } from "react";
import { Clock } from "lucide-react";
import { cn } from "cn";
import { useLocalization } from "@/components/providers";
import { useI18n } from "@/i18n";
import { formatDate, formatTime, resolveEffectiveTimezone } from "@/lib/utils";
import {
  getInterviewRelativeDay,
  type RelativeInterviewDay,
} from "@/lib/interviews";

export interface InterviewRelativeDayBadgeProps {
  relativeDay: RelativeInterviewDay;
  className?: string;
}

export function InterviewRelativeDayBadge({
  relativeDay,
  className,
}: InterviewRelativeDayBadgeProps) {
  const { t } = useI18n();
  if (!relativeDay) return null;

  if (relativeDay === "today") {
    return (
      <span
        className={cn(
          "px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300 border border-emerald-300/80 dark:border-emerald-800 whitespace-nowrap",
          className,
        )}
      >
        {t("dashboard.today")}
      </span>
    );
  }

  return (
    <span
      className={cn(
        "px-1.5 py-0.5 rounded text-[10px] font-semibold bg-primary/10 text-primary border border-primary/20 whitespace-nowrap",
        className,
      )}
    >
      {t("dashboard.tomorrow")}
    </span>
  );
}

export interface InterviewDateTimeProps {
  scheduledAt: string;
  showIcon?: boolean;
  showRelativeBadge?: boolean;
  className?: string;
}

export function InterviewDateTime({
  scheduledAt,
  showIcon = true,
  showRelativeBadge = false,
  className,
}: InterviewDateTimeProps) {
  const { localization, isConfigured } = useLocalization();
  const locOverrides = isConfigured ? localization : undefined;
  const effectiveTimezone = resolveEffectiveTimezone(
    localization.timezone,
    isConfigured,
  );
  const [nowMs] = useState(() => Date.now());

  if (!scheduledAt) return null;

  const formattedDate = formatDate(scheduledAt, "numeric", locOverrides);
  const formattedTime = formatTime(scheduledAt, locOverrides);
  const relativeDay = showRelativeBadge
    ? getInterviewRelativeDay(scheduledAt, effectiveTimezone, nowMs)
    : null;

  return (
    <span
      className={cn(
        "inline-flex flex-wrap items-center gap-1.5 font-bold text-foreground text-xs",
        className,
      )}
    >
      {showIcon && (
        <Clock
          className="h-3.5 w-3.5 text-primary shrink-0"
          aria-hidden="true"
        />
      )}
      <span className="tabular-nums whitespace-nowrap">
        {formattedDate} • {formattedTime}
      </span>
      {relativeDay && <InterviewRelativeDayBadge relativeDay={relativeDay} />}
    </span>
  );
}
