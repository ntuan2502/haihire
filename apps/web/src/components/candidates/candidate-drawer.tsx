"use client";

import { SlideOver } from "@/components/shared";
import { DeleteDocumentModal } from "@/components/candidates/delete-document-modal";
import { DocumentPreviewModal } from "@/components/applications/document-preview-modal";
import { CandidateDetailTabs } from "@/components/candidates/shared/candidate-detail-tabs";
import { CandidateTimeline } from "@/components/timeline/candidate-timeline";
import { CandidateNotesStream } from "./candidate-notes-stream";
import {
  CandidateDrawerHeader,
  CandidateDrawerDetails,
  CandidateDrawerApplicationsTab,
  CandidateDrawerDocumentsTab,
  useCandidateDrawerState,
} from "./drawer";
import type { CandidateItem } from "@/lib/utils";
import type { ScheduledInterviewInfo } from "@/lib/interviews";
import type { Application, Job } from "@/types";
import { useI18n } from "@/i18n";

export interface CandidateDrawerProps {
  candidate: CandidateItem | null;
  onClose: () => void;
  jobs: Job[];
  canEdit: boolean;
  onApplyToJob: (candidate: CandidateItem) => void;
  onScheduleInterview: (
    app: Application,
    interview?: ScheduledInterviewInfo | null,
  ) => void;
}

export function CandidateDrawer({
  candidate,
  onClose,
  jobs,
  canEdit: _canEdit,
  onApplyToJob,
  onScheduleInterview,
}: CandidateDrawerProps) {
  const { t } = useI18n();

  const {
    drawerTab,
    setDrawerTab,
    drawerStageFilter,
    setDrawerStageFilter,
    drawerPreviewDoc,
    setDrawerPreviewDoc,
    drawerDocToDelete,
    setDrawerDocToDelete,
    isUploadingDrawerDoc,
    isDeletingDoc,
    selectedCandidateDetails,
    selectedCandidateApps,
    filteredDrawerApps,
    drawerCandidateDocuments,
    drawerNotesCount,
    handleDownloadDoc,
    handleUploadDoc,
    handleConfirmDeleteDrawerDoc,
    handleCancelInterview,
  } = useCandidateDrawerState({ candidate });

  if (!candidate) return null;

  return (
    <>
      <SlideOver
        isOpen={!!candidate}
        onClose={onClose}
        size="2xl"
        ariaLabel={candidate.name || t("candidates.candidateDetail")}
      >
        <CandidateDrawerHeader candidateId={candidate.id} onClose={onClose} />

        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-4">
          <CandidateDrawerDetails
            candidate={candidate}
            details={selectedCandidateDetails}
          />

          {/* Card 3: Tabs */}
          <div className="rounded-xl border border-border bg-card text-card-foreground p-5 sm:p-6 shadow-xs space-y-4">
            <CandidateDetailTabs
              activeTab={drawerTab}
              onSelectTab={setDrawerTab}
              applicationsCount={selectedCandidateApps.length}
              documentsCount={drawerCandidateDocuments.length}
              notesCount={drawerNotesCount}
              idPrefix="candidate-drawer"
            />

            {/* Applications Tab */}
            {drawerTab === "applications" && (
              <div
                role="tabpanel"
                id="candidate-drawer-panel-applications"
                aria-labelledby="candidate-drawer-tab-applications"
              >
                <CandidateDrawerApplicationsTab
                  candidate={candidate}
                  jobs={jobs}
                  stageFilter={drawerStageFilter}
                  onStageFilterChange={setDrawerStageFilter}
                  applications={filteredDrawerApps}
                  totalApplicationsCount={selectedCandidateApps.length}
                  onApplyToJob={onApplyToJob}
                  onScheduleInterview={onScheduleInterview}
                  onCancelInterview={handleCancelInterview}
                />
              </div>
            )}

            {/* Documents Tab */}
            {drawerTab === "documents" && (
              <div
                role="tabpanel"
                id="candidate-drawer-panel-documents"
                aria-labelledby="candidate-drawer-tab-documents"
              >
                <CandidateDrawerDocumentsTab
                  documents={drawerCandidateDocuments}
                  onPreviewDoc={setDrawerPreviewDoc}
                  onDownloadDoc={handleDownloadDoc}
                  onDeleteDoc={setDrawerDocToDelete}
                  onUploadDoc={handleUploadDoc}
                  isUploading={isUploadingDrawerDoc}
                />
              </div>
            )}

            {/* Notes Tab (kept mounted to preserve in-progress composer draft) */}
            <div
              role="tabpanel"
              id="candidate-drawer-panel-notes"
              aria-labelledby="candidate-drawer-tab-notes"
              hidden={drawerTab !== "notes"}
            >
              <CandidateNotesStream
                key={candidate.id}
                candidateId={candidate.id}
                compact
                showHeader={false}
              />
            </div>

            {/* Timeline Tab */}
            {drawerTab === "timeline" && (
              <div
                role="tabpanel"
                id="candidate-drawer-panel-timeline"
                aria-labelledby="candidate-drawer-tab-timeline"
              >
                <CandidateTimeline
                  candidateId={candidate.id}
                  candidateName={selectedCandidateDetails.displayName}
                  candidateEmail={candidate.email}
                  embedded
                />
              </div>
            )}
          </div>
        </div>
      </SlideOver>

      <DeleteDocumentModal
        isOpen={!!drawerDocToDelete}
        onClose={() => setDrawerDocToDelete(null)}
        onConfirm={handleConfirmDeleteDrawerDoc}
        documentName={drawerDocToDelete?.name}
        isLoading={isDeletingDoc}
      />

      <DocumentPreviewModal
        isOpen={Boolean(drawerPreviewDoc)}
        onClose={() => setDrawerPreviewDoc(null)}
        document={drawerPreviewDoc}
        candidateId={candidate.id}
        onDownload={handleDownloadDoc}
      />
    </>
  );
}
