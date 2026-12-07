"use client";

import { FileText, User } from "lucide-react";
import {
  INTERVIEW_NOTES_MAX_LENGTH,
  formatNumberWithSeparators,
} from "@haihire/shared";
import { CustomSelect, FieldError } from "@/components/shared";
import { Input } from "@/components/ui/input";
import { FlowEmailToggleField } from "@/components/email/flow-email-toggle-field";
import { useI18n } from "@/i18n";
import type { EmailTemplate } from "@/lib/email-templates";

interface ScheduleInterviewInterviewerFieldsProps {
  interviewerId: string;
  onInterviewerIdChange: (val: string) => void;
  interviewNotes: string;
  onNotesChange: (val: string) => void;
  members: Array<{ id: string; name: string; email: string }>;
  fieldErrors?: {
    interviewerId?: string;
    notes?: string;
  };
  isEditing: boolean;
  sendEmailInvite: boolean;
  onSendEmailInviteChange: (val: boolean) => void;
  canViewEmail: boolean;
  selectedTemplateId: string;
  onSelectedTemplateIdChange: (val: string) => void;
  activeTemplates: EmailTemplate[];
  isSaving: boolean;
}

export function ScheduleInterviewInterviewerFields({
  interviewerId,
  onInterviewerIdChange,
  interviewNotes,
  onNotesChange,
  members,
  fieldErrors = {},
  isEditing,
  sendEmailInvite,
  onSendEmailInviteChange,
  canViewEmail,
  selectedTemplateId,
  onSelectedTemplateIdChange,
  activeTemplates,
  isSaving,
}: ScheduleInterviewInterviewerFieldsProps) {
  const { t, locale } = useI18n();

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <div className="space-y-1.5">
        <label
          htmlFor="primary-interviewer-trigger"
          className="text-xs font-bold text-foreground flex items-center justify-between"
        >
          <span className="flex items-center gap-1">
            <User
              className="h-3.5 w-3.5 text-muted-foreground"
              aria-hidden="true"
            />
            <span>
              {t("interviews.primaryInterviewer")}{" "}
              <span className="text-destructive" aria-hidden="true">
                *
              </span>
            </span>
          </span>
        </label>
        <CustomSelect
          id="primary-interviewer"
          aria-label={t("interviews.primaryInterviewer")}
          invalid={Boolean(fieldErrors.interviewerId)}
          aria-describedby={
            fieldErrors.interviewerId ? "primary-interviewer-error" : undefined
          }
          value={interviewerId}
          onChange={onInterviewerIdChange}
          placeholder={t("interviews.selectFromMembers")}
          options={members.map((member) => ({
            value: member.id,
            label: `${member.name} (${member.email})`,
          }))}
          disabled={isSaving}
          className="w-full"
          triggerClassName="h-10 text-xs font-medium"
        />
        <FieldError
          id="primary-interviewer-error"
          message={fieldErrors.interviewerId}
        />
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="schedule-interview-notes"
            className="text-xs font-bold text-foreground flex items-center gap-1"
          >
            <FileText
              className="h-3.5 w-3.5 text-muted-foreground"
              aria-hidden="true"
            />
            <span>{t("interviews.notesOrRequirements")}</span>
          </label>
          {interviewNotes.length > 0 && (
            <span className="text-[10px] text-muted-foreground tabular-nums">
              {t("validation.charCount", {
                count: formatNumberWithSeparators(interviewNotes.length, {
                  locale,
                }),
                max: formatNumberWithSeparators(INTERVIEW_NOTES_MAX_LENGTH, {
                  locale,
                }),
              })}
            </span>
          )}
        </div>
        <Input
          id="schedule-interview-notes"
          type="text"
          maxLength={INTERVIEW_NOTES_MAX_LENGTH}
          aria-invalid={Boolean(fieldErrors.notes) || undefined}
          aria-describedby={
            fieldErrors.notes ? "schedule-interview-notes-error" : undefined
          }
          placeholder={t("interviews.placeholders.notes")}
          value={interviewNotes}
          onChange={(e) => onNotesChange(e.target.value)}
          disabled={isSaving}
          className="h-10 rounded-md text-xs bg-background border-input"
        />
        <FieldError
          id="schedule-interview-notes-error"
          message={fieldErrors.notes}
        />
      </div>

      {/* Send / Resend Email Invitation Checkbox + Template Override */}
      <div className="sm:col-span-2">
        <FlowEmailToggleField
          hasEmail={true}
          checkboxId="sendEmailInviteCheckbox"
          checked={sendEmailInvite}
          onCheckedChange={onSendEmailInviteChange}
          sendLabel={
            isEditing
              ? t("email.resendInterviewScheduleCheckbox")
              : t("email.sendEmailInviteCheckbox")
          }
          noEmailHint=""
          canSelectTemplate={canViewEmail}
          templateSelectId="interview-email-template-select"
          templateLabel={t("email.interviewTemplateSelectLabel")}
          templateValue={selectedTemplateId}
          onTemplateChange={onSelectedTemplateIdChange}
          activeTemplates={activeTemplates}
          disabled={isSaving}
        />
      </div>
    </div>
  );
}
