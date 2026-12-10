"use client";

import { Plus, Search, Upload, Users } from "lucide-react";
import {
  AppButton,
  LoadingSpinner,
  MobileOverflowMenu,
  PageHeader,
  StatusState,
} from "@/components/shared";
import { CandidateDrawer } from "@/components/candidates/candidate-drawer";
import { ApplyToJobModal } from "@/components/candidates/apply-to-job-modal";
import { ScheduleInterviewModal } from "@/components/interviews/schedule-interview-modal";
import { DeleteCandidateModal } from "@/components/candidates/delete-candidate-modal";
import { useAuth } from "@/context/auth-context";
import { useHasPermission } from "@/hooks/use-has-permission";
import { useAllJobs } from "@/hooks/use-queries";
import { usePersistedColumns } from "@/hooks/use-persisted-columns";
import { useI18n } from "@/i18n";
import { getCandidateDisplayName } from "@/lib/utils";
import { useCandidatesFilterSort } from "./hooks/use-candidates-filter-sort";
import { useCandidatesDrawerState } from "./hooks/use-candidates-drawer-state";
import { CandidatesToolbar } from "./toolbar/candidates-toolbar";
import { CandidatesTable } from "./table/candidates-table";
import { CandidatesFilterDrawer } from "./drawers/candidates-filter-drawer";
import type { CandidateVisibleColumns } from "./toolbar/candidates-column-picker";

