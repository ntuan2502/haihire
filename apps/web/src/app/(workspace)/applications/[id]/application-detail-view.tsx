import { useRouter } from "next/navigation";
import { LoadingSpinner, StatusState } from "@/components/shared";
import { ArrowLeft } from "lucide-react";
import { useI18n } from "@/i18n";

import { useApplicationDetailState } from "./hooks/use-application-detail-state";
import { useApplicationStageActions } from "./hooks/use-application-stage-actions";
import {
  ApplicationDetailHeader,
  ApplicationDetailTabs,
  ApplicationDetailTabContent,
} from "@/components/applications/detail";
import { ApplicationDetailModals } from "./modals/application-detail-modals";
import { getApplicationFormEntriesCount } from "@/components/applications/application-form-card";

export function ApplicationDetailView() {
  const router = useRouter();
  const { t } = useI18n();

  const state = useApplicationDetailState();
  const actions = useApplicationStageActions({
    app: state.app,
    appIdStr: state.appIdStr,
    setIsDeleteModalOpen: state.setIsDeleteModalOpen,
  });

  if (state.permLoading || state.loading) {
    return <LoadingSpinner />;
  }

  if (!state.canViewApplications || state.isForbiddenError) {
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

  if (!state.isAppIdValid || !state.app) {
    return (
      <div className="flex-1 flex flex-col">
        <StatusState
          status="404"
          variant="page"
          title={t("applications.applicationNotFound")}
          description={
            !state.isAppIdValid
              ? t("applications.invalidAppId")
              : t("applications.appNotFoundDesc")
          }
          actionLabel={t("applications.backToApplications")}
          onAction={() => router.push("/applications")}
          actionVariant="outline"
          actionIcon={ArrowLeft}
        />
      </div>
    );
  }

  return (
    <div className="flex-1 w-full p-4 sm:p-6 space-y-4">
      {/* Unified Candidate Header Card with Stage Action, Email CTA & Destructive Menu */}
      <ApplicationDetailHeader
        app={state.app}
        isUpdatingStage={actions.isUpdatingStage}
        isDeleting={actions.isDeleting}
        onSelectStage={actions.handleStageChange}
        onOpenDeleteModal={() => state.setIsDeleteModalOpen(true)}
        candidateName={state.candidateName}
        stage={state.app?.stage}
        rejectionReason={state.app?.rejectionReason}
        candidateEmail={state.candidateEmail}
        candidatePhone={state.candidatePhone}
        jobTitle={state.jobTitle}
        jobTypeLabel={state.jobTypeLabel}
        appliedDate={state.appliedDate}
        onOpenSendEmail={() => state.setIsSendEmailOpen(true)}
      />

      {/* Sub-Navigation Tabs */}
      <ApplicationDetailTabs
        activeTab={state.activeTab}
        onSelectTab={state.setActiveTab}
        formEntriesCount={getApplicationFormEntriesCount(state.app)}
        interviewsCount={state.app?.interviews?.length ?? 0}
        documentsCount={state.candidateDocuments.length}
        notesCount={state.notesCount}
      />

      {/* Active Tab Body Content */}
      <ApplicationDetailTabContent
        activeTab={state.activeTab}
        layout="two-column"
        app={state.app}
        canEdit={state.canEdit}
        candidateDocuments={state.candidateDocuments}
        candidateName={state.candidateName}
        candidateEmail={state.candidateEmail}
        onPreviewDoc={(doc) => state.setPreviewDoc(doc)}
        onDownloadDoc={actions.handleDownloadDoc}
        onScheduleInterview={(intv) => {
          state.setEditingInterview(intv || null);
          state.setScheduleModalOpen(true);
        }}
        onCancelInterview={actions.handleCancelInterview}
      />

      {/* Modals Orchestration */}
      <ApplicationDetailModals
        app={state.app}
        jobs={state.jobs}
        candidateName={state.candidateName}
        candidateEmail={state.candidateEmail}
        candidatePhone={state.candidatePhone}
        jobTitle={state.jobTitle}
        previewDoc={state.previewDoc}
        onClosePreviewDoc={() => state.setPreviewDoc(null)}
        onDownloadDoc={actions.handleDownloadDoc}
        isDeleteModalOpen={state.isDeleteModalOpen}
        onCloseDeleteModal={() => state.setIsDeleteModalOpen(false)}
        onConfirmDelete={actions.handleConfirmDelete}
        isDeleting={actions.isDeleting}
        isRejectModalOpen={actions.isRejectModalOpen}
        onCloseRejectModal={() => actions.setIsRejectModalOpen(false)}
        onConfirmReject={actions.handleConfirmReject}
        isOfferModalOpen={actions.isOfferModalOpen}
        onCloseOfferModal={() => actions.setIsOfferModalOpen(false)}
        onConfirmOffer={actions.handleConfirmOffer}
        isUpdatingStage={actions.isUpdatingStage}
        scheduleModalOpen={state.scheduleModalOpen}
        onCloseScheduleModal={() => {
          state.setScheduleModalOpen(false);
          state.setEditingInterview(null);
        }}
        editingInterview={state.editingInterview}
        isSendEmailOpen={state.isSendEmailOpen}
        onCloseSendEmailModal={() => state.setIsSendEmailOpen(false)}
      />
    </div>
  );
}
