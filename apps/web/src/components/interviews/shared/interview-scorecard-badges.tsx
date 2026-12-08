"use client";

import { Star } from "lucide-react";
import { cn } from "cn";
import { useI18n } from "@/i18n";
import {
  getRecommendationLabel,
  getRecommendationTone,
  type RecommendationTone,
} from "@/lib/interviews";

const RECOMMENDATION_TONE_CLASSES: Record<RecommendationTone, string> = {
  positive:
    "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800",
  neutral:
    "bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800",
  negative:
    "bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800",
};

export interface InterviewRatingBadgeProps {
  rating: number;
  suffix?: string;
  onClick?: () => void;
  title?: string;
  ariaLabel?: string;
  className?: string;
}

export function InterviewRatingBadge({
  rating,
  suffix,
  onClick,
  title,
  ariaLabel,
  className,
}: InterviewRatingBadgeProps) {
  const classes = cn(
    "inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 text-[10px] font-bold border border-amber-200/80 dark:border-amber-800/80 whitespace-nowrap shadow-2xs",
    onClick &&
      "hover:bg-amber-100 dark:hover:bg-amber-900/50 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
    className,
  );

  const content = (
    <>
      <Star
        className="h-3 w-3 fill-amber-400 text-amber-400 shrink-0"
        aria-hidden="true"
      />
      <span className="tabular-nums">
        {suffix ? `${rating} • ${suffix}` : rating}
      </span>
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onClick();
        }}
        title={title}
        aria-label={ariaLabel}
        className={classes}
      >
        {content}
      </button>
    );
  }

  return <span className={classes}>{content}</span>;
}

export interface InterviewRecommendationBadgeProps {
  recommendation?: string | null;
  className?: string;
}

export function InterviewRecommendationBadge({
  recommendation,
  className,
}: InterviewRecommendationBadgeProps) {
  const { t } = useI18n();
  if (!recommendation) return null;

  const tone = getRecommendationTone(recommendation);
  const label = getRecommendationLabel(recommendation, t);

  return (
    <span
      className={cn(
        "inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold border whitespace-nowrap",
        RECOMMENDATION_TONE_CLASSES[tone],
        className,
      )}
    >
      {label}
    </span>
  );
}

export interface InterviewRateButtonProps {
  onClick: () => void;
  ariaLabel?: string;
  className?: string;
}

/**
 * Shared light/dark-mode call-to-action pill for submitting an interview scorecard.
 */
export function InterviewRateButton({
  onClick,
  ariaLabel,
  className,
}: InterviewRateButtonProps) {
  const { t } = useI18n();

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      aria-label={ariaLabel}
      className={cn(
        "inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-bold border cursor-pointer transition-colors shrink-0 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        "text-amber-700 bg-amber-50/80 hover:bg-amber-100/70 border-amber-200/70 dark:text-amber-400 dark:bg-amber-950/40 dark:hover:bg-amber-950/60 dark:border-amber-900/60",
        className,
      )}
    >
      <Star
        className="h-2.5 w-2.5 text-amber-500 shrink-0"
        aria-hidden="true"
      />
      <span>{t("interviews.rateNow")}</span>
    </button>
  );
}
