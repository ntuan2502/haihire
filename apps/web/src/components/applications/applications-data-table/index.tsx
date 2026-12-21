"use client";

import { LoadingSpinner } from "@/components/shared";
import { useAuth } from "@/context/auth-context";
import { resolveLatestInterviewDetails } from "@/lib/interviews";
import { getCandidateDisplayName, normalizeEmailAddress } from "@/lib/utils";
import { DocumentPreviewModal } from "@/components/applications/document-preview-modal";
import { DeleteApplicationModal } from "@/components/applications/delete-application-modal";
import { RejectApplicationModal } from "@/components/applications/reject-application-modal";
import { OfferApplicationModal } from "@/components/applications/offer-application-modal";
import { ScheduleInterviewModal } from "@/components/interviews/schedule-interview-modal";
import { SendEmailModal } from "@/components/email/send-email-modal";
import { BRAND_CONFIG } from "@haihire/shared";
import type { ApplicationsDataTableProps } from "./types";
import { useApplicationsTable } from "./hooks/use-applications-table";
import { useCandidateDrawer } from "./hooks/use-candidate-drawer";
import { ApplicationsTableToolbar } from "./toolbar/applications-table-toolbar";
import { ApplicationsTableView } from "./table/applications-table-view";
import { CandidateQuickDrawer } from "./drawer/candidate-quick-drawer";
import { ApplicationsFilterDrawer } from "./filters/applications-filter-drawer";

