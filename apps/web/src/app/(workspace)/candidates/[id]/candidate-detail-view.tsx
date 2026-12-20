import { useState } from "react";
import { Briefcase, FileText, MessageSquare, Plus, Upload } from "lucide-react";
import { SOFT_DELETE_RECOVERY_DAYS } from "@haihire/shared";
import { useRouter } from "next/navigation";
import { toast } from "@/lib/toast";
import { AppButton, LoadingSpinner, StatusState } from "@/components/shared";
import { ApplicationSectionCard } from "@/components/applications/detail";
import { CandidateTimeline } from "@/components/timeline/candidate-timeline";
import { useI18n } from "@/i18n";
import { useHasPermission } from "@/hooks/use-has-permission";
import { getApiErrorMessage } from "@/lib/api-error";
import {
  useCandidateDuplicateCheck,
  useDeleteCandidateMutation,
} from "@/hooks/use-queries";
import { normalizeDateForInput } from "@/lib/utils";
import { CandidateDuplicateAlert } from "@/components/candidates/candidate-duplicate-alert";

import { useCandidateDetailState } from "./hooks/use-candidate-detail-state";
import { useCandidateDocumentActions } from "./hooks/use-candidate-document-actions";
import { CandidateDetailHeader } from "./sections/candidate-detail-header";
import { CandidateApplicationsTab } from "./sections/candidate-applications-tab";
import { CandidateDocumentsTab } from "./sections/candidate-documents-tab";
import { DocumentPreviewModal } from "@/components/applications/document-preview-modal";
import { CandidateDetailTabs } from "@/components/candidates/shared/candidate-detail-tabs";
import { CandidateNotesStream } from "@/components/candidates/candidate-notes-stream";
import { CandidateDetailModals } from "./modals/candidate-detail-modals";

