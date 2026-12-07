import { DocumentPreviewModal } from "@/components/applications/document-preview-modal";
import { DeleteApplicationModal } from "@/components/applications/delete-application-modal";
import {
  RejectApplicationModal,
  type RejectApplicationConfirmPayload,
} from "@/components/applications/reject-application-modal";
import {
  OfferApplicationModal,
  type OfferApplicationConfirmPayload,
} from "@/components/applications/offer-application-modal";
import { ScheduleInterviewModal } from "@/components/interviews/schedule-interview-modal";
import { SendEmailModal } from "@/components/email/send-email-modal";
import { useAuth } from "@/context/auth-context";
import { BRAND_CONFIG } from "@haihire/shared";
import { normalizeEmailAddress } from "@/lib/utils";
import type { Application, CandidateDocument, Job } from "@/types";
import {
  resolveLatestInterviewDetails,
  type ScheduledInterviewInfo,
} from "@/lib/interviews";

interface ApplicationDetailModalsProps {
  app: Application | null | undefined;
  jobs: Job[];
  job?: Job;
  candidateName: string;
  candidateEmail: string;
  candidatePhone?: string;
  jobTitle: string;
  previewDoc: CandidateDocument | null;
  onClosePreviewDoc: () => void;
  onDownloadDoc: (url: string, filename?: string, targetAppId?: string) => void;
  isDeleteModalOpen: boolean;
  onCloseDeleteModal: () => void;
  onConfirmDelete: () => void;
  isDeleting: boolean;
  isRejectModalOpen: boolean;
  onCloseRejectModal: () => void;
  onConfirmReject: (payload: RejectApplicationConfirmPayload) => Promise<void>;
  isOfferModalOpen?: boolean;
  onCloseOfferModal?: () => void;
  onConfirmOffer?: (payload: OfferApplicationConfirmPayload) => Promise<void>;
  isUpdatingStage: boolean;
  scheduleModalOpen: boolean;
  onCloseScheduleModal: () => void;
  editingInterview: ScheduledInterviewInfo | null;
  isSendEmailOpen: boolean;
  onCloseSendEmailModal: () => void;
}

export function ApplicationDetailModals({
  app,
  jobs,
  candidateName,
  candidateEmail,
  candidatePhone,
  jobTitle,
  previewDoc,
  onClosePreviewDoc,
  onDownloadDoc,
  isDeleteModalOpen,
  onCloseDeleteModal,
  onConfirmDelete,
  isDeleting,
  isRejectModalOpen,
  onCloseRejectModal,
  onConfirmReject,
  isOfferModalOpen = false,
  onCloseOfferModal,
  onConfirmOffer,
  isUpdatingStage,
  scheduleModalOpen,
  onCloseScheduleModal,
  editingInterview,
  isSendEmailOpen,
  onCloseSendEmailModal,
}: ApplicationDetailModalsProps) {
  const { user } = useAuth();

  return (
    <>
      {/* Document Preview Modal matching Screenshot 2 */}
      <DocumentPreviewModal
        isOpen={!!previewDoc}
        onClose={onClosePreviewDoc}
        document={previewDoc}
        appId={app?.id}
        onDownload={onDownloadDoc}
      />

      {/* Delete Application Confirmation Modal */}
      {app && (
        <DeleteApplicationModal
          isOpen={isDeleteModalOpen}
          onClose={onCloseDeleteModal}
          onConfirm={onConfirmDelete}
          candidateName={candidateName}
          jobTitle={jobTitle}
          isDeleting={isDeleting}
        />
      )}

      {/* Reject Application Confirmation Modal */}
      {app && (
        <RejectApplicationModal
          isOpen={isRejectModalOpen}
          onClose={onCloseRejectModal}
          onConfirm={onConfirmReject}
          candidateName={candidateName}
          candidateEmail={normalizeEmailAddress(candidateEmail)}
          jobTitle={jobTitle}
          isSubmitting={isUpdatingStage}
        />
      )}

      {/* Offer Application Confirmation Modal */}
      {app && onCloseOfferModal && onConfirmOffer && (
        <OfferApplicationModal
          isOpen={isOfferModalOpen}
          onClose={onCloseOfferModal}
          onConfirm={onConfirmOffer}
          candidateName={candidateName}
          candidateEmail={normalizeEmailAddress(candidateEmail)}
          jobTitle={jobTitle}
          isSubmitting={isUpdatingStage}
        />
      )}

      {/* Schedule Interview Modal */}
      {app && (
        <ScheduleInterviewModal
          isOpen={scheduleModalOpen}
          onClose={onCloseScheduleModal}
          jobs={jobs}
          applications={app ? [app] : []}
          selectedJobId={app.jobId || undefined}
          selectedApplicationId={app.id}
          editingInterview={editingInterview}
        />
      )}

      {/* Send Email Modal */}
      {app && (
        <SendEmailModal
          isOpen={isSendEmailOpen}
          onClose={onCloseSendEmailModal}
          applicationId={app.id}
          candidate={{
            id: app.candidateId,
            name: candidateName,
            email: normalizeEmailAddress(candidateEmail),
            phone: candidatePhone,
          }}
          jobTitle={jobTitle}
          organizationName={user?.organization?.name || BRAND_CONFIG.name}
          interviewDetails={resolveLatestInterviewDetails(app)}
        />
      )}
    </>
  );
}
