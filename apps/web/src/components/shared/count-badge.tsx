import { cn } from "@/lib/utils";

export type CountBadgeTone =
  "secondary" | "primary" | "muted" | "danger" | "warning" | "inverted";

export type CountBadgeSize = "xs" | "sm";

const TONE_CLASSES: Record<CountBadgeTone, string> = {
  secondary: "bg-secondary text-secondary-foreground",
  primary: "bg-primary/10 text-primary",
  muted: "bg-muted text-muted-foreground",
  danger: "bg-destructive text-destructive-foreground",
  warning: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  inverted: "bg-primary-foreground/20 text-primary-foreground",
};

const SIZE_CLASSES: Record<CountBadgeSize, string> = {
  xs: "h-4 min-w-4 px-1.5",
  sm: "h-5 min-w-5 px-1.5",
};

export interface CountBadgeProps {
  count: number | string;
  max?: number;
  tone?: CountBadgeTone;
  size?: CountBadgeSize;
  className?: string;
  title?: string;
  "aria-label"?: string;
}

/**
 * Standardized numeric count pill (`rounded-full`, `tabular-nums`, `leading-none`).
 * Use for inline counts in tabs, cards, tables, and notification badges.
 */
export function CountBadge({
  count,
  max,
  tone = "secondary",
  size = "xs",
  className,
  title,
  "aria-label": ariaLabel,
}: CountBadgeProps) {
  const displayValue =
    typeof count === "number" && max !== undefined && count > max
      ? `${max}+`
      : count;

  return (
    <span
      title={title}
      aria-label={ariaLabel}
      className={cn(
        "inline-flex items-center justify-center rounded-full text-xs font-semibold leading-none tabular-nums shrink-0",
        SIZE_CLASSES[size],
        TONE_CLASSES[tone],
        className,
      )}
    >
      {displayValue}
    </span>
  );
}
