"use client";

import {
  useId,
  useRef,
  type ChangeEvent,
  type DragEvent,
  type FormEvent,
  type ReactNode,
  type RefObject,
} from "react";
import Link from "next/link";
import { AlertCircle, Info } from "lucide-react";
import {
  APPLICATION_NOTES_MAX_LENGTH,
  type ApplicationFormFieldMode,
  type ScreeningAnswerValue,
  type ScreeningQuestion,
} from "@haihire/shared";
import { AppButton, FieldError, FieldFooter } from "@/components/shared";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { useI18n } from "@/i18n";
import { cn } from "cn";
import type { PublicApplicationFieldErrors } from "./job-apply-helpers";
import { JobApplyDocumentsFields } from "./job-apply-documents-fields";
import { JobApplyPersonalFields } from "./job-apply-personal-fields";
import { JobApplyScreeningFields } from "./job-apply-screening-fields";

const EMPTY_SCREENING_ANSWERS: Record<string, ScreeningAnswerValue> = {};
const EMPTY_SCREENING_FILES: Record<string, File | null> = {};
const EMPTY_SCREENING_FILE_ERRORS: Record<string, string | null> = {};
const EMPTY_FIELD_ERRORS: PublicApplicationFieldErrors = {};
const NOOP = () => {};

export interface JobApplyFormViewProps {
  preview?: boolean;
  idPrefix?: string;
  isLastFirst: boolean;
  phoneMode: ApplicationFormFieldMode;
  resumeMode: ApplicationFormFieldMode;
  coverLetterMode: ApplicationFormFieldMode;
  screeningQuestions: ScreeningQuestion[];
  firstName?: string;
  onFirstNameChange?: (value: string) => void;
  lastName?: string;
  onLastNameChange?: (value: string) => void;
  candidateEmail?: string;
  onEmailChange?: (value: string) => void;
  onEmailBlur?: () => void;
  candidatePhone?: string;
  onPhoneChange?: (value: string) => void;
  onPhoneBlur?: () => void;
  coverLetter?: string;
  onCoverLetterChange?: (value: string) => void;
  notes?: string;
  onNotesChange?: (value: string) => void;
  fileInputId?: string;
  fileInputRef?: RefObject<HTMLInputElement | null>;
  resumeFile?: File | null;
  fileError?: string | null;
  onFileChange?: (e: ChangeEvent<HTMLInputElement>) => void;
  onDragOver?: (e: DragEvent) => void;
  onDrop?: (e: DragEvent) => void;
  onClearFile?: () => void;
  screeningAnswers?: Record<string, ScreeningAnswerValue>;
  setScreeningAnswers?: (
    updater: (
      prev: Record<string, ScreeningAnswerValue>,
    ) => Record<string, ScreeningAnswerValue>,
  ) => void;
  screeningFiles?: Record<string, File | null>;
  screeningFileErrors?: Record<string, string | null>;
  onClearScreeningFieldError?: (questionId: string) => void;
  onValidateAndSetScreeningFile?: (questionId: string, file?: File) => void;
  onClearScreeningFile?: (questionId: string) => void;
  onToggleMultiOption?: (questionId: string, option: string) => void;
  fieldErrors?: PublicApplicationFieldErrors;
  privacyConsent?: boolean;
  onPrivacyConsentChange?: (checked: boolean) => void;
  talentPoolConsent?: boolean;
  onTalentPoolConsentChange?: (checked: boolean) => void;
  aiAssistedScreening?: boolean;
  submitError?: string | null;
  isSubmitting?: boolean;
  isHydrated?: boolean;
  captchaSlot?: ReactNode;
  onSubmit?: (e: FormEvent) => void;
}

