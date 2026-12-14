"use client";

import { useI18n } from "@/i18n";
import { CalendarDays, List } from "lucide-react";
import {
  SearchInput,
  ActiveFilterChipsBar,
  FilterTriggerButton,
  type ActiveFilterChipItem,
  SegmentedTabs,
  ColumnPicker,
} from "@/components/shared";
import type { Job } from "@/types";

export type ViewMode = "table" | "calendar";
export type SortOption = "upcoming" | "newest" | "name";

export interface InterviewsFilterBarProps {
  // Segmented Tabs
  tabs: Array<{ id: string; label: string; count?: number }>;
  activeTab: string;
  onTabChange: (tabId: string) => void;

  // View Mode
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;

  // Search
  searchQuery: string;
  onSearchChange: (query: string) => void;

  // Columns (Table view only)
  visibleColumns: {
    candidate: boolean;
    job: boolean;
    schedule: boolean;
    interviewer: boolean;
    status: boolean;
    rating: boolean;
  };
  onToggleColumn: (
    columnId:
      "candidate" | "job" | "schedule" | "interviewer" | "status" | "rating",
  ) => void;

  // Filter Drawer & Chips
  onOpenFilterDrawer: () => void;
  selectedJobFilter: string;
  sortBy: SortOption;
  jobs: Job[];
  onResetFilters: () => void;
  onClearJobFilter: () => void;
  onClearSortFilter: () => void;
  onlyMine?: boolean;
  onClearMineFilter?: () => void;
}

export function InterviewsFilterBar({
  tabs,
  activeTab,
  onTabChange,
  viewMode,
  onViewModeChange,
  searchQuery,
  onSearchChange,
  visibleColumns,
  onToggleColumn,
  onOpenFilterDrawer,
  selectedJobFilter,
  sortBy,
  jobs,
  onResetFilters,
  onClearJobFilter,
  onClearSortFilter,
  onlyMine = false,
  onClearMineFilter,
}: InterviewsFilterBarProps) {
  const { t } = useI18n();

  const isCalendar = viewMode === "calendar";
  const secondaryFiltersCount =
    (selectedJobFilter !== "ALL" ? 1 : 0) +
    (onlyMine ? 1 : 0) +
    (!isCalendar && sortBy !== "upcoming" ? 1 : 0);
  const hasSecondaryFilters = secondaryFiltersCount > 0;

  return (
    <div className="space-y-3">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        {/* Left: Quick Status Tabs using SegmentedTabs */}
        {!isCalendar && (
          <div className="overflow-x-auto max-w-full">
            <SegmentedTabs
              tabs={tabs}
              activeTab={activeTab}
              onChange={onTabChange}
            />
          </div>
        )}

        {/* Right: View Mode Switcher + Search Box + Columns Dropdown + Filters Button */}
        <div className="flex items-center gap-2 sm:gap-2.5 w-full lg:w-auto lg:ml-auto">
          {/* View Mode Switcher (Table / Calendar) */}
          <div className="h-9 flex items-center p-0.5 rounded-lg bg-muted border border-border shrink-0">
            <button
              type="button"
              onClick={() => onViewModeChange("table")}
              className={`h-full px-2.5 rounded-md flex items-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                viewMode === "table"
                  ? "bg-card text-primary shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
              title={t("interviews.tableTitle")}
            >
              <List className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">{t("interviews.table")}</span>
            </button>
            <button
              type="button"
              onClick={() => onViewModeChange("calendar")}
              className={`h-full px-2.5 rounded-md flex items-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                viewMode === "calendar"
                  ? "bg-card text-primary shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
              title={t("interviews.calendarTitle")}
            >
              <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">
                {t("interviews.calendar")}
              </span>
            </button>
          </div>

          {/* Search Input */}
          <div className="flex-1 min-w-0 sm:flex-none sm:w-64 md:w-72">
            <SearchInput
              placeholder={t("interviews.searchPlaceholder")}
              aria-label={t("interviews.searchPlaceholder")}
              value={searchQuery}
              onChange={onSearchChange}
            />
          </div>

          {/* Columns Dropdown (Table View Only) */}
          {viewMode === "table" && (
            <ColumnPicker
              columns={[
                {
                  key: "candidate",
                  label: t("interviews.columns.candidate"),
                  checked: visibleColumns.candidate,
                  disabled: true,
                },
                {
                  key: "job",
                  label: t("interviews.columns.job"),
                  checked: visibleColumns.job,
                },
                {
                  key: "schedule",
                  label: t("interviews.columns.schedule"),
                  checked: visibleColumns.schedule,
                },
                {
                  key: "interviewer",
                  label: t("interviews.columns.interviewer"),
                  checked: visibleColumns.interviewer,
                },
                {
                  key: "status",
                  label: t("interviews.roundType"),
                  checked: visibleColumns.status,
                },
                {
                  key: "rating",
                  label: t("interviews.columns.rating"),
                  checked: visibleColumns.rating,
                },
              ]}
              onToggle={(key) =>
                onToggleColumn(
                  key as keyof InterviewsFilterBarProps["visibleColumns"],
                )
              }
              label={t("common.columns")}
              menuTitle={t("common.toggleColumns")}
              align="end"
              className="hidden md:inline-flex"
            />
          )}

          {/* Filters Button */}
          <FilterTriggerButton
            onClick={onOpenFilterDrawer}
            activeCount={secondaryFiltersCount}
          />
        </div>
      </div>

      {/* Active Filter Chips Bar */}
      {hasSecondaryFilters &&
        (() => {
          const chips: ActiveFilterChipItem[] = [];
          if (onlyMine && onClearMineFilter) {
            const mineLabel = t("interviews.myInterviewsOnly");
            chips.push({
              id: "mine-only",
              label: mineLabel,
              removeAriaLabel: t("common.removeSpecificFilter", {
                label: mineLabel,
              }),
              onRemove: onClearMineFilter,
            });
          }
          if (selectedJobFilter !== "ALL") {
            const jobLabel =
              jobs.find((j) => j.id === selectedJobFilter)?.title ||
              selectedJobFilter;
            chips.push({
              id: `job-${selectedJobFilter}`,
              label: jobLabel,
              removeAriaLabel: t("common.removeSpecificFilter", {
                label: jobLabel,
              }),
              onRemove: onClearJobFilter,
            });
          }
          if (!isCalendar && sortBy !== "upcoming") {
            const sortLabel =
              sortBy === "newest"
                ? t("interviews.sortNewest")
                : t("interviews.sortName");
            chips.push({
              id: `sort-${sortBy}`,
              label: sortLabel,
              removeAriaLabel: t("common.removeSpecificFilter", {
                label: sortLabel,
              }),
              onRemove: onClearSortFilter,
            });
          }
          return (
            <ActiveFilterChipsBar chips={chips} onResetAll={onResetFilters} />
          );
        })()}
    </div>
  );
}
