"use client";

import { useId } from "react";
import { useI18n } from "@/i18n";
import { ArrowUpDown } from "lucide-react";
import {
  FilterDrawer,
  FilterPillGroup,
  CustomSelect,
  ToggleSwitch,
} from "@/components/shared";
import type { Job } from "@/types";
import type { SortOption, ViewMode } from "./interviews-filter-bar";

export interface InterviewsFilterDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  jobs: Job[];
  selectedJobFilter: string;
  onJobFilterChange: (jobId: string) => void;
  activeTab: string;
  onTabChange: (tab: string) => void;
  totalCandidateCount: number;
  scheduledCount: number;
  awaitingCount: number;
  sortBy: SortOption;
  onSortByChange: (sort: SortOption) => void;
  onResetFilters: () => void;
  viewMode?: ViewMode;
  showMineToggle?: boolean;
  onlyMine?: boolean;
  onToggleOnlyMine?: (checked: boolean) => void;
}

export function InterviewsFilterDrawer({
  isOpen,
  onClose,
  jobs,
  selectedJobFilter,
  onJobFilterChange,
  activeTab,
  onTabChange,
  totalCandidateCount,
  scheduledCount,
  awaitingCount,
  sortBy,
  onSortByChange,
  onResetFilters,
  viewMode = "table",
  showMineToggle = false,
  onlyMine = false,
  onToggleOnlyMine,
}: InterviewsFilterDrawerProps) {
  const { t } = useI18n();
  const mineSwitchId = useId();

  const hasActiveFilters =
    selectedJobFilter !== "ALL" ||
    Boolean(showMineToggle && onlyMine) ||
    (viewMode !== "calendar" && (activeTab !== "ALL" || sortBy !== "upcoming"));

  return (
    <FilterDrawer
      isOpen={isOpen}
      onClose={onClose}
      title={t("applications.filters")}
      description={t("jobs.filterJobsDesc")}
      hasActiveFilters={hasActiveFilters}
      onReset={onResetFilters}
      resetLabel={t("jobs.resetAll")}
      doneLabel={t("jobs.done")}
    >
      {showMineToggle && onToggleOnlyMine && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-muted/30 px-3 py-2.5">
          <div className="min-w-0 space-y-0.5">
            <label
              htmlFor={mineSwitchId}
              className="text-xs font-semibold text-foreground cursor-pointer block"
            >
              {t("interviews.myInterviewsOnly")}
            </label>
            <p className="text-xs text-muted-foreground">
              {t("interviews.myInterviewsOnlyDesc")}
            </p>
          </div>
          <ToggleSwitch
            id={mineSwitchId}
            checked={onlyMine}
            onCheckedChange={onToggleOnlyMine}
            ariaLabel={t("interviews.myInterviewsOnly")}
          />
        </div>
      )}

      {/* 1. FILTER BY JOB */}
      <div className="space-y-2.5">
        <h4 className="text-xs font-semibold text-foreground">
          {t("applications.filterByJob")}
        </h4>
        <CustomSelect
          id="interviews-filter-job"
          aria-label={t("applications.filterByJob")}
          value={selectedJobFilter}
          onChange={onJobFilterChange}
          options={[
            { value: "ALL", label: t("interviews.allJobsOption") },
            ...jobs.map((j) => ({
              value: j.id,
              label: j.department ? `${j.title} (${j.department})` : j.title,
            })),
          ]}
          className="w-full"
          triggerClassName="h-9 font-normal"
        />
      </div>

      {viewMode !== "calendar" && (
        <>
          {/* 2. STATUS TAB PILLS */}
          <FilterPillGroup
            label={t("common.status")}
            options={[
              {
                value: "ALL",
                label: t("interviews.tabAll", {
                  count: totalCandidateCount,
                }),
              },
              {
                value: "UPCOMING",
                label: t("interviews.tabScheduled", {
                  count: scheduledCount,
                }),
              },
              {
                value: "AWAITING",
                label: t("interviews.tabAwaiting", {
                  count: awaitingCount,
                }),
              },
            ]}
            selected={activeTab}
            onToggle={onTabChange}
          />

          {/* 3. SORT BY */}
          <div className="space-y-2.5">
            <h4 className="text-xs font-semibold text-foreground">
              {t("jobs.sortByUpper")}
            </h4>
            <CustomSelect
              id="interviews-sort-by"
              aria-label={t("common.sortBy")}
              value={sortBy}
              onChange={(val) => onSortByChange(val as SortOption)}
              icon={ArrowUpDown}
              options={[
                { value: "upcoming", label: t("interviews.sortUpcoming") },
                { value: "newest", label: t("interviews.sortNewest") },
                { value: "name", label: t("interviews.sortName") },
              ]}
              className="w-full"
              triggerClassName="h-9 font-normal"
            />
          </div>
        </>
      )}
    </FilterDrawer>
  );
}
