"use client";

import {
  ActiveFilterChipsBar,
  FilterTriggerButton,
  type ActiveFilterChipItem,
  SearchInput,
  SegmentedTabs,
  ColumnPicker,
} from "@/components/shared";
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
  sortBy: "created" | "title" | "applicants";
  sortOrder: "desc" | "asc";
  onClearSort: () => void;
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
  sortBy,
  sortOrder,
  onClearSort,
  onToggleFilter,
  onResetFilters,
}: JobFiltersBarProps) {
  const { t } = useI18n();

  return (
    <div className="space-y-3">
      {/* Modern Unified Responsive Toolbar */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        {/* Left: Quick Status Tabs */}
        <SegmentedTabs
          multiSelect
          tabs={statusTabs}
          activeTabs={statusFilters}
          onToggleTab={onToggleStatusTab}
          onClearAll={onClearStatusTabs}
          className="self-start gap-0.5 sm:gap-1 [&>button]:px-1 sm:[&>button]:px-2.5 [&>button]:gap-0.5 sm:[&>button]:gap-1.5"
        />

        {/* Right: Search Box + Columns Dropdown + Filters Button */}
        <div className="flex items-center gap-2 sm:gap-2.5 w-full xl:w-auto">
          <div className="flex-1 min-w-0 xl:flex-none xl:w-72 2xl:w-80">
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
                key: "hiringTarget",
                label: t("jobs.columns.hiringTarget"),
                checked: visibleColumns.hiringTarget,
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
            className="hidden lg:inline-flex"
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
            ...(sortBy !== "created" || sortOrder !== "desc"
              ? [
                  (() => {
                    const sortFieldLabel =
                      sortBy === "title"
                        ? t("jobs.jobTitle")
                        : sortBy === "applicants"
                          ? t("jobs.applicants")
                          : t("jobs.dateCreated");
                    const sortOrderLabel =
                      sortOrder === "asc"
                        ? t("jobs.ascending")
                        : t("jobs.descending");
                    const label = `${t("common.sortBy")}: ${sortFieldLabel} (${sortOrderLabel})`;
                    return {
                      id: `sort-${sortBy}-${sortOrder}`,
                      label,
                      removeAriaLabel: t("common.removeSpecificFilter", {
                        label,
                      }),
                      onRemove: onClearSort,
                    };
                  })(),
                ]
              : []),
          ];
          return (
            <ActiveFilterChipsBar chips={chips} onResetAll={onResetFilters} />
          );
        })()}
    </div>
  );
}