export function JobApplyFormView({
  preview = false,
  idPrefix = "career",
  isLastFirst,
  phoneMode,
  resumeMode,
  coverLetterMode,
  screeningQuestions,
  firstName = "",
  onFirstNameChange = NOOP,
  lastName = "",
  onLastNameChange = NOOP,
  candidateEmail = "",
  onEmailChange = NOOP,
  onEmailBlur,
  candidatePhone = "",
  onPhoneChange = NOOP,
  onPhoneBlur,
  coverLetter = "",
  onCoverLetterChange = NOOP,
  notes = "",
  onNotesChange = NOOP,
  fileInputId: fileInputIdProp,
  fileInputRef: fileInputRefProp,
  resumeFile = null,
  fileError = null,
  onFileChange = NOOP,
  onDragOver = NOOP,
  onDrop = NOOP,
  onClearFile = NOOP,
  screeningAnswers = EMPTY_SCREENING_ANSWERS,
  setScreeningAnswers = NOOP,
  screeningFiles = EMPTY_SCREENING_FILES,
  screeningFileErrors = EMPTY_SCREENING_FILE_ERRORS,
  onClearScreeningFieldError,
  onValidateAndSetScreeningFile = NOOP,
  onClearScreeningFile = NOOP,
  onToggleMultiOption = NOOP,
  fieldErrors = EMPTY_FIELD_ERRORS,
  privacyConsent = false,
  onPrivacyConsentChange = NOOP,
  talentPoolConsent = false,
  onTalentPoolConsentChange = NOOP,
  aiAssistedScreening = false,
  submitError = null,
  isSubmitting = false,
  isHydrated = false,
  captchaSlot,
  onSubmit,
}: JobApplyFormViewProps) {
  const { t } = useI18n();
  const generatedFileInputId = useId();
  const fallbackFileInputRef = useRef<HTMLInputElement>(null);

  const fileInputId = fileInputIdProp ?? generatedFileInputId;
  const activeFileInputRef = fileInputRefProp ?? fallbackFileInputRef;
  const notesInputId = `${idPrefix}-notes`;
  const privacyConsentInputId = `${idPrefix}-privacy-consent`;
  const talentPoolConsentInputId = `${idPrefix}-talent-pool-consent`;
  const privacyConsentErrorId = `${privacyConsentInputId}-error`;

  const formContent = (
    <div className="space-y-6">
      {!preview && submitError && (
        <div
          role="alert"
          aria-live="assertive"
          className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-700 dark:text-rose-300 text-xs flex items-start gap-2.5"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{submitError}</span>
        </div>
      )}

      <JobApplyPersonalFields
        isLastFirst={isLastFirst}
        firstName={firstName}
        onFirstNameChange={onFirstNameChange}
        lastName={lastName}
        onLastNameChange={onLastNameChange}
        candidateEmail={candidateEmail}
        onEmailChange={onEmailChange}
        onEmailBlur={onEmailBlur}
        candidatePhone={candidatePhone}
        onPhoneChange={onPhoneChange}
        onPhoneBlur={onPhoneBlur}
        phoneMode={phoneMode}
        fieldErrors={fieldErrors}
        disabled={preview}
        idPrefix={idPrefix}
      />

      <JobApplyDocumentsFields
        resumeMode={resumeMode}
        coverLetterMode={coverLetterMode}
        fileInputId={fileInputId}
        fileInputRef={activeFileInputRef}
        resumeFile={resumeFile}
        fileError={fileError ?? fieldErrors.resume ?? null}
        coverLetterError={fieldErrors.coverLetter ?? null}
        onFileChange={onFileChange}
        onDragOver={onDragOver}
        onDrop={onDrop}
        onClearFile={onClearFile}
        coverLetter={coverLetter}
        onCoverLetterChange={onCoverLetterChange}
        disabled={preview}
        idPrefix={idPrefix}
      />

      <JobApplyScreeningFields
        screeningQuestions={screeningQuestions}
        screeningAnswers={screeningAnswers}
        setScreeningAnswers={setScreeningAnswers}
        screeningFiles={screeningFiles}
        screeningFileErrors={screeningFileErrors}
        fieldErrors={fieldErrors}
        onClearFieldError={onClearScreeningFieldError}
        onValidateAndSetScreeningFile={onValidateAndSetScreeningFile}
        onClearScreeningFile={onClearScreeningFile}
        onToggleMultiOption={onToggleMultiOption}
        disabled={preview}
        idPrefix={idPrefix}
      />

      {/* Section 4: Additional Notes & Submit */}
      <div className="pt-6 border-t border-border/70 space-y-4">
        <h3 className="text-sm font-semibold text-foreground">
          {t("careers.additionalNotesSectionTitle")}
        </h3>

        <div className="space-y-1.5">
          <label
            htmlFor={notesInputId}
            className="text-xs font-medium text-foreground block"
          >
            {t("careers.notes")}
          </label>
          <Textarea
            id={notesInputId}
            rows={3}
            maxLength={APPLICATION_NOTES_MAX_LENGTH}
            disabled={preview}
            placeholder={t("careers.placeholders.notes")}
            value={notes}
            onChange={(e) => onNotesChange(e.target.value)}
            className="w-full p-3 rounded-md bg-background resize-none disabled:cursor-not-allowed disabled:opacity-80"
          />
          <FieldFooter
            count={notes.length}
            max={APPLICATION_NOTES_MAX_LENGTH}
          />
        </div>

        {aiAssistedScreening && (
          <div
            role="note"
            className="rounded-lg border border-border bg-muted/50 px-3.5 py-2.5 text-xs text-muted-foreground flex items-start gap-2.5"
          >
            <Info
              className="h-4 w-4 shrink-0 mt-0.5 text-foreground"
              aria-hidden="true"
            />
            <div className="space-y-0.5 leading-relaxed">
              <p className="font-medium text-foreground">
                {t("careers.aiTransparencyNoticeTitle")}
              </p>
              <p>{t("careers.aiTransparencyNoticeBody")}</p>
            </div>
          </div>
        )}

        <div className="pt-2 flex flex-col gap-4">
          <div className="space-y-3">
            <div className="space-y-1">
              <div className="flex items-start gap-2.5 text-xs text-muted-foreground leading-relaxed">
                <Checkbox
                  id={privacyConsentInputId}
                  checked={preview ? false : privacyConsent}
                  disabled={preview}
                  onCheckedChange={(checked) =>
                    onPrivacyConsentChange(checked === true)
                  }
                  required
                  aria-required="true"
                  aria-invalid={
                    Boolean(fieldErrors.privacyConsent) || undefined
                  }
                  aria-describedby={
                    fieldErrors.privacyConsent
                      ? privacyConsentErrorId
                      : undefined
                  }
                  className={cn(
                    "mt-0.5 cursor-pointer",
                    preview && "cursor-not-allowed opacity-80",
                  )}
                />
                <label
                  htmlFor={privacyConsentInputId}
                  className={cn(!preview && "cursor-pointer")}
                >
                  {t("careers.privacyNotice")}{" "}
                  <Link
                    href="/privacy"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium text-foreground underline underline-offset-2 hover:text-primary transition-colors"
                  >
                    {t("careers.readPrivacyPolicy")}
                  </Link>{" "}
                  <span className="text-destructive" aria-hidden="true">
                    *
                  </span>
                </label>
              </div>
              {!preview && (
                <FieldError
                  id={privacyConsentErrorId}
                  message={fieldErrors.privacyConsent}
                />
              )}
            </div>

            <div className="flex items-start gap-2.5 text-xs text-muted-foreground leading-relaxed">
              <Checkbox
                id={talentPoolConsentInputId}
                checked={preview ? false : talentPoolConsent}
                disabled={preview}
                onCheckedChange={(checked) =>
                  onTalentPoolConsentChange(checked === true)
                }
                className={cn(
                  "mt-0.5 cursor-pointer",
                  preview && "cursor-not-allowed opacity-80",
                )}
              />
              <label
                htmlFor={talentPoolConsentInputId}
                className={cn(!preview && "cursor-pointer")}
              >
                {t("careers.talentPoolConsentLabel")}
              </label>
            </div>
          </div>

          {captchaSlot}

          <div className="flex justify-end">
            <AppButton
              type={preview ? "button" : "submit"}
              size="lg"
              disabled={preview}
              pending={!preview && isSubmitting}
              className={cn(
                "w-full @sm:w-auto @sm:min-w-[220px] h-11 px-6 rounded-lg shrink-0",
                preview && "opacity-90",
              )}
            >
              {!preview && isSubmitting
                ? t("careers.submitting")
                : t("careers.submitApplication")}
            </AppButton>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <section className="rounded-xl bg-card text-card-foreground border border-border p-5 @sm:p-8 space-y-6">
      <div className="pb-4 border-b border-border/70">
        <h2 className="text-lg font-semibold text-foreground">
          {t("careers.applicationFormTitle")}
        </h2>
        <p className="text-xs @sm:text-sm text-muted-foreground mt-1">
          {t("careers.applicationFormSubtitle")}
        </p>
      </div>

      {preview ? (
        formContent
      ) : (
        <form
          onSubmit={onSubmit}
          data-hydrated={isHydrated ? "true" : undefined}
          noValidate
        >
          {formContent}
        </form>
      )}
    </section>
  );
}
