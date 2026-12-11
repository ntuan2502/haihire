"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { UserX } from "lucide-react";
import { REJECTION_REASON_MAX_LENGTH } from "@haihire/shared";
import { Textarea } from "@/components/ui/textarea";
import { FieldFooter, FormModal } from "@/components/shared";
import { FlowEmailToggleField } from "@/components/email/flow-email-toggle-field";
import { useFlowTemplateSelection } from "@/components/email/flow-template-selector";
import { useI18n } from "@/i18n";
import { useHasPermission } from "@/hooks/use-has-permission";
import { normalizeEmailAddress } from "@/lib/utils";

export interface RejectApplicationConfirmPayload {
  rejectionReason?: string;
  sendRejectionEmail: boolean;
  emailTemplateId?: string;
}

export interface RejectApplicationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (payload: RejectApplicationConfirmPayload) => Promise<void> | void;
  candidateName: string;
  candidateEmail?: string | null;
  jobTitle: string;
  isSubmitting?: boolean;
}

/**
 * Confirmation modal shown before transitioning an application to REJECTED.
 * Prevents accidental Kanban drags from firing rejection emails automatically
 * and captures an optional rejection reason.
 */
export function RejectApplicationModal({
  isOpen,
  onClose,
  onConfirm,
  candidateName,
  candidateEmail,
  jobTitle,
  isSubmitting = false,
}: RejectApplicationModalProps) {
  const { t } = useI18n();
  const reasonId = useId();
  const templateSelectId = useId();
  const canSendEmail = useHasPermission("email:send");
  const { canViewEmail, activeTemplates, defaultTemplateId } =
    useFlowTemplateSelection("APPLICATION_REJECTED", isOpen && canSendEmail);

  const [rejectionReason, setRejectionReason] = useState("");
  const [sendRejectionEmail, setSendRejectionEmail] = useState(false);
  const [selectedTemplateId, setSelectedTemplateId] = useState("");
  const hasTouchedTemplateRef = useRef(false);

  const normalizedEmail = normalizeEmailAddress(candidateEmail);
  const hasEmail = normalizedEmail.length > 0;

  useEffect(() => {
    if (!isOpen) {
      hasTouchedTemplateRef.current = false;
      setRejectionReason("");
      setSendRejectionEmail(false);
      setSelectedTemplateId("");
      return;
    }
    if (!hasTouchedTemplateRef.current) {
      setSelectedTemplateId(defaultTemplateId);
    }
  }, [isOpen, defaultTemplateId]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    const trimmedReason = rejectionReason.trim();
    const effectiveSend = canSendEmail && hasEmail ? sendRejectionEmail : false;
    const effectiveTemplateId =
      effectiveSend && canViewEmail && selectedTemplateId
        ? selectedTemplateId
        : undefined;
    await onConfirm({
      rejectionReason: trimmedReason || undefined,
      sendRejectionEmail: effectiveSend,
      ...(effectiveTemplateId ? { emailTemplateId: effectiveTemplateId } : {}),
    });
  };

  return (
    <FormModal
      isOpen={isOpen}
      onClose={onClose}
      onSubmit={handleSubmit}
      title={t("applications.rejectModal.title")}
      description={t("applications.rejectModal.description", {
        name: candidateName,
        job: jobTitle,
      })}
      icon={
        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-destructive/10 text-destructive border border-destructive/20">
          <UserX className="h-5 w-5" aria-hidden="true" />
        </div>
      }
      size="sm"
      isSubmitting={isSubmitting}
      submitLabel={t("applications.rejectModal.confirmButton")}
      submitVariant="destructive"
      cancelLabel={t("common.cancel")}
      bodyClassName="py-4 space-y-4"
    >
      <div className="space-y-1.5">
        <label
          htmlFor={reasonId}
          className="text-xs font-medium text-foreground block"
        >
          {t("applications.rejectModal.reasonLabel")}
        </label>
        <Textarea
          id={reasonId}
          value={rejectionReason}
          onChange={(e) => setRejectionReason(e.target.value)}
          maxLength={REJECTION_REASON_MAX_LENGTH}
          rows={3}
          disabled={isSubmitting}
          placeholder={t("applications.rejectModal.reasonPlaceholder")}
          className="resize-none focus-visible:ring-destructive/40"
        />
        <FieldFooter
          count={rejectionReason.length}
          max={REJECTION_REASON_MAX_LENGTH}
        />
      </div>

      {canSendEmail && (
        <FlowEmailToggleField
          hasEmail={hasEmail}
          checked={sendRejectionEmail}
          onCheckedChange={setSendRejectionEmail}
          sendLabel={t("applications.rejectModal.sendEmailLabel", {
            email: normalizedEmail,
          })}
          noEmailHint={t("applications.rejectModal.noEmailHint")}
          canSelectTemplate={canViewEmail}
          templateSelectId={templateSelectId}
          templateLabel={t("applications.rejectModal.selectTemplateLabel")}
          templateValue={selectedTemplateId}
          onTemplateChange={(val) => {
            hasTouchedTemplateRef.current = true;
            setSelectedTemplateId(val);
          }}
          activeTemplates={activeTemplates}
          disabled={isSubmitting}
          accent="destructive"
        />
      )}
    </FormModal>
  );
}
