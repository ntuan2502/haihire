import { useLocalization } from "@/components/providers";
import { useI18n } from "@/i18n";
import {
  formatInterviewFormatLabel,
  formatInterviewRoundLabel,
} from "@/lib/interviews";
import { formatTime, getCandidateDisplayName } from "@/lib/utils";
import type { CalendarEventItem } from "../types";

export interface CalendarEventChipProps {
  event: CalendarEventItem;
  onClick: () => void;
}

export function CalendarEventChip({ event, onClick }: CalendarEventChipProps) {
  const { t } = useI18n();
  const { localization, isConfigured } = useLocalization();
  const locOverrides = isConfigured ? localization : undefined;

  const candidateName = getCandidateDisplayName(
    event.application,
    locOverrides,
  );
  const hasScorecard = Boolean(event.interview.scorecard);
  const timeStr = formatTime(event.interview.scheduledAt, locOverrides);
  const roundLabel = formatInterviewRoundLabel(event.interview, t);
  const formatLabel = formatInterviewFormatLabel(event.interview.format, t);
  const tooltipText = [
    `${timeStr} ${candidateName}`,
    roundLabel,
    formatLabel,
    event.job?.title,
  ]
    .filter(Boolean)
    .join(" • ");

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={t("interviews.interviewEventAria", {
        candidate: candidateName,
        time: timeStr,
      })}
      className={`w-full text-left h-5 sm:h-[22px] px-1.5 rounded flex items-center gap-1.5 text-[11px] leading-none cursor-pointer transition-colors hover:brightness-95 active:scale-[0.99] border-l-2 select-none truncate focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
        hasScorecard
          ? "bg-emerald-50 dark:bg-emerald-950/50 border-emerald-500 text-emerald-950 dark:text-emerald-200"
          : "bg-primary/10 border-primary text-foreground"
      }`}
      title={tooltipText}
    >
      <span className="font-bold shrink-0 text-[10px] opacity-75 font-mono">
        {timeStr}
      </span>
      <span className="font-semibold truncate">{candidateName}</span>
    </button>
  );
}
