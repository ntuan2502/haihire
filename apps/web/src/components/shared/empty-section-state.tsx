"use client";

import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export interface EmptySectionStateProps {
  icon: LucideIcon;
  title: string;
  description?: string;
  className?: string;
}

/**
 * Unified dashed empty state for Candidate and Application detail sections
 * (drawer and full-page views).
 */
export function EmptySectionState({
  icon: Icon,
  title,
  description,
  className,
}: EmptySectionStateProps) {
  return (
    <div
      className={cn(
        "rounded-xl border border-dashed border-border bg-muted/30 px-4 py-6 flex flex-col items-center justify-center text-center space-y-1.5",
        className,
      )}
    >
      <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-muted text-muted-foreground">
        <Icon className="h-4 w-4" aria-hidden="true" />
      </div>
      <p className="text-xs font-medium text-muted-foreground">{title}</p>
      {description && (
        <p className="text-xs text-muted-foreground/80 max-w-xs">
          {description}
        </p>
      )}
    </div>
  );
}
