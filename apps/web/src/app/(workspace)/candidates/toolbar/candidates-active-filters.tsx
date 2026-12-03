"use client";

import {
  ActiveFilterChipsBar,
  type ActiveFilterChipItem,
} from "@/components/shared";
import { useI18n } from "@/i18n";
import type { Job } from "@/types";

export interface CandidatesActiveFiltersProps {
  jobs: Job[];
  selectedJobId: string;
  hasSecondaryFilters: boolean;
  onClearJobFilter: () => void;
  onResetAllFilters: () => void;
}

export function CandidatesActiveFilters({
  jobs,
  selectedJobId,
  hasSecondaryFilters,
  onClearJobFilter,
  onResetAllFilters,
}: CandidatesActiveFiltersProps) {
  const { t } = useI18n();

  if (!hasSecondaryFilters) return null;

  const selectedJobLabel =
    jobs.find((j) => j.id === selectedJobId)?.title || selectedJobId;
  const chips: ActiveFilterChipItem[] =
    selectedJobId !== "ALL"
      ? [
          {
            id: `job-${selectedJobId}`,
            label: selectedJobLabel,
            removeAriaLabel: t("common.removeSpecificFilter", {
              label: selectedJobLabel,
            }),
            onRemove: onClearJobFilter,
          },
        ]
      : [];

  return <ActiveFilterChipsBar chips={chips} onResetAll={onResetAllFilters} />;
}
