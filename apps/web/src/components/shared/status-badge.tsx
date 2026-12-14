import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export type StatusBadgeTone =
  | "neutral"
  | "primary"
  | "success"
  | "warning"
  | "danger"
  | "info"
  | "purple"
  | "outline";

const TONE_CLASSES: Record<StatusBadgeTone, string> = {
  neutral: "bg-secondary text-secondary-foreground border-border",
  primary: "bg-primary/10 text-primary border-primary/20",
  success:
    "bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-400 dark:border-emerald-900/60",
  warning:
    "bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-amber-950/60 dark:text-amber-400 dark:border-amber-900/60",
  danger:
    "bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-950/60 dark:text-rose-400 dark:border-rose-900/60",
  info: "bg-blue-50 text-blue-700 border-blue-200/80 dark:bg-blue-950/60 dark:text-blue-400 dark:border-blue-900/60",
  purple:
    "bg-purple-50 text-purple-700 border-purple-200/80 dark:bg-purple-950/60 dark:text-purple-400 dark:border-purple-900/60",
  outline: "bg-transparent text-foreground border-border",
};

export interface StatusBadgeProps {
  children: ReactNode;
  tone?: StatusBadgeTone;
  variant?: "default" | "secondary" | "destructive" | "outline" | "ghost";
  className?: string;
}

/**
 * Standardized status/label badge primitive (`rounded-md`, `text-xs`, `font-medium`, `border`).
 * Wraps shadcn `Badge` (`components/ui/badge.tsx`) for workspace status & category tags;
 * reserve `rounded-full` strictly for numeric count pills.
 */
export function StatusBadge({
  children,
  tone,
  variant = "outline",
  className,
}: StatusBadgeProps) {
  return (
    <Badge
      variant={tone ? "outline" : variant}
      className={cn(
        "rounded-md px-2 py-0.5 text-xs font-medium border whitespace-nowrap shrink-0",
        tone && TONE_CLASSES[tone],
        className,
      )}
    >
      {children}
    </Badge>
  );
}
