"use client";

import type { ReactNode } from "react";
import { formatNumberWithSeparators } from "@haihire/shared";
import { useI18n } from "@/i18n";
import { cn } from "@/lib/utils";
import { FieldError } from "./field-error";

export interface CharacterCountProps {
  count: number;
  max: number;
  className?: string;
}

/**
 * Formatted character counter (`count / max characters`) with threshold warning styling.
 */
export function CharacterCount({ count, max, className }: CharacterCountProps) {
  const { t, locale } = useI18n();
  const safeCount = Math.max(0, count);
  const safeMax = Math.max(1, max);
  const warningThreshold = Math.floor(safeMax * 0.9);

  const toneClass =
    safeCount >= safeMax
      ? "text-destructive font-medium"
      : safeCount >= warningThreshold
        ? "text-amber-600 dark:text-amber-400 font-medium"
        : "text-muted-foreground";

  return (
    <span
      className={cn(
        "text-[10px] tabular-nums transition-colors select-none",
        toneClass,
        className,
      )}
    >
      {t("validation.charCount", {
        count: formatNumberWithSeparators(safeCount, { locale }),
        max: formatNumberWithSeparators(safeMax, { locale }),
      })}
    </span>
  );
}

export interface FieldFooterProps {
  errorId?: string;
  errorMessage?: string | null;
  left?: ReactNode;
  count?: number;
  max?: number;
  className?: string;
}

/**
 * Standardized footer row below form controls with inline validation error (left)
 * and right-aligned character counter.
 */
export function FieldFooter({
  errorId,
  errorMessage,
  left,
  count,
  max,
  className,
}: FieldFooterProps) {
  const hasCounter = typeof count === "number" && typeof max === "number";
  const hasLeft = Boolean(errorMessage || left);

  if (!hasLeft && !hasCounter) {
    return null;
  }

  return (
    <div
      className={cn("mt-1.5 flex items-start justify-between gap-2", className)}
    >
      <div className="min-w-0 flex-1">
        {errorMessage ? (
          <FieldError id={errorId} message={errorMessage} className="mt-0" />
        ) : (
          left
        )}
      </div>
      {hasCounter && (
        <CharacterCount
          count={count}
          max={max}
          className="ml-auto shrink-0 pt-0.5"
        />
      )}
    </div>
  );
}
