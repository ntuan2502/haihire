"use client";

import { FilterDrawer, CustomSelect } from "@/components/shared";
import type { Job } from "@/types";
import type { SortField, SortDirection } from "../types";
import { useI18n } from "@/i18n";

interface ApplicationsFilterDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  jobs: Job[];
  fixedJobId?: string;
  currentJobFilter: string;
  onJobFilterChange: (val: string) => void;
  scoreFilter: string;
  onScoreFilterChange: (val: string) => void;
  sortField: SortField;
  onSortFieldChange: (val: SortField) => void;
  sortDirection: SortDirection;
  onSortDirectionChange: (val: SortDirection) => void;
  onResetFilters: () => void;
}

export function ApplicationsFilterDrawer({
  isOpen,
  onClose,
  jobs,
  fixedJobId,
  currentJobFilter,
  onJobFilterChange,
  scoreFilter,
  onScoreFilterChange,
  sortField,
  onSortFieldChange,
  sortDirection,
  onSortDirectionChange,
  onResetFilters,
}: ApplicationsFilterDrawerProps) {
  const { t } = useI18n();

  const hasActiveFilters =
    (!fixedJobId && currentJobFilter !== "ALL") ||
    scoreFilter !== "ALL" ||
    sortField !== "applied" ||
    sortDirection !== "desc";

  const sortFieldOptions = [
    {
      value: "applied",
      label: t("applications.columns.applied"),
    },
    {
      value: "candidate",
      label: t("applications.columns.candidate"),
    },
    ...(fixedJobId
      ? []
      : [{ value: "job", label: t("applications.columns.job") }]),
    { value: "score", label: t("applications.columns.score") },
  ];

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
      {/* 1. FILTER BY JOB */}
      {!fixedJobId && (
        <div className="space-y-2.5">
          <label
            htmlFor="applications-filter-job-trigger"
            className="block text-xs font-semibold text-foreground"
          >
            {t("applications.filterByJob")}
          </label>
          <CustomSelect
            id="applications-filter-job"
            aria-label={t("applications.filterByJob")}
            searchable
            value={currentJobFilter}
            onChange={onJobFilterChange}
            options={[
              { value: "ALL", label: t("applications.allJobs") },
              ...jobs.map((j) => ({ value: j.id, label: j.title })),
            ]}
            className="w-full"
          />
        </div>
      )}

      {/* 2. MATCH SCORE RANGE */}
      <div className="space-y-2.5">
        <label
          htmlFor="applications-filter-score-trigger"
          className="block text-xs font-semibold text-foreground"
        >
          {t("applications.score")}
        </label>
        <CustomSelect
          id="applications-filter-score"
          aria-label={t("applications.score")}
          value={scoreFilter}
          onChange={onScoreFilterChange}
          options={[
            { value: "ALL", label: t("applications.scoreFilters.all") },
            { value: "80", label: t("applications.scoreFilters.excellent") },
            { value: "60", label: t("applications.scoreFilters.good") },
            {
              value: "BELOW_60",
              label: t("applications.scoreFilters.review"),
            },
          ]}
          className="w-full"
        />
      </div>

      {/* 3. SORT BY */}
      <div className="space-y-2.5">
        <label
          htmlFor="applications-sort-field-trigger"
          className="block text-xs font-semibold text-foreground"
        >
          {t("common.sortBy")}
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <CustomSelect
            id="applications-sort-field"
            aria-label={t("common.sortBy")}
            value={sortField}
            onChange={(val) => onSortFieldChange(val as SortField)}
            options={sortFieldOptions}
            className="w-full"
          />

          <CustomSelect
            id="applications-sort-direction"
            aria-label={t("common.sortDirection")}
            value={sortDirection}
            onChange={(val) => onSortDirectionChange(val as SortDirection)}
            options={[
              { value: "desc", label: t("jobs.descending") },
              { value: "asc", label: t("jobs.ascending") },
            ]}
            className="w-full"
          />
        </div>
      </div>
    </FilterDrawer>
  );
}
