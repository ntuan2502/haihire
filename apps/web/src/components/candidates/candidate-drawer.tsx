"use client";

import { useRef } from "react";
import { Briefcase, FileText, MessageSquare, Plus, Upload } from "lucide-react";
import { AppButton, SlideOver } from "@/components/shared";
import { useHasPermission } from "@/hooks/use-has-permission";
import { ApplicationSectionCard } from "@/components/applications/detail";
import { DeleteDocumentModal } from "@/components/candidates/delete-document-modal";
import { DocumentPreviewModal } from "@/components/applications/document-preview-modal";
import {
  CandidateDetailTabs,
  type CandidateDetailTab,
} from "@/components/candidates/shared/candidate-detail-tabs";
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
import type { Job } from "@/types";
import { useI18n } from "@/i18n";

export interface CandidateDrawerProps {
  candidate: CandidateItem | null;
  onClose: () => void;
  drawerTab?: CandidateDetailTab;
  onDrawerTabChange?: (tab: CandidateDetailTab) => void;
  jobs: Job[];
  canEdit: boolean;
  onApplyToJob: (candidate: CandidateItem) => void;
}

export function CandidateDrawer({
  candidate,
  onClose,
  drawerTab: propDrawerTab,
  onDrawerTabChange,
  jobs,
  canEdit: _canEdit,
  onApplyToJob,
}: CandidateDrawerProps) {
  const { t } = useI18n();
  const drawerDocInputRef = useRef<HTMLInputElement | null>(null);
  const canCreateApplication = useHasPermission("application:create");
  const canUploadDoc = useHasPermission("candidate:document_upload");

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
  } = useCandidateDrawerState({
    candidate,
    drawerTab: propDrawerTab,
    onDrawerTabChange,
  });

  if (!candidate) return null;

  return (
    <>
      <SlideOver
        isOpen={!!candidate}
        onClose={onClose}
        size="3xl"
        ariaLabel={candidate.name || t("candidates.candidateDetail")}
      >
        <CandidateDrawerHeader
          candidateId={candidate.id}
          drawerTab={drawerTab}
          onClose={onClose}
        />

        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-4">
          <CandidateDrawerDetails
            candidate={candidate}
            details={selectedCandidateDetails}
          />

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
              <ApplicationSectionCard
                icon={Briefcase}
                title={t("candidates.applicationsTab")}
                headerActions={
                  canCreateApplication ? (
                    <AppButton
                      type="button"
                      variant="outline"
                      size="sm"
                      icon={Plus}
                      responsiveIconOnly
                      onClick={() => onApplyToJob(candidate)}
                      className="shrink-0 whitespace-nowrap"
                    >
                      {t("candidates.applyToJob")}
                    </AppButton>
                  ) : undefined
                }
                collapsible
              >
                <CandidateDrawerApplicationsTab
                  candidate={candidate}
                  jobs={jobs}
                  stageFilter={drawerStageFilter}
                  onStageFilterChange={setDrawerStageFilter}
                  applications={filteredDrawerApps}
                  totalApplicationsCount={selectedCandidateApps.length}
                  onApplyToJob={onApplyToJob}
                  hideApplyButton
                />
              </ApplicationSectionCard>
            </div>
          )}

          {/* Documents Tab */}
          {drawerTab === "documents" && (
            <div
              role="tabpanel"
              id="candidate-drawer-panel-documents"
              aria-labelledby="candidate-drawer-tab-documents"
            >
              <ApplicationSectionCard
                icon={FileText}
                title={t("candidates.documentsTab")}
                headerActions={
                  canUploadDoc ? (
                    <AppButton
                      type="button"
                      variant="outline"
                      size="sm"
                      icon={Upload}
                      responsiveIconOnly
                      pending={isUploadingDrawerDoc}
                      onClick={() => drawerDocInputRef.current?.click()}
                      aria-label={t("candidates.uploadDoc")}
                      title={t("candidates.uploadDoc")}
                      className="shrink-0 whitespace-nowrap"
                    >
                      {t("candidates.uploadDoc")}
                    </AppButton>
                  ) : undefined
                }
                collapsible
              >
                <CandidateDrawerDocumentsTab
                  documents={drawerCandidateDocuments}
                  docInputRef={drawerDocInputRef}
                  onPreviewDoc={setDrawerPreviewDoc}
                  onDownloadDoc={handleDownloadDoc}
                  onDeleteDoc={setDrawerDocToDelete}
                  onUploadDoc={handleUploadDoc}
                  isUploading={isUploadingDrawerDoc}
                  hideUploadButton
                />
              </ApplicationSectionCard>
            </div>
          )}

          {/* Notes Tab (kept mounted to preserve in-progress composer draft) */}
          <div
            role="tabpanel"
            id="candidate-drawer-panel-notes"
            aria-labelledby="candidate-drawer-tab-notes"
            hidden={drawerTab !== "notes"}
          >
            <ApplicationSectionCard
              icon={MessageSquare}
              title={t("candidates.notes")}
              collapsible
              keepMounted
            >
              <CandidateNotesStream
                key={candidate.id}
                candidateId={candidate.id}
                compact
                showHeader={false}
              />
            </ApplicationSectionCard>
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
              />
            </div>
          )}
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
