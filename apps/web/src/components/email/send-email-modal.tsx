"use client";

import { useId, useRef } from "react";
import { AlertTriangle, Send, Eye, Edit3 } from "lucide-react";
import {
  EMAIL_BODY_MAX_LENGTH,
  EMAIL_SUBJECT_MAX_LENGTH,
} from "@haihire/shared";
import {
  type EmailFlowKey,
  type EmailTemplateType,
  type EmailLog,
} from "@/lib/email-templates";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { CustomSelect, FieldError, FormModal } from "@/components/shared";
import {
  SendEmailPreviewPane,
  SendEmailRecipientBanner,
  SendEmailVariableBar,
} from "./send-email-modal-sections";
import {
  useSendEmailModal,
  type SendEmailCandidateInfo,
  type SendEmailInterviewDetails,
} from "./use-send-email-modal";

export interface SendEmailModalProps {
  isOpen: boolean;
  onClose: () => void;
  candidate?: SendEmailCandidateInfo | null;
  applicationId?: string;
  jobTitle?: string;
  organizationName?: string;
  defaultTemplateType?: EmailTemplateType;
  defaultFlowKey?: EmailFlowKey;
  interviewDetails?: SendEmailInterviewDetails;
  onSendSuccess?: (log: EmailLog) => void;
}

