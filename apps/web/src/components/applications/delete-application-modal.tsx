"use client";

import { SOFT_DELETE_RECOVERY_DAYS } from "@haihire/shared";
import { ConfirmDestructiveModal } from "@/components/shared";
import { useI18n } from "@/i18n";

export interface DeleteApplicationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void> | void;
  candidateName: string;
  jobTitle: string;
  isDeleting?: boolean;
}

export function DeleteApplicationModal({
  isOpen,
  onClose,
  onConfirm,
  candidateName,
  jobTitle,
  isDeleting = false,
}: DeleteApplicationModalProps) {
  const { t } = useI18n();

  return (
    <ConfirmDestructiveModal
      isOpen={isOpen}
      onClose={onClose}
      onConfirm={onConfirm}
      title={t("applications.deleteApplicationHeading")}
      description={
        <span className="break-words">
          <strong className="font-semibold text-foreground">
            {candidateName}
          </strong>{" "}
          —{" "}
          <strong className="font-semibold text-foreground">{jobTitle}</strong>
        </span>
      }
      notice={t("applications.deleteApplicationWarning", {
        days: SOFT_DELETE_RECOVERY_DAYS,
      })}
      confirmMatchText={candidateName}
      confirmButtonLabel={t("applications.deleteApplication")}
      cancelButtonLabel={t("common.cancel")}
      isLoading={isDeleting}
      variant="danger"
    />
  );
}