export function CandidatesView() {
  const { user, canEdit } = useAuth();
  const { t } = useI18n();
  const canViewCandidates = useHasPermission("candidate:view");
  const canCreateCandidate = useHasPermission("candidate:create");

  const { data: jobs = [], isLoading: jobsLoading } = useAllJobs(
    user?.organizationId,
  );

  const filterSort = useCandidatesFilterSort(user?.organizationId, {
    enabled: canViewCandidates,
  });
  const drawerState = useCandidatesDrawerState();

  const { columns: visibleColumns, toggleColumn } =
    usePersistedColumns<CandidateVisibleColumns>(
      "haihire_candidates_columns_v1",
      {
        name: true,
        email: true,
        phone: true,
        applications: true,
        added: true,
        quickNotes: true,
      },
    );

  const loading = jobsLoading || filterSort.candidatesLoading;

  if (!canViewCandidates) {
    return (
      <div className="flex-1 flex flex-col">
        <StatusState
          status="403"
          variant="page"
          actionLabel={t("common.dashboard")}
          actionHref="/dashboard"
        />
      </div>
    );
  }

  if (loading && !filterSort.hasPagedResult) {
    return <LoadingSpinner />;
  }

  const hasActiveFilters = Boolean(
    filterSort.search.trim() ||
    filterSort.candidateFilter.length > 0 ||
    filterSort.selectedJobId !== "ALL",
  );

  return (
    <div className="flex-1 w-full p-4 sm:p-6 space-y-4">
      {/* Header Row */}
      <PageHeader
        title={t("candidates.title")}
        badge={filterSort.hasPagedResult ? filterSort.totalCount : undefined}
        actions={
          canCreateCandidate ? (
            <div className="flex items-center gap-2 shrink-0">
              <AppButton
                href="/candidates/import"
                variant="outline"
                icon={Upload}
                className="hidden sm:inline-flex"
              >
                {t("candidates.import.button")}
              </AppButton>
              <MobileOverflowMenu
                actions={[
                  {
                    id: "import",
                    label: t("candidates.import.button"),
                    icon: Upload,
                    href: "/candidates/import",
                  },
                ]}
              />
              <AppButton
                href="/candidates/new"
                icon={Plus}
                responsiveIconOnly
                className="shrink-0"
              >
                {t("candidates.addCandidate")}
              </AppButton>
            </div>
          ) : undefined
        }
      />

      {/* Toolbar */}
      <CandidatesToolbar
        candidateTabs={filterSort.candidateTabs}
        candidateFilter={filterSort.candidateFilter}
        onToggleTab={filterSort.toggleCandidateFilter}
        onClearTabs={() => filterSort.setCandidateFilter([])}
        search={filterSort.search}
        onSearchChange={filterSort.setSearch}
        visibleColumns={visibleColumns}
        toggleColumn={toggleColumn}
        onOpenFilterDrawer={() => drawerState.setIsFilterOpen(true)}
        secondaryFiltersCount={filterSort.secondaryFiltersCount}
        hasSecondaryFilters={filterSort.hasSecondaryFilters}
        jobs={jobs}
        selectedJobId={filterSort.selectedJobId}
        onClearJobFilter={() => filterSort.setSelectedJobId("ALL")}
        onResetAllFilters={filterSort.handleResetFilters}
      />

      {/* Content Area */}
      {filterSort.candidateRows.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-border bg-card text-card-foreground px-6 py-12 sm:p-16 text-center shadow-xs w-full">
          <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-muted text-muted-foreground mb-4">
            {hasActiveFilters ? (
              <Search className="h-7 w-7 stroke-[1.5]" aria-hidden="true" />
            ) : (
              <Users className="h-7 w-7 stroke-[1.5]" aria-hidden="true" />
            )}
          </div>
          <h2 className="text-base font-semibold text-foreground">
            {hasActiveFilters
              ? t("candidates.noCandidatesFound")
              : t("candidates.noCandidatesYet")}
          </h2>
          <p className="text-xs text-muted-foreground max-w-sm mt-1">
            {hasActiveFilters
              ? t("applications.noMatchingApplicationsDesc")
              : t("candidates.noCandidatesYetDesc")}
          </p>
          {hasActiveFilters ? (
            <div className="mt-6">
              <AppButton
                type="button"
                variant="outline"
                onClick={() => {
                  filterSort.setSearch("");
                  filterSort.handleResetFilters();
                }}
              >
                {t("jobs.resetAll")}
              </AppButton>
            </div>
          ) : (
            canCreateCandidate && (
              <div className="mt-6">
                <AppButton href="/candidates/new" icon={Plus}>
                  {t("candidates.addCandidate")}
                </AppButton>
              </div>
            )
          )}
        </div>
      ) : (
        <CandidatesTable
          candidates={filterSort.paginatedCandidates}
          visibleColumns={visibleColumns}
          sortField={filterSort.sortField}
          sortDirection={filterSort.sortDirection}
          onSort={filterSort.handleSort}
          canEdit={canEdit}
          onSelectCandidate={drawerState.setSelectedCandidate}
          onDeleteCandidate={drawerState.setCandidateToDelete}
          currentPage={filterSort.currentPage}
          totalPages={filterSort.totalPages}
          totalCount={filterSort.totalCount}
          rowsPerPage={filterSort.rowsPerPage}
          onPageChange={filterSort.setCurrentPage}
          onPageSizeChange={filterSort.setRowsPerPage}
        />
      )}

      {/* Slide-over Profile Drawer */}
      <CandidateDrawer
        candidate={drawerState.selectedCandidate}
        onClose={() => drawerState.setSelectedCandidate(null)}
        jobs={jobs}
        canEdit={canEdit}
        onApplyToJob={drawerState.setApplyToJobModalCandidate}
        onScheduleInterview={(app, interview) => {
          drawerState.setScheduleInterviewApp(app);
          drawerState.setEditingInterview(interview || null);
        }}
      />

      {/* Apply to Job Modal */}
      <ApplyToJobModal
        isOpen={!!drawerState.applyToJobModalCandidate}
        onClose={() => drawerState.setApplyToJobModalCandidate(null)}
        candidate={drawerState.applyToJobModalCandidate}
        existingApplications={drawerState.selectedCandidateApps}
      />

      {/* Schedule Interview Modal */}
      {drawerState.scheduleInterviewApp && (
        <ScheduleInterviewModal
          isOpen={!!drawerState.scheduleInterviewApp}
          onClose={() => {
            drawerState.setScheduleInterviewApp(null);
            drawerState.setEditingInterview(null);
          }}
          jobs={jobs}
          applications={drawerState.selectedCandidateApps}
          selectedJobId={drawerState.scheduleInterviewApp.jobId || undefined}
          selectedApplicationId={drawerState.scheduleInterviewApp.id}
          editingInterview={drawerState.editingInterview}
        />
      )}

      {/* Delete Candidate Confirmation Modal */}
      <DeleteCandidateModal
        isOpen={Boolean(drawerState.candidateToDelete)}
        onClose={() => drawerState.setCandidateToDelete(null)}
        onConfirm={drawerState.handleConfirmDeleteCandidate}
        candidateName={
          drawerState.candidateToDelete
            ? getCandidateDisplayName(
                drawerState.candidateToDelete.candidate ??
                  drawerState.candidateToDelete,
              )
            : ""
        }
        isDeleting={drawerState.deleteCandidateMutation.isPending}
      />

      {/* Filter Drawer */}
      <CandidatesFilterDrawer
        isOpen={drawerState.isFilterOpen}
        onClose={() => drawerState.setIsFilterOpen(false)}
        jobs={jobs}
        selectedJobId={filterSort.selectedJobId}
        onJobChange={filterSort.setSelectedJobId}
        candidateFilter={filterSort.candidateFilter}
        onToggleFilter={filterSort.toggleCandidateFilter}
        sortField={filterSort.sortField}
        onSortFieldChange={filterSort.setSortField}
        sortDirection={filterSort.sortDirection}
        onSortDirectionChange={filterSort.setSortDirection}
        onResetFilters={filterSort.handleResetFilters}
      />
    </div>
  );
}
