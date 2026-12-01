"use client";

import type { ChangeEvent, DragEvent, RefObject } from "react";
import { FileText, UploadCloud, X } from "lucide-react";
import { COVER_LETTER_MAX_LENGTH } from "@haihire/shared";
import { Textarea } from "@/components/ui/textarea";
import { useI18n } from "@/i18n";

interface JobApplyDocumentsFieldsProps {
  resumeMode: "hidden" | "optional" | "required";
  coverLetterMode: "hidden" | "optional" | "required";
  fileInputId: string;
  fileInputRef: RefObject<HTMLInputElement | null>;
  resumeFile: File | null;
  fileError: string | null;
  onFileChange: (e: ChangeEvent<HTMLInputElement>) => void;
  onDragOver: (e: DragEvent) => void;
  onDrop: (e: DragEvent) => void;
  onClearFile: () => void;
  coverLetter: string;
  onCoverLetterChange: (value: string) => void;
}

export function JobApplyDocumentsFields({
  resumeMode,
  coverLetterMode,
  fileInputId,
  fileInputRef,
  resumeFile,
  fileError,
  onFileChange,
  onDragOver,
  onDrop,
  onClearFile,
  coverLetter,
  onCoverLetterChange,
}: JobApplyDocumentsFieldsProps) {
  const { t } = useI18n();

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
              <span className="text-rose-500">*</span>
            ) : (
              <span className="text-muted-foreground font-normal">
                ({t("jobs.wizard.optionalOption")})
              </span>
            )}
          </label>

          <input
            id={fileInputId}
            ref={fileInputRef}
            type="file"
            accept=".pdf"
            onChange={onFileChange}
            className="sr-only peer"
            aria-label={t("careers.resume")}
            aria-required={resumeMode === "required"}
          />

          {resumeFile ? (
            <div className="p-3.5 rounded-xl border border-primary/25 bg-primary/10 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <FileText
                  className="h-5 w-5 text-primary shrink-0"
                  aria-hidden="true"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-foreground truncate">
                    {resumeFile.name}
                  </p>
                  <p className="text-[10px] text-muted-foreground">
                    {(resumeFile.size / (1024 * 1024)).toFixed(2)} MB
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClearFile}
                aria-label={t("common.delete")}
                className="h-8 w-8 rounded-md hover:bg-accent text-muted-foreground hover:text-foreground flex items-center justify-center transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <label
              htmlFor={fileInputId}
              onDragOver={onDragOver}
              onDrop={onDrop}
              className="flex flex-col sm:flex-row items-center justify-center sm:justify-start gap-3 p-4 rounded-xl border-2 border-dashed border-border hover:border-primary bg-muted/30 cursor-pointer transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:border-primary focus-within:ring-2 focus-within:ring-ring focus-within:border-primary"
            >
              <div className="h-10 w-10 rounded-lg bg-background border border-border flex items-center justify-center shrink-0">
                <UploadCloud
                  className="h-5 w-5 text-muted-foreground"
                  aria-hidden="true"
                />
              </div>
              <div className="space-y-0.5 text-center sm:text-left">
                <p className="text-xs font-semibold text-foreground">
                  {t("careers.dropCvHere")}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {t("careers.cvFormats")}
                </p>
              </div>
            </label>
          )}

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
              htmlFor="career-cover-letter"
              className="text-xs font-medium text-foreground"
            >
              {t("careers.coverLetterLabel")}{" "}
              {coverLetterMode === "required" ? (
                <span className="text-rose-500">*</span>
              ) : (
                <span className="text-muted-foreground font-normal">
                  ({t("jobs.wizard.optionalOption")})
                </span>
              )}
            </label>
            <span className="text-[10px] text-muted-foreground tabular-nums shrink-0">
              {t("careers.coverLetterCharsCount", {
                count: coverLetter.length,
              })}
            </span>
          </div>
          <Textarea
            id="career-cover-letter"
            rows={4}
            maxLength={COVER_LETTER_MAX_LENGTH}
            required={coverLetterMode === "required"}
            placeholder={t("careers.coverLetterPlaceholder")}
            value={coverLetter}
            onChange={(e) => onCoverLetterChange(e.target.value)}
            className="w-full p-3 text-xs rounded-md bg-background resize-y"
          />
        </div>
      )}
    </div>
  );
}
