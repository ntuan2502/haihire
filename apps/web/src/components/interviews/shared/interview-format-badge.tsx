"use client";

import { ExternalLink, MapPin, Video } from "lucide-react";
import { cn } from "cn";
import { useI18n } from "@/i18n";
import {
  formatInterviewFormatLabel,
  getInterviewOnlineMeetingUrl,
} from "@/lib/interviews";

export interface InterviewFormatBadgeProps {
  interview: {
    format?: string | null;
    linkOrLocation?: string | null;
  };
  interactive?: boolean;
  size?: "xs" | "sm";
  className?: string;
}

export function InterviewFormatBadge({
  interview,
  interactive = true,
  size = "xs",
  className,
}: InterviewFormatBadgeProps) {
  const { t } = useI18n();
  const isOffice = interview.format === "OFFICE";
  const label = formatInterviewFormatLabel(interview.format, t);
  const onlineUrl = interactive
    ? getInterviewOnlineMeetingUrl(interview)
    : null;

  const sizeClass =
    size === "sm" ? "px-2 py-0.5 text-[11px]" : "px-1.5 py-0.5 text-[10px]";
  const iconClass = size === "sm" ? "h-3 w-3" : "h-2.5 w-2.5";

  if (isOffice) {
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1 rounded font-semibold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 border border-rose-200/70 dark:border-rose-800/60 whitespace-nowrap",
          sizeClass,
          className,
        )}
      >
        <MapPin className={iconClass} aria-hidden="true" />
        <span>{label}</span>
      </span>
    );
  }

  if (onlineUrl) {
    return (
      <a
        href={onlineUrl}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(e) => e.stopPropagation()}
        title={t("interviews.joinOnlineMeeting")}
        className={cn(
          "inline-flex items-center gap-1 rounded font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200/70 dark:border-emerald-800/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 hover:underline transition-colors whitespace-nowrap",
          sizeClass,
          className,
        )}
      >
        <Video className={iconClass} aria-hidden="true" />
        <span>{label}</span>
        <ExternalLink className={iconClass} aria-hidden="true" />
      </a>
    );
  }

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200/70 dark:border-emerald-800/60 whitespace-nowrap",
        sizeClass,
        className,
      )}
    >
      <Video className={iconClass} aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
