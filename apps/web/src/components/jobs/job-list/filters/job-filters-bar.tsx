"use client";

import {
  ActiveFilterChipsBar,
  FilterTriggerButton,
  type ActiveFilterChipItem,
} from "@/components/shared";
import { SearchInput } from "@/components/shared/search-input";
import { SegmentedTabs } from "@/components/shared/segmented-tabs";
import { ColumnPicker } from "@/components/shared/column-picker";
import { useI18n } from "@/i18n";
import {
  getJobTypeLabel,
  getWorkplaceLabel,
  getExperienceLevelLabel,
} from "@/lib/jobs";
import type { VisibleColumns } from "../types";

export interface JobFiltersBarProps {
  statusTabs: Array<{ id: string; label: string; count?: number }>;
  statusFilters: string[];
  onToggleStatusTab: (tabId: string) => void;
  onClearStatusTabs: () => void;
  search: string;
  onSearchChange: (val: string) => void;
  visibleColumns: VisibleColumns;
  onToggleColumn: (col: keyof VisibleColumns) => void;
  onOpenFiltersDrawer: () => void;
  secondaryFiltersCount: number;
  hasSecondaryFilters: boolean;
  typeFilters: string[];
  expFilters: string[];
  workplaceFilters: string[];
  onToggleFilter: (
    key: "status" | "type" | "exp" | "workplace",
    currentList: string[],
    val: string,
  ) => void;
  onResetFilters: () => void;
}

export function JobFiltersBar({
  statusTabs,
  statusFilters,
  onToggleStatusTab,
  onClearStatusTabs,
  search,
  onSearchChange,
  visibleColumns,
  onToggleColumn,
  onOpenFiltersDrawer,
  secondaryFiltersCount,
  hasSecondaryFilters,
  typeFilters,
  expFilters,
  workplaceFilters,
  onToggleFilter,
  onResetFilters,
}: JobFiltersBarProps) {
  const { t } = useI18n();

  return (
    <div className="space-y-3">
      {/* Modern Unified Responsive Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        {/* Left: Quick Status Tabs */}
        <SegmentedTabs
          multiSelect
          tabs={statusTabs}
          activeTabs={statusFilters}
          onToggleTab={onToggleStatusTab}
          onClearAll={onClearStatusTabs}
        />

        {/* Right: Search Box + Columns Dropdown + Filters Button */}
        <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto">
          <div className="w-full sm:w-64 md:w-72">
            <SearchInput
              placeholder={t("jobs.searchJobs")}
              aria-label={t("jobs.searchJobs")}
              value={search}
              onChange={onSearchChange}
            />
          </div>

          <ColumnPicker
            columns={[
              {
                key: "title",
                label: t("jobs.columns.title"),
                checked: visibleColumns.title,
                disabled: true,
              },
              {
                key: "pipeline",
                label: t("jobs.columns.pipeline"),
                checked: visibleColumns.pipeline,
              },
              {
                key: "status",
                label: t("common.status"),
                checked: visibleColumns.status,
              },
            ]}
            onToggle={(key) => onToggleColumn(key as keyof VisibleColumns)}
            label={t("common.columns")}
            menuTitle={t("common.toggleColumns")}
            align="end"
          />

          {/* Filters Button */}
          <FilterTriggerButton
            onClick={onOpenFiltersDrawer}
            activeCount={secondaryFiltersCount}
          />
        </div>
      </div>

      {/* Active Filter Chips Bar */}
      {hasSecondaryFilters &&
        (() => {
          const chips: ActiveFilterChipItem[] = [
            ...typeFilters.map((tf) => {
              const label = getJobTypeLabel(tf, t);
              return {
                id: `type-${tf}`,
                label,
                removeAriaLabel: t("common.removeSpecificFilter", { label }),
                onRemove: () => onToggleFilter("type", typeFilters, tf),
              };
            }),
            ...expFilters.map((ef) => {
              const label = getExperienceLevelLabel(ef, t);
              return {
                id: `exp-${ef}`,
                label,
                removeAriaLabel: t("common.removeSpecificFilter", { label }),
                onRemove: () => onToggleFilter("exp", expFilters, ef),
              };
            }),
            ...workplaceFilters.map((wf) => {
              const label = getWorkplaceLabel(wf, t);
              return {
                id: `workplace-${wf}`,
                label,
                removeAriaLabel: t("common.removeSpecificFilter", { label }),
                onRemove: () =>
                  onToggleFilter("workplace", workplaceFilters, wf),
              };
            }),
          ];
          return (
            <ActiveFilterChipsBar chips={chips} onResetAll={onResetFilters} />
          );
        })()}
    </div>
  );
}
