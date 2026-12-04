"use client";

import {
  useId,
  useRef,
  type ChangeEvent,
  type DragEvent,
  type FormEvent,
  type RefObject,
} from "react";
import Link from "next/link";
import { AlertCircle, ShieldCheck } from "lucide-react";
import type {
  ApplicationFormFieldMode,
  ScreeningAnswerValue,
  ScreeningQuestion,
} from "@haihire/shared";
import { AppButton } from "@/components/shared";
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
  submitError?: string | null;
  isSubmitting?: boolean;
  isHydrated?: boolean;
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
  submitError = null,
  isSubmitting = false,
  isHydrated = false,
  onSubmit,
}: JobApplyFormViewProps) {
  const { t } = useI18n();
  const generatedFileInputId = useId();
  const fallbackFileInputRef = useRef<HTMLInputElement>(null);

  const fileInputId = fileInputIdProp ?? generatedFileInputId;
  const activeFileInputRef = fileInputRefProp ?? fallbackFileInputRef;
  const notesInputId = `${idPrefix}-notes`;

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
            className="text-xs font-medium text-foreground"
          >
            {t("careers.notes")}
          </label>
          <textarea
            id={notesInputId}
            rows={3}
            disabled={preview}
            placeholder={t("careers.placeholders.notes")}
            value={notes}
            onChange={(e) => onNotesChange(e.target.value)}
            className={cn(
              "w-full p-3 text-xs rounded-md bg-background border border-input focus:outline-none focus:ring-2 focus:ring-ring/30 focus:border-ring transition-colors resize-none",
              preview && "cursor-not-allowed opacity-80",
            )}
          />
        </div>

        <div className="pt-2 flex flex-col @sm:flex-row @sm:items-center @sm:justify-between gap-4">
          <div className="flex items-start gap-2 text-xs text-muted-foreground max-w-xl leading-relaxed">
            <ShieldCheck
              className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <span>
              {t("careers.privacyNotice")}{" "}
              <Link
                href="/privacy"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-foreground underline underline-offset-2 hover:text-primary transition-colors"
              >
                {t("careers.readPrivacyPolicy")}
              </Link>
            </span>
          </div>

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
