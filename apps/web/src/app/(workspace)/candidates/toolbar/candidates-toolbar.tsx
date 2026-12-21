"use client";

import {
  FilterTriggerButton,
  SegmentedTabs,
  type TabItem,
  SearchInput,
} from "@/components/shared";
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
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        {/* Left: Quick Filter Tabs (Wrap cleanly on narrow viewports) */}
        <SegmentedTabs
          multiSelect
          wrap
          tabs={candidateTabs}
          activeTabs={candidateFilter}
          onToggleTab={onToggleTab}
          onClearAll={onClearTabs}
        />

        {/* Right: Search Box + Columns Dropdown + Filter Button */}
        <div className="flex items-center gap-2 sm:gap-2.5 w-full xl:w-auto">
          <div className="flex-1 min-w-0 xl:flex-none xl:w-72 2xl:w-80">
            <SearchInput
              placeholder={t("candidates.searchCandidates")}
              aria-label={t("candidates.searchCandidates")}
              value={search}
              onChange={onSearchChange}
            />
          </div>

          {/* Columns Dropdown (desktop table only) */}
          <CandidatesColumnPicker
            visibleColumns={visibleColumns}
            toggleColumn={toggleColumn}
            className="hidden lg:inline-flex"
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
