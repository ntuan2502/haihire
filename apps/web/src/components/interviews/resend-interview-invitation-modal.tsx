"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Mail } from "lucide-react";
import { FormModal } from "@/components/shared";
import { InterviewSummaryBanner } from "@/components/interviews/shared";
import {
  FlowTemplateSelect,
  useFlowTemplateSelection,
} from "@/components/email/flow-template-selector";
import { useResendInterviewInvitationMutation } from "@/hooks/use-queries";
import { useI18n } from "@/i18n";
import { getApiErrorMessage } from "@/lib/api-error";
import type { ScheduledInterviewInfo } from "@/lib/interviews";
import { toast } from "@/lib/toast";
import { normalizeEmailAddress } from "@/lib/utils";

export interface ResendInterviewInvitationModalProps {
  isOpen: boolean;
  onClose: () => void;
  interview: ScheduledInterviewInfo | null;
  candidateName: string;
  candidateEmail?: string | null;
  jobTitle?: string;
}

/**
 * Compact confirmation dialog for resending the current interview invitation email
 * (without marking the schedule as [Rescheduled]).
 */
export function ResendInterviewInvitationModal({
  isOpen,
  onClose,
  interview,
  candidateName,
  candidateEmail,
  jobTitle,
}: ResendInterviewInvitationModalProps) {
  const { t } = useI18n();
  const resendMutation = useResendInterviewInvitationMutation();
  const { canViewEmail, activeTemplates, defaultTemplateId } =
    useFlowTemplateSelection("INTERVIEW_SCHEDULED", isOpen);

  const [selectedTemplateId, setSelectedTemplateId] = useState("");
  const hasTouchedTemplateRef = useRef(false);

  const normalizedEmail = normalizeEmailAddress(candidateEmail);
  const hasEmail = normalizedEmail.length > 0;

  useEffect(() => {
    if (!isOpen) {
      hasTouchedTemplateRef.current = false;
      setSelectedTemplateId("");
      return;
    }
    if (!hasTouchedTemplateRef.current) {
      setSelectedTemplateId(defaultTemplateId);
    }
  }, [isOpen, defaultTemplateId]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!interview?.id || !hasEmail || resendMutation.isPending) return;
    try {
      await resendMutation.mutateAsync({
        id: interview.id,
        templateId:
          canViewEmail && selectedTemplateId ? selectedTemplateId : undefined,
      });
      toast.success(t("interviews.resendInvitationSuccessToast"));
      onClose();
    } catch (err) {
      toast.error(getApiErrorMessage(err, t));
    }
  };

  return (
    <FormModal
      isOpen={isOpen}
      onClose={onClose}
      onSubmit={handleSubmit}
      title={t("interviews.resendInvitationTitle")}
      description={t("interviews.resendInvitationDesc", {
        name: candidateName,
        email: normalizedEmail || "—",
      })}
      icon={
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary border border-primary/20">
          <Mail className="h-5 w-5" aria-hidden="true" />
        </div>
      }
      size="sm"
      showCloseButton={false}
      isSubmitting={resendMutation.isPending}
      submitDisabled={!hasEmail || !interview?.id}
      submitLabel={t("interviews.resendInvitationBtn")}
      cancelLabel={t("common.cancel")}
      bodyClassName="py-4 space-y-3"
    >
      {interview && (
        <InterviewSummaryBanner interview={interview} jobTitle={jobTitle} />
      )}

      {!hasEmail ? (
        <p className="text-xs text-muted-foreground rounded-lg border border-border bg-muted/30 p-3">
          {t("interviews.resendInvitationNoEmail")}
        </p>
      ) : (
        canViewEmail && (
          <FlowTemplateSelect
            selectId="resend-interview-invitation-template-select"
            label={t("email.interviewTemplateSelectLabel")}
            value={selectedTemplateId}
            onChange={(val) => {
              hasTouchedTemplateRef.current = true;
              setSelectedTemplateId(val);
            }}
            activeTemplates={activeTemplates}
            disabled={resendMutation.isPending}
          />
        )
      )}
    </FormModal>
  );
}