export function SendEmailModal({
  isOpen,
  onClose,
  candidate,
  applicationId,
  jobTitle,
  organizationName,
  defaultTemplateType = "APPLICATION_CONFIRMATION",
  defaultFlowKey,
  interviewDetails,
  onSendSuccess,
}: SendEmailModalProps) {
  const baseId = useId();
  const templateSelectId = `${baseId}-template`;
  const subjectInputId = `${baseId}-subject`;
  const bodyInputId = `${baseId}-body`;
  const bodyInputRef = useRef<HTMLTextAreaElement>(null);

  const state = useSendEmailModal({
    isOpen,
    onClose,
    candidate,
    applicationId,
    jobTitle,
    organizationName,
    defaultTemplateType,
    defaultFlowKey,
    interviewDetails,
    onSendSuccess,
    subjectInputId,
    bodyInputId,
    bodyInputRef,
  });

  if (!candidate) return null;

  const { t } = state;

  return (
    <FormModal
      isOpen={isOpen}
      onClose={onClose}
      onSubmit={state.handleSend}
      title={t("email.modalTitle")}
      icon={
        <Send className="h-4 w-4 text-primary shrink-0" aria-hidden="true" />
      }
      badge={
        <span className="text-[11px] font-semibold text-foreground">
          {state.candidateDisplayName}
        </span>
      }
      size="lg"
      noValidate={true}
      error={state.formError}
      isSubmitting={state.isSending}
      submitDisabled={
        !state.subject.trim() || !state.body.trim() || !state.hasEmail
      }
      submitLabel={t("email.sendBtn")}
      savingLabel={t("email.sendingBtn")}
      cancelLabel={t("common.cancel")}
      bodyClassName="space-y-4 bg-background"
    >
      {/* Template Selector */}
      <div>
        <label
          htmlFor={`${templateSelectId}-trigger`}
          className="block text-xs font-medium text-foreground mb-1.5"
        >
          {t("email.selectTemplate")}
        </label>
        <CustomSelect
          id={templateSelectId}
          value={state.selectedValue}
          onChange={state.handleSelectTemplate}
          options={state.templateOptions}
          disabled={state.isSending}
          className="w-full"
          triggerClassName="h-9 text-xs"
        />
      </div>

      {/* Recipient Information Pill */}
      <SendEmailRecipientBanner
        candidateDisplayName={state.candidateDisplayName}
        normalizedEmail={state.normalizedEmail}
        hasEmail={state.hasEmail}
        effectiveJobTitle={state.effectiveJobTitle}
      />

      {/* Subject Field */}
      <div>
        <label
          htmlFor={subjectInputId}
          className="block text-xs font-medium text-foreground mb-1.5"
        >
          {t("email.subject")}
        </label>
        <Input
          id={subjectInputId}
          maxLength={EMAIL_SUBJECT_MAX_LENGTH}
          aria-invalid={Boolean(state.fieldErrors.subject) || undefined}
          aria-describedby={
            state.fieldErrors.subject ? `${subjectInputId}-error` : undefined
          }
          value={state.subject}
          disabled={state.isSending}
          onChange={(e) => state.handleSubjectChange(e.target.value)}
          placeholder={t("email.subjectPlaceholder")}
          className="h-9 text-xs"
        />
        <FieldError
          id={`${subjectInputId}-error`}
          message={state.fieldErrors.subject}
        />
      </div>

      {/* Edit / Preview Tabs */}
      <div className="flex items-center justify-between flex-wrap gap-2 pt-1">
        <div className="flex items-center gap-1 p-0.5 bg-muted border border-border rounded-lg">
          <button
            type="button"
            disabled={state.isSending}
            onClick={() => state.setIsPreviewMode(false)}
            className={`px-3 py-1 text-xs rounded-md transition-colors cursor-pointer flex items-center gap-1.5 disabled:opacity-50 ${
              !state.isPreviewMode
                ? "bg-background text-foreground shadow-xs font-semibold"
                : "text-muted-foreground hover:text-foreground font-medium"
            }`}
          >
            <Edit3 className="h-3 w-3" aria-hidden="true" />
            <span>{t("email.tabCompose")}</span>
          </button>
          <button
            type="button"
            disabled={state.isSending}
            onClick={() => state.setIsPreviewMode(true)}
            className={`px-3 py-1 text-xs rounded-md transition-colors cursor-pointer flex items-center gap-1.5 disabled:opacity-50 ${
              state.isPreviewMode
                ? "bg-background text-foreground shadow-xs font-semibold"
                : "text-muted-foreground hover:text-foreground font-medium"
            }`}
          >
            <Eye className="h-3 w-3" aria-hidden="true" />
            <span>{t("email.livePreview")}</span>
          </button>
        </div>

        {!state.isPreviewMode && (
          <span className="text-[11px] text-muted-foreground">
            {t("email.htmlAndVariables")}
          </span>
        )}
      </div>

      {/* Unresolved Template Variable Advisory */}
      {state.unresolvedVariables.length > 0 && (
        <div
          role="alert"
          className="rounded-lg border border-amber-500/40 bg-amber-50/70 dark:bg-amber-950/30 px-3 py-2 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2"
        >
          <AlertTriangle
            className="h-4 w-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400"
            aria-hidden="true"
          />
          <span>
            {t("email.unresolvedVariablesWarning", {
              variables: state.unresolvedVariables
                .map((v) => `{{${v}}}`)
                .join(", "),
            })}
          </span>
        </div>
      )}

      {/* Body Editor or Preview Mode */}
      {!state.isPreviewMode ? (
        <div className="space-y-2">
          <Textarea
            id={bodyInputId}
            ref={bodyInputRef}
            maxLength={EMAIL_BODY_MAX_LENGTH}
            aria-invalid={Boolean(state.fieldErrors.body) || undefined}
            aria-describedby={
              state.fieldErrors.body ? `${bodyInputId}-error` : undefined
            }
            value={state.body}
            disabled={state.isSending}
            onChange={(e) => state.handleBodyChange(e.target.value)}
            rows={10}
            className="p-3.5 text-xs font-mono leading-relaxed shadow-2xs"
            placeholder={t("email.bodyPlaceholder")}
          />
          <FieldError
            id={`${bodyInputId}-error`}
            message={state.fieldErrors.body}
          />

          <SendEmailVariableBar
            isSending={state.isSending}
            onInsertVariable={state.handleInsertVariable}
          />
        </div>
      ) : (
        <SendEmailPreviewPane
          subject={state.subject}
          body={state.body}
          variablesMap={state.variablesMap}
          candidateDisplayName={state.candidateDisplayName}
          normalizedEmail={state.normalizedEmail}
          hasEmail={state.hasEmail}
          organizationName={state.effectiveOrgName}
          locale={state.emailLocale}
        />
      )}
    </FormModal>
  );
}
