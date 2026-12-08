"use client";

import {
  getEmailFlowTitle,
  type EmailFlowKey,
  type EmailTemplate,
} from "@/lib/email-templates";
import { useI18n } from "@/i18n";
import { ConfirmDestructiveModal } from "@/components/shared";
import { EmailPreviewModal } from "./email-preview-modal";
import {
  EmailTemplateCreateModal,
  type EmailTemplateCreatePayload,
} from "./email-template-create-modal";

export interface EmailTemplatesModalsProps {
  activeTemplate?: EmailTemplate;
  previewSubject: string;
  previewBody: string;
  senderName: string;
  senderEmail: string;
  isCreateModalOpen: boolean;
  onCloseCreateModal: () => void;
  onCreateTemplate: (payload: EmailTemplateCreatePayload) => Promise<void>;
  isCreating: boolean;
  isPreviewModalOpen: boolean;
  onClosePreviewModal: () => void;
  deleteTarget: EmailTemplate | null;
  deleteTargetFlows: readonly EmailFlowKey[];
  isDeleteModalOpen: boolean;
  onCloseDeleteModal: () => void;
  onConfirmDelete: () => void;
  isDeleting: boolean;
  isResetConfirmOpen: boolean;
  onCloseResetConfirm: () => void;
  onConfirmReset: () => void;
  pendingSwitchTemplate: EmailTemplate | null;
  onClosePendingSwitch: () => void;
  onConfirmPendingSwitch: (tpl: EmailTemplate) => void;
}

/**
 * Grouped modals and confirmations for the email templates workspace page.
 */
export function EmailTemplatesModals({
  activeTemplate,
  previewSubject,
  previewBody,
  senderName,
  senderEmail,
  isCreateModalOpen,
  onCloseCreateModal,
  onCreateTemplate,
  isCreating,
  isPreviewModalOpen,
  onClosePreviewModal,
  deleteTarget,
  deleteTargetFlows,
  isDeleteModalOpen,
  onCloseDeleteModal,
  onConfirmDelete,
  isDeleting,
  isResetConfirmOpen,
  onCloseResetConfirm,
  onConfirmReset,
  pendingSwitchTemplate,
  onClosePendingSwitch,
  onConfirmPendingSwitch,
}: EmailTemplatesModalsProps) {
  const { t } = useI18n();

  return (
    <>
      <EmailTemplateCreateModal
        isOpen={isCreateModalOpen}
        onClose={onCloseCreateModal}
        onSubmit={onCreateTemplate}
        isSubmitting={isCreating}
      />

      {activeTemplate && (
        <EmailPreviewModal
          isOpen={isPreviewModalOpen}
          onClose={onClosePreviewModal}
          subject={previewSubject}
          body={previewBody}
          senderName={senderName}
          senderEmail={senderEmail}
          templateName={activeTemplate.name}
        />
      )}

      <ConfirmDestructiveModal
        isOpen={isDeleteModalOpen}
        onClose={onCloseDeleteModal}
        onConfirm={onConfirmDelete}
        title={t("email.deleteConfirmTitle")}
        description={t("email.deleteConfirmDesc", {
          name: deleteTarget?.name ?? "",
        })}
        notice={
          deleteTargetFlows.length > 0
            ? t("email.deleteConfirmAssignedWarning", {
                flows: deleteTargetFlows
                  .map((fk) => getEmailFlowTitle(fk, t))
                  .join(", "),
              })
            : undefined
        }
        confirmButtonLabel={t("email.deleteBtn")}
        isLoading={isDeleting}
      />

      <ConfirmDestructiveModal
        isOpen={isResetConfirmOpen}
        onClose={onCloseResetConfirm}
        onConfirm={onConfirmReset}
        title={t("email.resetConfirmTitle")}
        description={t("email.resetConfirmDesc")}
        confirmButtonLabel={t("email.resetConfirmAction")}
        cancelButtonLabel={t("common.cancel")}
        variant="warning"
      />

      <ConfirmDestructiveModal
        isOpen={Boolean(pendingSwitchTemplate)}
        onClose={onClosePendingSwitch}
        onConfirm={() => {
          if (pendingSwitchTemplate) {
            onConfirmPendingSwitch(pendingSwitchTemplate);
          }
        }}
        title={t("email.discardDraftTitle")}
        description={t("email.discardDraftMessage", {
          name: activeTemplate?.name ?? "",
        })}
        confirmButtonLabel={t("email.discardDraftConfirm")}
        cancelButtonLabel={t("common.cancel")}
        variant="warning"
      />
    </>
  );
}
