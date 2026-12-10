import { useState } from "react";
import { SOFT_DELETE_RECOVERY_DAYS } from "@haihire/shared";
import { useRouter } from "next/navigation";
import { toast } from "@/lib/toast";
import { LoadingSpinner, StatusState } from "@/components/shared";
import { CandidateTimeline } from "@/components/timeline/candidate-timeline";
import { useI18n } from "@/i18n";
import { useHasPermission } from "@/hooks/use-has-permission";
import { getApiErrorMessage } from "@/lib/api-error";
import {
  useCandidateDuplicateCheck,
  useDeleteCandidateMutation,
  useDeleteInterviewMutation,
} from "@/hooks/use-queries";
import { normalizeDateForInput } from "@/lib/utils";
import { CandidateDuplicateAlert } from "@/components/candidates/candidate-duplicate-alert";
import type { ScheduledInterviewInfo } from "@/lib/interviews";
import type { Application } from "@/types";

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
  const canViewCandidates = useHasPermission("candidate:view");

  const state = useCandidateDetailState();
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
  const deleteInterviewMutation = useDeleteInterviewMutation();

  const [isDeletingCandidate, setIsDeletingCandidate] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [applyModalOpen, setApplyModalOpen] = useState(false);
  const [scheduleInterviewApp, setScheduleInterviewApp] =
    useState<Application | null>(null);
  const [editingInterview, setEditingInterview] =
    useState<ScheduledInterviewInfo | null>(null);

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

  const handleCancelInterview = async (
    targetApp: Application,
    interviewOrId?: ScheduledInterviewInfo | string,
  ) => {
    try {
      let targetId: string | undefined;
      if (typeof interviewOrId === "string") {
        targetId = interviewOrId;
      } else if (
        interviewOrId &&
        typeof interviewOrId === "object" &&
        "id" in interviewOrId &&
        typeof interviewOrId.id === "string"
      ) {
        targetId = interviewOrId.id;
      } else {
        targetId = targetApp.interviews && targetApp.interviews[0]?.id;
      }

      if (targetId && typeof targetId === "string") {
        await deleteInterviewMutation.mutateAsync(targetId);
        toast.success(
          t("interviews.deleteSuccessToast", {
            days: SOFT_DELETE_RECOVERY_DAYS,
          }),
        );
      }
    } catch (err) {
      console.error("Failed to cancel interview:", err);
      toast.error(getApiErrorMessage(err, t));
      throw err;
    }
  };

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
    <div className="flex-1 w-full p-4 sm:p-6 space-y-4">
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

      <CandidateDuplicateAlert result={duplicateCheck} mode="detail" />

      {/* Card 2: Tabs (Applications / Documents / Notes) */}
      <div className="rounded-xl border border-border bg-card text-card-foreground p-5 sm:p-6 shadow-xs space-y-4">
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
            <CandidateApplicationsTab
              jobs={state.jobs}
              stageFilter={state.stageFilter}
              setStageFilter={state.setStageFilter}
              filteredCandidateApps={state.filteredCandidateApps}
              totalApplicationsCount={state.candidateApps.length}
              onOpenApplyModal={() => setApplyModalOpen(true)}
              onScheduleInterview={(app, intv) => {
                setScheduleInterviewApp(app);
                setEditingInterview(intv);
              }}
              onCancelInterview={handleCancelInterview}
            />
          </div>
        )}

        {state.activeTab === "documents" && (
          <div
            role="tabpanel"
            id="candidate-detail-panel-documents"
            aria-labelledby="candidate-detail-tab-documents"
          >
            <CandidateDocumentsTab
              documents={state.candidateDocuments}
              isUploadingDoc={docActions.isUploadingDoc}
              docInputRef={docActions.docInputRef}
              onDocumentUpload={docActions.handleDocumentUpload}
              onPreviewDoc={(doc) => docActions.setPreviewDoc(doc)}
              onDownloadDoc={docActions.handleDownloadDoc}
              onDeleteDoc={(doc) => docActions.setDocToDelete(doc)}
            />
          </div>
        )}

        <div
          role="tabpanel"
          id="candidate-detail-panel-notes"
          aria-labelledby="candidate-detail-tab-notes"
          hidden={state.activeTab !== "notes"}
        >
          <CandidateNotesStream
            candidateId={state.candidate?.id || state.candidateIdStr || ""}
            showHeader={false}
          />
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
              embedded
            />
          </div>
        )}
      </div>

      <CandidateDetailModals
        candidate={state.candidate}
        candidateName={state.candidateName}
        jobs={state.jobs}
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
        scheduleInterviewApp={scheduleInterviewApp}
        setScheduleInterviewApp={setScheduleInterviewApp}
        editingInterview={editingInterview}
        setEditingInterview={setEditingInterview}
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
