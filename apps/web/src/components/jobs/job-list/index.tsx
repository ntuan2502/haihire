"use client";

import { useEffect, useState } from "react";
import { Briefcase, Plus, Search } from "lucide-react";
import {
  AppButton,
  DataTableCard,
  LoadingSpinner,
  Pagination,
  SortableTableHead,
} from "@/components/shared";
import {
  Table,
  TableBody,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useIsMobile } from "@/hooks/use-mobile";
import { usePersistedColumns } from "@/hooks/use-persisted-columns";
import { useI18n } from "@/i18n";
import { cn } from "@/lib/utils";
import type { JobListProps, VisibleColumns } from "./types";
import { useJobFilters } from "./hooks/use-job-filters";
import { useJobStageCounts } from "./hooks/use-job-stage-counts";
import { JobFiltersBar } from "./filters/job-filters-bar";
import { JobMobileCard } from "./rows/job-mobile-card";
import { JobTableRow } from "./rows/job-table-row";
import { JobFilterDrawer } from "./drawer/job-filter-drawer";

function useIsBelowLg(): boolean {
  const [belowLg, setBelowLg] = useState(false);

  useEffect(() => {
    if (
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function"
    ) {
      return;
    }
    const mql = window.matchMedia("(max-width: 1023px)");
    const onChange = () => setBelowLg(window.innerWidth < 1024);
    mql.addEventListener("change", onChange);
    setBelowLg(window.innerWidth < 1024);
    return () => mql.removeEventListener("change", onChange);
  }, []);

  return belowLg;
}

