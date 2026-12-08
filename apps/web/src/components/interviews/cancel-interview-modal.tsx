"use client";

import { SOFT_DELETE_RECOVERY_DAYS } from "@haihire/shared";
import { ConfirmDestructiveModal } from "@/components/shared";
import { InterviewSummaryBanner } from "@/components/interviews/shared";
import { type ScheduledInterviewInfo } from "@/lib/interviews";
import { useI18n } from "@/i18n";

export interface CancelInterviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void> | void;
  candidateName?: string;
  interview?: ScheduledInterviewInfo | null;
  jobTitle?: string | null;
  isCancelling?: boolean;
}

export function CancelInterviewModal({
  isOpen,
  onClose,
  onConfirm,
  candidateName,
  interview,
  jobTitle,
  isCancelling = false,
}: CancelInterviewModalProps) {
  const { t } = useI18n();
  const loading = isCancelling;

  return (
    <ConfirmDestructiveModal
      isOpen={isOpen}
      onClose={onClose}
      onConfirm={onConfirm}
      title={t("interviews.cancelInterviewTitle")}
      description={
        candidateName ? (
          <span>
            {t("interviews.cancelInterviewWarning", {
              days: SOFT_DELETE_RECOVERY_DAYS,
            })}{" "}
            <strong className="font-semibold text-foreground">
              ({candidateName})
            </strong>
          </span>
        ) : (
          t("interviews.cancelInterviewWarning", {
            days: SOFT_DELETE_RECOVERY_DAYS,
          })
        )
      }
      notice={
        interview ? (
          <InterviewSummaryBanner
            interview={interview}
            jobTitle={jobTitle}
            variant="embedded"
          />
        ) : undefined
      }
      confirmMatchText={t("common.deleteConfirmWord")}
      confirmButtonLabel={t("interviews.cancelThisSchedule")}
      cancelButtonLabel={t("common.cancel")}
      isLoading={loading}
      variant="danger"
    />
  );
}
