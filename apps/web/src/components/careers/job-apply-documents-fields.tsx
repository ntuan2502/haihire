"use client";

import type { ChangeEvent, DragEvent, RefObject } from "react";
import { CheckCircle2 } from "lucide-react";
import {
  COVER_LETTER_MAX_LENGTH,
  MAX_RESUME_FILE_SIZE_MB,
  formatNumberWithSeparators,
} from "@haihire/shared";
import { FileUploadDropzone, FieldError } from "@/components/shared";
import { Textarea } from "@/components/ui/textarea";
import { useI18n } from "@/i18n";
import { formatFileSize } from "@/lib/utils";

interface JobApplyDocumentsFieldsProps {
  resumeMode: "hidden" | "optional" | "required";
  coverLetterMode: "hidden" | "optional" | "required";
  fileInputId: string;
  fileInputRef: RefObject<HTMLInputElement | null>;
  resumeFile: File | null;
  fileError: string | null;
  coverLetterError?: string | null;
  onFileChange: (e: ChangeEvent<HTMLInputElement>) => void;
  onDragOver: (e: DragEvent) => void;
  onDrop: (e: DragEvent) => void;
  onClearFile: () => void;
  coverLetter: string;
  onCoverLetterChange: (value: string) => void;
  disabled?: boolean;
  idPrefix?: string;
}

export function JobApplyDocumentsFields({
  resumeMode,
  coverLetterMode,
  fileInputId,
  fileInputRef,
  resumeFile,
  fileError,
  coverLetterError,
  onFileChange,
  onDragOver,
  onDrop,
  onClearFile,
  coverLetter,
  onCoverLetterChange,
  disabled = false,
  idPrefix = "career",
}: JobApplyDocumentsFieldsProps) {
  const { t, locale } = useI18n();
  const coverLetterId = `${idPrefix}-cover-letter`;

  if (resumeMode === "hidden" && coverLetterMode === "hidden") {
    return null;
  }

  return (
    <div className="pt-6 border-t border-border/70 space-y-4">
      <h3 className="text-sm font-semibold text-foreground">
        {t("careers.documentsSectionTitle")}
      </h3>

      {/* Resume Upload Box (Hidden / Optional / Required) */}
      {resumeMode !== "hidden" && (
        <div className="space-y-1.5">
          <label
            htmlFor={fileInputId}
            className="text-xs font-medium text-foreground"
          >
            {t("careers.resume")}{" "}
            {resumeMode === "required" ? (
              <span className="text-destructive" aria-hidden="true">
                *
              </span>
            ) : (
              <span className="text-muted-foreground font-normal">
                ({t("jobs.wizard.optionalOption")})
              </span>
            )}
          </label>

          <FileUploadDropzone
            id={fileInputId}
            fileInputRef={fileInputRef}
            accept=".pdf"
            selectedFile={resumeFile}
            emptyTitle={t("careers.dropCvHere")}
            emptyHint={t("careers.cvFormats", {
              size: MAX_RESUME_FILE_SIZE_MB,
            })}
            selectedMeta={
              resumeFile ? (
                <>
                  <CheckCircle2
                    className="h-3 w-3 shrink-0"
                    aria-hidden="true"
                  />
                  <span>{formatFileSize(resumeFile.size)}</span>
                </>
              ) : null
            }
            inputAriaLabel={t("careers.resume")}
            removeAriaLabel={t("common.delete")}
            required={resumeMode === "required"}
            disabled={disabled}
            onFileChange={onFileChange}
            onDragOver={onDragOver}
            onDrop={onDrop}
            onRemoveFile={onClearFile}
          />

          {fileError && (
            <p
              role="alert"
              aria-live="assertive"
              className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 mt-1"
            >
              {fileError}
            </p>
          )}
        </div>
      )}

      {/* Cover Letter (Hidden / Optional / Required) */}
      {coverLetterMode !== "hidden" && (
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
            <label
              htmlFor={coverLetterId}
              className="text-xs font-medium text-foreground"
            >
              {t("careers.coverLetterLabel")}{" "}
              {coverLetterMode === "required" ? (
                <span className="text-destructive" aria-hidden="true">
                  *
                </span>
              ) : (
                <span className="text-muted-foreground font-normal">
                  ({t("jobs.wizard.optionalOption")})
                </span>
              )}
            </label>
            <span className="text-[10px] text-muted-foreground tabular-nums shrink-0">
              {t("careers.coverLetterCharsCount", {
                count: formatNumberWithSeparators(coverLetter.length, {
                  locale,
                }),
                max: formatNumberWithSeparators(COVER_LETTER_MAX_LENGTH, {
                  locale,
                }),
              })}
            </span>
          </div>
          <Textarea
            id={coverLetterId}
            rows={4}
            maxLength={COVER_LETTER_MAX_LENGTH}
            required={coverLetterMode === "required"}
            disabled={disabled}
            aria-invalid={Boolean(coverLetterError) || undefined}
            aria-describedby={
              coverLetterError ? `${coverLetterId}-error` : undefined
            }
            placeholder={t("careers.coverLetterPlaceholder")}
            value={coverLetter}
            onChange={(e) => onCoverLetterChange(e.target.value)}
            className="w-full p-3 text-xs rounded-md bg-background resize-y disabled:cursor-not-allowed disabled:opacity-80"
          />
          <FieldError
            id={`${coverLetterId}-error`}
            message={coverLetterError}
          />
        </div>
      )}
    </div>
  );
}