export function JobList(props: JobListProps) {
  const {
    jobs,
    total,
    loading = false,
    currentPage = 1,
    totalPages = 1,
    pageSize = 20,
    onPageChange,
    onPageSizeChange,
    canCreateJob = false,
    onDeleteJob,
  } = props;

  const { t } = useI18n();
  const isMobile = useIsMobile();
  const isBelowLg = useIsBelowLg();
  const useCardLayout = isMobile || isBelowLg;
  const [isFilterOpen, setIsFilterOpen] = useState(false);

  // Column Visibility Toggle State persisted in localStorage
  const { columns: visibleColumns, toggleColumn } = usePersistedColumns(
    "haihire_jobs_columns_v2",
    {
      title: true,
      hiringTarget: true,
      pipeline: true,
      status: true,
    },
  );

  // Filters and stage aggregation hooks
  const {
    search,
    setSearch,
    statusFilters,
    typeFilters,
    expFilters,
    workplaceFilters,
    sortBy,
    sortOrder,
    handleFilterUpdate,
    toggleFilter,
    handleResetFilters,
    secondaryFiltersCount,
    hasSecondaryFilters,
    statusTabs,
    filteredJobs,
  } = useJobFilters(props);

  const { getJobStageCounts } = useJobStageCounts(jobs);
  const hasActiveFilters = Boolean(
    search.trim() || statusFilters.length > 0 || hasSecondaryFilters,
  );

  const handleHeaderSort = (field: "title" | "applicants") => {
    const nextOrder = sortBy === field && sortOrder === "asc" ? "desc" : "asc";
    handleFilterUpdate({ sortBy: field, sortOrder: nextOrder });
  };

  const paginationFooter = (
    <Pagination
      currentPage={currentPage}
      totalPages={totalPages}
      totalItems={total !== undefined ? total : filteredJobs.length}
      pageSize={pageSize}
      pageSizeOptions={[10, 20, 50, 100]}
      onPageChange={(p) => onPageChange?.(p)}
      onPageSizeChange={(size) => onPageSizeChange?.(size)}
      itemLabel={t("nav.jobs").toLowerCase()}
    />
  );

  return (
    <div className="space-y-4">
      {/* Modern Unified Responsive Toolbar & Active Filter Chips */}
      <JobFiltersBar
        statusTabs={statusTabs}
        statusFilters={statusFilters}
        onToggleStatusTab={(tabId) =>
          toggleFilter("status", statusFilters, tabId)
        }
        onClearStatusTabs={() => handleFilterUpdate({ status: [] })}
        search={search}
        onSearchChange={setSearch}
        visibleColumns={visibleColumns as VisibleColumns}
        onToggleColumn={(col) =>
          toggleColumn(col as keyof typeof visibleColumns)
        }
        onOpenFiltersDrawer={() => setIsFilterOpen(true)}
        secondaryFiltersCount={secondaryFiltersCount}
        hasSecondaryFilters={hasSecondaryFilters}
        typeFilters={typeFilters}
        expFilters={expFilters}
        workplaceFilters={workplaceFilters}
        sortBy={sortBy}
        sortOrder={sortOrder}
        onClearSort={() =>
          handleFilterUpdate({ sortBy: "created", sortOrder: "desc" })
        }
        onToggleFilter={toggleFilter}
        onResetFilters={handleResetFilters}
      />

      {/* Empty / Loading / Data View */}
      {loading && filteredJobs.length === 0 ? (
        <LoadingSpinner />
      ) : filteredJobs.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-border bg-card text-card-foreground px-6 py-12 sm:p-16 text-center shadow-xs w-full my-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-muted text-muted-foreground mb-4">
            {hasActiveFilters ? (
              <Search className="h-7 w-7 stroke-[1.5]" aria-hidden="true" />
            ) : (
              <Briefcase className="h-7 w-7 stroke-[1.5]" aria-hidden="true" />
            )}
          </div>
          <h3 className="text-base font-semibold text-foreground">
            {hasActiveFilters ? t("jobs.noJobsFound") : t("jobs.noJobsYet")}
          </h3>
          <p
            className={
              hasActiveFilters
                ? "text-xs text-muted-foreground max-w-sm mt-1 mb-6"
                : "text-xs text-muted-foreground max-w-sm mt-1"
            }
          >
            {hasActiveFilters ? t("jobs.noJobsDesc") : t("jobs.noJobsYetDesc")}
          </p>
          {hasActiveFilters ? (
            <AppButton
              type="button"
              onClick={() => {
                setSearch("");
                handleResetFilters();
              }}
              variant="outline"
              className="font-semibold"
            >
              {t("jobs.resetAll")}
            </AppButton>
          ) : canCreateJob ? (
            <AppButton href="/jobs/new" icon={Plus} className="mt-5">
              {t("jobs.createJob")}
            </AppButton>
          ) : null}
        </div>
      ) : useCardLayout ? (
        <DataTableCard footer={paginationFooter}>
          <div
            aria-busy={loading}
            className={cn(
              "divide-y divide-border transition-opacity",
              loading && "opacity-60 pointer-events-none",
            )}
          >
            {filteredJobs.map((job) => (
              <JobMobileCard
                key={job.id}
                job={job}
                counts={getJobStageCounts(job.id)}
                visibleColumns={visibleColumns as VisibleColumns}
                onDeleteJob={onDeleteJob}
              />
            ))}
          </div>
        </DataTableCard>
      ) : (
        <DataTableCard footer={paginationFooter}>
          <Table>
            <TableHeader>
              <TableRow>
                <SortableTableHead
                  label={t("jobs.jobTitle")}
                  isSorted={sortBy === "title"}
                  sortDirection={sortOrder}
                  onSort={() => handleHeaderSort("title")}
                  className="px-4 min-w-[220px] xl:min-w-[240px]"
                />
                {visibleColumns.hiringTarget && (
                  <TableHead className="px-3 min-w-[125px] whitespace-nowrap">
                    {t("jobs.columns.hiringTarget")}
                  </TableHead>
                )}
                {visibleColumns.pipeline && (
                  <SortableTableHead
                    label={t("dashboard.hiringPipeline")}
                    isSorted={sortBy === "applicants"}
                    sortDirection={sortOrder}
                    onSort={() => handleHeaderSort("applicants")}
                    className="px-3 min-w-[240px] 2xl:min-w-[340px]"
                  />
                )}
                {visibleColumns.status && (
                  <TableHead className="px-3 min-w-[96px] whitespace-nowrap">
                    {t("common.status")}
                  </TableHead>
                )}
                <TableHead className="px-4 text-right min-w-[148px] whitespace-nowrap">
                  {t("common.actions")}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody
              aria-busy={loading}
              className={cn(
                "transition-opacity",
                loading && "opacity-60 pointer-events-none",
              )}
            >
              {filteredJobs.map((job) => (
                <JobTableRow
                  key={job.id}
                  job={job}
                  counts={getJobStageCounts(job.id)}
                  visibleColumns={visibleColumns as VisibleColumns}
                  onDeleteJob={onDeleteJob}
                />
              ))}
            </TableBody>
          </Table>
        </DataTableCard>
      )}

      {/* Filter Sidebar Drawer */}
      <JobFilterDrawer
        isOpen={isFilterOpen}
        onClose={() => setIsFilterOpen(false)}
        statusFilters={statusFilters}
        typeFilters={typeFilters}
        expFilters={expFilters}
        workplaceFilters={workplaceFilters}
        sortBy={sortBy}
        sortOrder={sortOrder}
        onToggleFilter={toggleFilter}
        onFilterUpdate={handleFilterUpdate}
        onResetFilters={handleResetFilters}
      />
    </div>
  );
}
