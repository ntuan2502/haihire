"use client";

import { FilterTriggerButton } from "@/components/shared";
import {
  SegmentedTabs,
  type TabItem,
} from "@/components/shared/segmented-tabs";
import { SearchInput } from "@/components/shared/search-input";
import { useI18n } from "@/i18n";
import type { Job } from "@/types";
import {
  CandidatesColumnPicker,
  type CandidateVisibleColumns,
} from "./candidates-column-picker";
import { CandidatesActiveFilters } from "./candidates-active-filters";

export interface CandidatesToolbarProps {
  candidateTabs: TabItem[];
  candidateFilter: string[];
  onToggleTab: (filterId: string) => void;
  onClearTabs: () => void;
  search: string;
  onSearchChange: (value: string) => void;
  visibleColumns: CandidateVisibleColumns;
  toggleColumn: (key: keyof CandidateVisibleColumns) => void;
  onOpenFilterDrawer: () => void;
  secondaryFiltersCount: number;
  hasSecondaryFilters: boolean;
  jobs: Job[];
  selectedJobId: string;
  onClearJobFilter: () => void;
  onResetAllFilters: () => void;
}

export function CandidatesToolbar({
  candidateTabs,
  candidateFilter,
  onToggleTab,
  onClearTabs,
  search,
  onSearchChange,
  visibleColumns,
  toggleColumn,
  onOpenFilterDrawer,
  secondaryFiltersCount,
  hasSecondaryFilters,
  jobs,
  selectedJobId,
  onClearJobFilter,
  onResetAllFilters,
}: CandidatesToolbarProps) {
  const { t } = useI18n();

  return (
    <div className="space-y-3">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        {/* Left: Quick Filter Tabs (Swipeable horizontally on mobile/tablet) */}
        <SegmentedTabs
          multiSelect
          tabs={candidateTabs}
          activeTabs={candidateFilter}
          onToggleTab={onToggleTab}
          onClearAll={onClearTabs}
        />

        {/* Right: Search Box + Columns Dropdown + Filter Button */}
        <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto">
          <div className="w-full sm:w-64 md:w-72">
            <SearchInput
              placeholder={t("candidates.searchCandidates")}
              aria-label={t("candidates.searchCandidates")}
              value={search}
              onChange={onSearchChange}
            />
          </div>

          {/* Columns Dropdown */}
          <CandidatesColumnPicker
            visibleColumns={visibleColumns}
            toggleColumn={toggleColumn}
          />

          {/* Filters Button */}
          <FilterTriggerButton
            onClick={onOpenFilterDrawer}
            activeCount={secondaryFiltersCount}
          />
        </div>
      </div>

      {/* Active Filter Chips Bar */}
      <CandidatesActiveFilters
        jobs={jobs}
        selectedJobId={selectedJobId}
        hasSecondaryFilters={hasSecondaryFilters}
        onClearJobFilter={onClearJobFilter}
        onResetAllFilters={onResetAllFilters}
      />
    </div>
  );
}
