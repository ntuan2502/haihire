"use client";

import type { TimeRangeFilter } from "@haihire/shared";
import { CustomSelect } from "@/components/shared";
import { useI18n } from "@/i18n";

export interface TimeRangeSelectProps {
  id?: string;
  value: TimeRangeFilter;
  onChange: (range: TimeRangeFilter) => void;
  className?: string;
}

/**
 * Shared sourcing time-range dropdown used across overview, attribution log,
 * and tracking link detail views so period selection stays consistent.
 */
export function TimeRangeSelect({
  id = "sourcing-time-range",
  value,
  onChange,
  className = "w-36 shrink-0",
}: TimeRangeSelectProps) {
  const { t } = useI18n();

  return (
    <CustomSelect
      id={id}
      aria-label={t("sourcing.timeRangeLabel")}
      value={value}
      onChange={(val) => onChange(val as TimeRangeFilter)}
      options={[
        { value: "7d", label: t("sourcing.time7d") },
        { value: "30d", label: t("sourcing.time30d") },
        { value: "90d", label: t("sourcing.time90d") },
        { value: "all", label: t("sourcing.timeAll") },
      ]}
      className={className}
      triggerClassName="w-full h-9 text-xs font-medium bg-background border border-input rounded-md px-3"
    />
  );
}