export function ApplicationsDataTable(props: ApplicationsDataTableProps) {
  const {
    jobs,
    loading = false,
    fixedJobId,
    extraActions,
    emptyStateAction,
    onViewInPipeline,
  } = props;

  const table = useApplicationsTable(props);
  const { t, canEdit } = table;
  const { user } = useAuth();

  const drawer = useCandidateDrawer({
    initialApplications: props.applications,
    selectedApp: table.selectedApp,
    setSelectedApp: table.setSelectedApp,
    jobMap: table.jobMap,
    drawerTab: props.drawerTab,
    onDrawerTabChange: props.onDrawerTabChange,
  });

  return (
    <div className="space-y-4">
      {/* Modern Unified Responsive Toolbar & Filter Chips */}
      <ApplicationsTableToolbar
        stageTabs={table.stageTabs}
        stageFilters={table.stageFilters}
        toggleStage={table.toggleStage}
        handleClearStages={table.handleClearStages}
        search={table.search}
        onSearchChangeHandler={table.onSearchChangeHandler}
        visibleColumns={table.visibleColumns}
        toggleColumn={table.toggleColumn}
        setIsFilterOpen={table.setIsFilterOpen}
        secondaryFiltersCount={table.secondaryFiltersCount}
        hasSecondaryFilters={table.hasSecondaryFilters}
        fixedJobId={fixedJobId}
        currentJobFilter={table.currentJobFilter}
        jobs={jobs}
        setJobFilter={table.setJobFilter}
        scoreFilter={table.scoreFilter}
        setScoreFilter={table.setScoreFilter}
        handleResetFilters={table.handleResetFilters}
        extraActions={extraActions}
      />

      {/* Content Area */}
      {loading ? (
        <LoadingSpinner />
      ) : (
        <ApplicationsTableView
          baseApplications={table.baseApplications}
          paginatedApps={table.paginatedApps}
          jobMap={table.jobMap}
          fixedJobId={fixedJobId}
          emptyStateAction={emptyStateAction}
          visibleColumns={table.visibleColumns}
          sortField={table.sortField}
          sortDirection={table.sortDirection}
          handleSort={table.handleSort}
          hasActiveFilters={Boolean(
            table.search.trim() ||
            table.stageFilters.length > 0 ||
            table.hasSecondaryFilters,
          )}
          onResetFilters={() => {
            table.onSearchChangeHandler("");
            table.handleResetFilters();
          }}
          onSelectApp={(app) => table.setSelectedApp(app)}
          onDeleteApp={(app) => table.setDeleteModalApp(app)}
          canEdit={canEdit}
          currentPage={table.currentPage}
          totalPages={table.totalPages}
          totalCount={table.totalCount}
          rowsPerPage={table.rowsPerPage}
          onPageChangeHandler={table.onPageChangeHandler}
          onPageSizeChangeHandler={table.onPageSizeChangeHandler}
        />
      )}

      {/* Quick Drawer Slide-over */}
      <CandidateQuickDrawer
        selectedApp={table.selectedApp}
        currentApp={drawer.currentApp}
        onClose={() => table.setSelectedApp(null)}
        onViewInPipeline={onViewInPipeline}
        selectedJobTitle={drawer.selectedJobTitle}
        selectedJobTypeLabel={drawer.selectedJobTypeLabel}
        drawerTab={drawer.drawerTab}
        onTabChange={drawer.setDrawerTab}
        allScheduledInterviews={drawer.allScheduledInterviews}
        drawerCandidateDocuments={drawer.drawerCandidateDocuments}
        notesCount={drawer.notesCount}
        onScheduleInterview={(intv) => {
          table.setEditingInterview(intv || null);
          table.setIsScheduleModalOpen(true);
        }}
        onCancelInterview={drawer.handleCancelInterview}
        onPreviewDoc={(doc) => drawer.setDrawerPreviewDoc(doc)}
        onDownloadDoc={drawer.handleDownloadDoc}
        onOpenSendEmail={() => table.setIsSendEmailOpen(true)}
        onStageChange={drawer.handleStageChange}
        isStageUpdatePending={drawer.isStageUpdatePending}
        onOpenDeleteModal={(app) => table.setDeleteModalApp(app)}
        isDeleting={table.isDeleting}
        canEdit={canEdit}
      />

      {/* Document Preview Modal */}
      <DocumentPreviewModal
        isOpen={!!drawer.drawerPreviewDoc}
        onClose={() => drawer.setDrawerPreviewDoc(null)}
        document={drawer.drawerPreviewDoc}
        appId={drawer.currentApp?.id}
        onDownload={drawer.handleDownloadDoc}
      />

      {/* Delete Application Modal */}
      {table.deleteModalApp && (
        <DeleteApplicationModal
          isOpen={true}
          onClose={() => table.setDeleteModalApp(null)}
          onConfirm={table.handleConfirmDelete}
          candidateName={getCandidateDisplayName(table.deleteModalApp)}
          jobTitle={
            table.deleteModalApp.jobId &&
            table.jobMap.get(table.deleteModalApp.jobId)
              ? table.jobMap.get(table.deleteModalApp.jobId)!.title
              : t("applications.applyingForPosition")
          }
          isDeleting={table.isDeleting}
        />
      )}

      {/* Reject Application Confirmation Modal */}
      {drawer.pendingRejectApp && (
        <RejectApplicationModal
          isOpen={!!drawer.pendingRejectApp}
          onClose={() => drawer.setPendingRejectApp(null)}
          onConfirm={drawer.handleConfirmReject}
          candidateName={getCandidateDisplayName(drawer.pendingRejectApp)}
          candidateEmail={normalizeEmailAddress(
            drawer.pendingRejectApp.candidateEmail,
          )}
          jobTitle={
            table.jobMap.get(drawer.pendingRejectApp.jobId)?.title ||
            drawer.selectedJobTitle ||
            ""
          }
          isSubmitting={drawer.isStageUpdatePending}
        />
      )}

      {/* Offer Application Confirmation Modal */}
      {drawer.pendingOfferApp && (
        <OfferApplicationModal
          isOpen={!!drawer.pendingOfferApp}
          onClose={() => drawer.setPendingOfferApp(null)}
          onConfirm={drawer.handleConfirmOffer}
          candidateName={getCandidateDisplayName(drawer.pendingOfferApp)}
          candidateEmail={normalizeEmailAddress(
            drawer.pendingOfferApp.candidateEmail,
          )}
          jobTitle={
            table.jobMap.get(drawer.pendingOfferApp.jobId)?.title ||
            drawer.selectedJobTitle ||
            ""
          }
          isSubmitting={drawer.isStageUpdatePending}
        />
      )}

      {/* Schedule Interview Modal */}
      {drawer.currentApp && (
        <ScheduleInterviewModal
          isOpen={table.isScheduleModalOpen}
          onClose={() => {
            table.setIsScheduleModalOpen(false);
            table.setEditingInterview(null);
          }}
          jobs={jobs}
          applications={table.baseApplications}
          selectedJobId={drawer.currentApp.jobId || undefined}
          selectedApplicationId={drawer.currentApp.id}
          editingInterview={table.editingInterview}
          onInterviewScheduled={() => {
            table.setSelectedApp((prev) =>
              prev ? { ...prev, stage: "INTERVIEW" } : null,
            );
          }}
        />
      )}

      {/* Send Email Modal */}
      {drawer.currentApp && (
        <SendEmailModal
          isOpen={table.isSendEmailOpen}
          onClose={() => table.setIsSendEmailOpen(false)}
          applicationId={drawer.currentApp.id}
          candidate={{
            id: drawer.currentApp.candidateId,
            name: getCandidateDisplayName(drawer.currentApp),
            email: normalizeEmailAddress(
              drawer.currentApp.candidateEmail ??
                drawer.currentApp.candidate?.email,
            ),
            phone:
              drawer.currentApp.candidatePhone ??
              drawer.currentApp.candidate?.phone,
          }}
          jobTitle={drawer.selectedJob?.title || drawer.selectedJobTitle}
          organizationName={user?.organization?.name || BRAND_CONFIG.name}
          interviewDetails={resolveLatestInterviewDetails(drawer.currentApp)}
        />
      )}

      {/* Applications Filter Drawer */}
      <ApplicationsFilterDrawer
        isOpen={table.isFilterOpen}
        onClose={() => table.setIsFilterOpen(false)}
        jobs={jobs}
        fixedJobId={fixedJobId}
        currentJobFilter={table.currentJobFilter}
        onJobFilterChange={table.setJobFilter}
        scoreFilter={table.scoreFilter}
        onScoreFilterChange={table.setScoreFilter}
        sortField={table.sortField}
        onSortFieldChange={table.setSortField}
        sortDirection={table.sortDirection}
        onSortDirectionChange={table.setSortDirection}
        onResetFilters={table.handleResetFilters}
      />
    </div>
  );
}
