"use client";

import {
  ActiveFilterChipsBar,
  FilterTriggerButton,
  type ActiveFilterChipItem,
} from "@/components/shared";
import { SearchInput } from "@/components/shared/search-input";
import { SegmentedTabs } from "@/components/shared/segmented-tabs";
import { ColumnPicker } from "@/components/shared/column-picker";
import type { Job } from "@/types";
import { useI18n } from "@/i18n";

interface ApplicationsTableToolbarProps {
  stageTabs: Array<{ id: string; label: string; count?: number }>;
  stageFilters: string[];
  toggleStage: (stageId: string) => void;
  handleClearStages: () => void;
  search: string;
  onSearchChangeHandler: (val: string) => void;
  visibleColumns: {
    candidate: boolean;
    email: boolean;
    job: boolean;
    status: boolean;
    score: boolean;
    applied: boolean;
  };
  toggleColumn: (
    col: keyof ApplicationsTableToolbarProps["visibleColumns"],
  ) => void;
  setIsFilterOpen: (val: boolean) => void;
  secondaryFiltersCount: number;
  hasSecondaryFilters: boolean;
  fixedJobId?: string;
  currentJobFilter: string;
  jobs: Job[];
  setJobFilter: (val: string) => void;
  scoreFilter: string;
  setScoreFilter: (val: string) => void;
  handleResetFilters: () => void;
}

export function ApplicationsTableToolbar({
  stageTabs,
  stageFilters,
  toggleStage,
  handleClearStages,
  search,
  onSearchChangeHandler,
  visibleColumns,
  toggleColumn,
  setIsFilterOpen,
  secondaryFiltersCount,
  hasSecondaryFilters,
  fixedJobId,
  currentJobFilter,
  jobs,
  setJobFilter,
  scoreFilter,
  setScoreFilter,
  handleResetFilters,
}: ApplicationsTableToolbarProps) {
  const { t } = useI18n();

  return (
    <>
      {/* Modern Unified Responsive Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        {/* Left: Quick Stage Tabs with MultiSelect */}
        <SegmentedTabs
          multiSelect
          tabs={stageTabs}
          activeTabs={stageFilters}
          onToggleTab={toggleStage}
          onClearAll={handleClearStages}
        />

        {/* Right: Search Box + Columns Dropdown */}
        <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto">
          <div className="w-full sm:w-64 md:w-72">
            <SearchInput
              placeholder={t("applications.searchApplications")}
              aria-label={t("applications.searchApplications")}
              value={search}
              onChange={onSearchChangeHandler}
            />
          </div>

          <ColumnPicker
            columns={[
              {
                key: "candidate",
                label: t("applications.columns.candidate"),
                checked: visibleColumns.candidate,
                disabled: true,
              },
              {
                key: "email",
                label: t("applications.columns.email"),
                checked: visibleColumns.email,
              },
              {
                key: "job",
                label: t("applications.columns.job"),
                checked: visibleColumns.job,
              },
              {
                key: "status",
                label: t("common.status"),
                checked: visibleColumns.status,
              },
              {
                key: "score",
                label: t("applications.columns.score"),
                checked: visibleColumns.score,
              },
              {
                key: "applied",
                label: t("applications.columns.applied"),
                checked: visibleColumns.applied,
              },
            ]}
            onToggle={(key) =>
              toggleColumn(
                key as keyof ApplicationsTableToolbarProps["visibleColumns"],
              )
            }
            label={t("common.columns")}
            menuTitle={t("common.toggleColumns")}
            align="end"
          />

          {/* Filters Button */}
          <FilterTriggerButton
            onClick={() => setIsFilterOpen(true)}
            activeCount={secondaryFiltersCount}
          />
        </div>
      </div>

      {/* Active Filter Chips Bar */}
      {hasSecondaryFilters &&
        (() => {
          const chips: ActiveFilterChipItem[] = [];
          if (!fixedJobId && currentJobFilter !== "ALL") {
            const jobLabel =
              jobs.find((j) => j.id === currentJobFilter)?.title ||
              currentJobFilter;
            chips.push({
              id: `job-${currentJobFilter}`,
              label: jobLabel,
              removeAriaLabel: `${t("common.delete")} ${jobLabel} ${t("common.filter")}`,
              onRemove: () => setJobFilter("ALL"),
            });
          }
          if (scoreFilter !== "ALL") {
            const scoreLabel =
              scoreFilter === "80"
                ? t("applications.scoreFilters.excellent")
                : scoreFilter === "60"
                  ? t("applications.scoreFilters.good")
                  : t("applications.scoreFilters.review");
            chips.push({
              id: `score-${scoreFilter}`,
              label: scoreLabel,
              removeAriaLabel: `${t("common.delete")} ${t("applications.columns.score")} ${t("common.filter")}`,
              onRemove: () => setScoreFilter("ALL"),
            });
          }
          return (
            <ActiveFilterChipsBar
              chips={chips}
              onResetAll={handleResetFilters}
            />
          );
        })()}
    </>
  );
}
