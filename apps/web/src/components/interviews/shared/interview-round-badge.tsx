"use client";

import { ChevronDown } from "lucide-react";
import { cn } from "cn";
import { useI18n } from "@/i18n";
import {
  formatInterviewRoundLabel,
  type InterviewRoundLabelInput,
} from "@/lib/interviews";

export interface InterviewRoundBadgeProps {
  interview: InterviewRoundLabelInput;
  compact?: boolean;
  expandable?: {
    count: number;
    isExpanded: boolean;
    onToggle: () => void;
  };
  className?: string;
}

export function InterviewRoundBadge({
  interview,
  compact = false,
  expandable,
  className,
}: InterviewRoundBadgeProps) {
  const { t } = useI18n();
  const label = formatInterviewRoundLabel(interview, t, { compact });

  if (!label) return null;

  const baseClassName = cn(
    "inline-flex items-center gap-1 rounded-md bg-primary/10 text-primary border border-primary/20 font-bold whitespace-nowrap",
    compact ? "px-1.5 py-0.5 text-[10px]" : "px-2 py-0.5 text-[10px]",
    className,
  );

  if (expandable && expandable.count > 1) {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          expandable.onToggle();
        }}
        title={t("interviews.candidateInterviewsMultiple", {
          count: expandable.count,
        })}
        className={cn(
          baseClassName,
          "hover:bg-primary/20 transition-colors cursor-pointer",
        )}
      >
        <span>{label}</span>
        <ChevronDown
          className={cn(
            "h-3 w-3 transition-transform duration-200",
            expandable.isExpanded && "rotate-180",
          )}
          aria-hidden="true"
        />
      </button>
    );
  }

  return <span className={baseClassName}>{label}</span>;
}
