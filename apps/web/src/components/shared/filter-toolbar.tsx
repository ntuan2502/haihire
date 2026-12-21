"use client";

import { RotateCcw, SlidersHorizontal, X } from "lucide-react";
import { cn } from "cn";
import { useI18n } from "@/i18n";
import { AppButton } from "./app-button";

export interface FilterTriggerButtonProps {
  onClick: () => void;
  activeCount?: number;
  label?: string;
  className?: string;
}

export function FilterTriggerButton({
  onClick,
  activeCount = 0,
  label,
  className = "shrink-0 font-semibold",
}: FilterTriggerButtonProps) {
  const { t } = useI18n();
  const resolvedLabel = label ?? t("common.filter");

  return (
    <AppButton
      type="button"
      variant="outline"
      icon={SlidersHorizontal}
      onClick={onClick}
      title={resolvedLabel}
      className={cn("px-2.5 sm:px-3", className)}
    >
      <span className="sr-only sm:not-sr-only">{resolvedLabel}</span>
      {activeCount > 0 && (
        <span className="h-4 min-w-4 px-1 rounded-full bg-primary text-primary-foreground text-xs leading-none font-bold tabular-nums inline-flex items-center justify-center">
          {activeCount}
        </span>
      )}
    </AppButton>
  );
}

export interface ActiveFilterChipItem {
  id: string;
  label: string;
  removeAriaLabel: string;
  removeTitle?: string;
  onRemove: () => void;
}

export interface ActiveFilterChipsBarProps {
  chips: ActiveFilterChipItem[];
  onResetAll: () => void;
  filterPrefixLabel?: string;
  resetLabel?: string;
}

export function ActiveFilterChipsBar({
  chips,
  onResetAll,
  filterPrefixLabel,
  resetLabel,
}: ActiveFilterChipsBarProps) {
  const { t } = useI18n();
  if (chips.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs">
      <span className="text-muted-foreground font-medium text-xs">
        {filterPrefixLabel ?? `${t("common.filter")}:`}
      </span>
      {chips.map((chip) => (
        <span
          key={chip.id}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-secondary text-secondary-foreground border border-border text-xs font-medium max-w-full"
        >
          <span className="truncate">{chip.label}</span>
          <button
            type="button"
            onClick={chip.onRemove}
            title={chip.removeTitle ?? t("common.removeFilter")}
            aria-label={chip.removeAriaLabel}
            className="-mr-1 p-1.5 rounded-sm hover:text-foreground hover:bg-accent cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="h-3 w-3" aria-hidden="true" />
          </button>
        </span>
      ))}
      <AppButton
        type="button"
        variant="ghost"
        size="xs"
        icon={RotateCcw}
        onClick={onResetAll}
        className="text-muted-foreground hover:text-foreground font-medium"
      >
        <span>{resetLabel ?? t("jobs.resetAll")}</span>
      </AppButton>
    </div>
  );
}