export function CandidateDetailView() {
  const router = useRouter();
  const { t } = useI18n();
  const canCreateApplication = useHasPermission("application:create");
  const canUploadDoc = useHasPermission("candidate:document_upload");

  const state = useCandidateDetailState();
  const canViewCandidates = state.canViewCandidates;
  const { data: duplicateCheck } = useCandidateDuplicateCheck({
    phone: state.candidate?.phone || undefined,
    firstName: state.candidate?.firstName || undefined,
    lastName: state.candidate?.lastName || undefined,
    dateOfBirth: state.candidate?.dateOfBirth
      ? normalizeDateForInput(state.candidate.dateOfBirth)
      : undefined,
    excludeId: state.candidate?.id,
    enabled: Boolean(state.candidate?.id),
  });
  const docActions = useCandidateDocumentActions({
    candidate: state.candidate,
  });

  const deleteCandidateMutation = useDeleteCandidateMutation();

  const [isDeletingCandidate, setIsDeletingCandidate] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [applyModalOpen, setApplyModalOpen] = useState(false);

  const handleConfirmDeleteCandidate = async () => {
    if (!state.candidate) return;
    try {
      setIsDeletingCandidate(true);
      await deleteCandidateMutation.mutateAsync(state.candidate.id);
      toast.success(
        t("candidates.deleteSuccessToast", {
          days: SOFT_DELETE_RECOVERY_DAYS,
        }),
      );
      setIsDeleteModalOpen(false);
      router.push("/candidates");
    } catch (err) {
      console.error("Failed to delete candidate:", err);
      toast.error(getApiErrorMessage(err, t));
    } finally {
      setIsDeletingCandidate(false);
    }
  };

  if (state.permLoading) {
    return <LoadingSpinner />;
  }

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

  if (state.loading) {
    return <LoadingSpinner />;
  }

  if ((!state.isCandidateIdValid || !state.candidate) && !state.loading) {
    return (
      <div className="flex-1 flex flex-col">
        <StatusState
          status="404"
          variant="page"
          title={t("candidates.noCandidatesFound")}
          description={t(
            !state.isCandidateIdValid
              ? "candidates.invalidCandidateId"
              : "candidates.candidateNotFound",
          )}
          actionLabel={`${t("common.back")}: ${t("candidates.title")}`}
          actionHref="/candidates"
          actionVariant="outline"
        />
      </div>
    );
  }

  return (
    <div className="flex-1 w-full p-4 sm:p-6">
      <div className="grid grid-cols-1 xl:grid-cols-[320px_minmax(0,1fr)] 2xl:grid-cols-[380px_minmax(0,1fr)] gap-5 items-start">
        <aside className="xl:sticky xl:top-20 space-y-4">
          <CandidateDetailHeader
            candidateId={state.candidate?.id || state.candidateIdStr || ""}
            candidateName={state.candidateName}
            candidateEmail={state.candidateEmail}
            candidatePhone={state.candidatePhone}
            firstName={state.parsedNotes.firstName}
            lastName={state.parsedNotes.lastName}
            gender={state.gender}
            dob={state.dob}
            candidateCreated={state.candidateCreated}
            candidateUpdated={state.candidateUpdated}
            canEdit={state.canEdit}
            isDeleting={isDeletingCandidate}
            onOpenDeleteModal={() => setIsDeleteModalOpen(true)}
          />
        </aside>

        <div className="min-w-0 space-y-4">
          <CandidateDuplicateAlert result={duplicateCheck} mode="detail" />

          {/* Navigation Tabs */}
          <CandidateDetailTabs
            activeTab={state.activeTab}
            onSelectTab={state.setActiveTab}
            applicationsCount={state.candidateApps.length}
            documentsCount={state.candidateDocuments.length}
            notesCount={state.notesCount}
            idPrefix="candidate-detail"
          />

          {state.activeTab === "applications" && (
            <div
              role="tabpanel"
              id="candidate-detail-panel-applications"
              aria-labelledby="candidate-detail-tab-applications"
            >
              <ApplicationSectionCard
                icon={Briefcase}
                title={t("candidates.applicationsTab")}
                headerActions={
                  canCreateApplication ? (
                    <AppButton
                      type="button"
                      variant="outline"
                      icon={Plus}
                      responsiveIconOnly
                      onClick={() => setApplyModalOpen(true)}
                      className="shrink-0 whitespace-nowrap"
                    >
                      {t("candidates.applyToJob")}
                    </AppButton>
                  ) : undefined
                }
              >
                <CandidateApplicationsTab
                  jobs={state.jobs}
                  stageFilter={state.stageFilter}
                  setStageFilter={state.setStageFilter}
                  filteredCandidateApps={state.filteredCandidateApps}
                  totalApplicationsCount={state.candidateApps.length}
                  onOpenApplyModal={() => setApplyModalOpen(true)}
                  hideApplyButton
                />
              </ApplicationSectionCard>
            </div>
          )}

          {state.activeTab === "documents" && (
            <div
              role="tabpanel"
              id="candidate-detail-panel-documents"
              aria-labelledby="candidate-detail-tab-documents"
            >
              <ApplicationSectionCard
                icon={FileText}
                title={t("candidates.documentsTab")}
                headerActions={
                  canUploadDoc ? (
                    <AppButton
                      type="button"
                      variant="outline"
                      icon={Upload}
                      responsiveIconOnly
                      pending={docActions.isUploadingDoc}
                      onClick={() => docActions.docInputRef.current?.click()}
                      aria-label={t("candidates.uploadDoc")}
                      title={t("candidates.uploadDoc")}
                      className="shrink-0 whitespace-nowrap"
                    >
                      {t("candidates.uploadDoc")}
                    </AppButton>
                  ) : undefined
                }
              >
                <CandidateDocumentsTab
                  documents={state.candidateDocuments}
                  isUploadingDoc={docActions.isUploadingDoc}
                  docInputRef={docActions.docInputRef}
                  onDocumentUpload={docActions.handleDocumentUpload}
                  onPreviewDoc={(doc) => docActions.setPreviewDoc(doc)}
                  onDownloadDoc={docActions.handleDownloadDoc}
                  onDeleteDoc={(doc) => docActions.setDocToDelete(doc)}
                  hideUploadButton
                />
              </ApplicationSectionCard>
            </div>
          )}

          <div
            role="tabpanel"
            id="candidate-detail-panel-notes"
            aria-labelledby="candidate-detail-tab-notes"
            hidden={state.activeTab !== "notes"}
          >
            <ApplicationSectionCard
              icon={MessageSquare}
              title={t("candidates.notes")}
              keepMounted
            >
              <CandidateNotesStream
                candidateId={state.candidate?.id || state.candidateIdStr || ""}
                showHeader={false}
              />
            </ApplicationSectionCard>
          </div>

          {state.activeTab === "timeline" && (
            <div
              role="tabpanel"
              id="candidate-detail-panel-timeline"
              aria-labelledby="candidate-detail-tab-timeline"
            >
              <CandidateTimeline
                candidateId={state.candidate?.id || state.candidateIdStr}
                candidateName={state.candidateName}
                candidateEmail={state.candidateEmail}
                collapsible={false}
              />
            </div>
          )}
        </div>
      </div>

      <CandidateDetailModals
        candidate={state.candidate}
        candidateName={state.candidateName}
        candidateApps={state.candidateApps}
        applyModalOpen={applyModalOpen}
        setApplyModalOpen={setApplyModalOpen}
        isDeleteModalOpen={isDeleteModalOpen}
        setIsDeleteModalOpen={setIsDeleteModalOpen}
        isDeletingCandidate={isDeletingCandidate}
        onConfirmDeleteCandidate={handleConfirmDeleteCandidate}
        docToDelete={docActions.docToDelete}
        setDocToDelete={docActions.setDocToDelete}
        isDeletingDoc={docActions.isDeletingDoc}
        onConfirmDeleteDoc={docActions.handleConfirmDeleteDoc}
      />

      <DocumentPreviewModal
        isOpen={Boolean(docActions.previewDoc)}
        onClose={() => docActions.setPreviewDoc(null)}
        document={docActions.previewDoc}
        candidateId={state.candidate?.id || state.candidateIdStr}
        onDownload={docActions.handleDownloadDoc}
      />
    </div>
  );
}
