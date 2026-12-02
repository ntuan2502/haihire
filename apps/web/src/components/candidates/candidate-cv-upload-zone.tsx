"use client";

import type { ChangeEvent, DragEvent, RefObject } from "react";
import Link from "next/link";
import { CheckCircle2, Eye, Loader2, RotateCcw, Sparkles } from "lucide-react";
import { FileUploadDropzone } from "@/components/shared/file-upload-dropzone";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n";
import { formatFileSize } from "@/lib/utils";

export interface CandidateCvUploadZoneProps {
  selectedFile: File | null;
  isDragging: boolean;
  isFileError: boolean;
  errorMsg: string;
  fileInputRef: RefObject<HTMLInputElement | null>;
  onDragOver: (e: DragEvent) => void;
  onDragLeave: () => void;
  onDrop: (e: DragEvent) => void;
  onFileChange: (e: ChangeEvent<HTMLInputElement>) => void;
  onRemoveFile: () => void;
  isParsing: boolean;
  isAiEnabled: boolean;
  canManageAiSettings: boolean;
  parsedBanner: { count: number } | null;
  onParseCv: () => void;
  onUndoParse: () => void;
  onPreviewFile?: () => void;
}

export function CandidateCvUploadZone({
  selectedFile,
  isDragging,
  isFileError,
  errorMsg,
  fileInputRef,
  onDragOver,
  onDragLeave,
  onDrop,
  onFileChange,
  onRemoveFile,
  isParsing,
  isAiEnabled,
  canManageAiSettings,
  parsedBanner,
  onParseCv,
  onUndoParse,
  onPreviewFile,
}: CandidateCvUploadZoneProps) {
  const { t } = useI18n();

  return (
    <div className="space-y-2.5">
      <FileUploadDropzone
        id="candidate-new-cv-input"
        fileInputRef={fileInputRef}
        accept=".pdf"
        selectedFile={selectedFile}
        isDragging={isDragging}
        emptyTitle={t("candidates.dropCv")}
        emptyHint={t("candidates.dropCvHint")}
        selectedMeta={
          selectedFile ? (
            <>
              <CheckCircle2 className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>
                {t("candidates.cvAttached", {
                  size: formatFileSize(selectedFile.size),
                })}
              </span>
            </>
          ) : null
        }
        inputAriaLabel={t("candidates.chooseFile")}
        removeAriaLabel={t("candidates.removeFile")}
        invalid={isFileError}
        describedBy={
          isFileError && errorMsg ? "candidate-new-error" : undefined
        }
        removeDisabled={isParsing}
        onFileChange={onFileChange}
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
        onRemoveFile={onRemoveFile}
        selectedFooter={
          <>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                data-testid="parse-cv-ai-btn"
                disabled={isParsing || !isAiEnabled}
                onClick={onParseCv}
                className="h-8 gap-1.5 px-3 text-xs font-medium cursor-pointer disabled:cursor-not-allowed"
              >
                {isParsing ? (
                  <Loader2
                    className="h-3.5 w-3.5 animate-spin"
                    aria-hidden="true"
                  />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>
                  {isParsing
                    ? t("candidates.aiParse.parsing")
                    : t("candidates.aiParse.button")}
                </span>
              </Button>

              {onPreviewFile && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  data-testid="preview-cv-btn"
                  onClick={onPreviewFile}
                  className="h-8 gap-1.5 px-3 text-xs font-medium cursor-pointer"
                >
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t("common.preview")}</span>
                </Button>
              )}
            </div>

            {!isAiEnabled && (
              <p className="text-[11px] text-muted-foreground flex items-center gap-1.5 flex-wrap justify-center">
                <span>{t("candidates.aiParse.notConfiguredHint")}</span>
                {canManageAiSettings && (
                  <Link
                    href="/settings/integrations/ai"
                    className="font-medium text-primary underline underline-offset-2 hover:text-primary/80"
                  >
                    {t("candidates.aiParse.configureLink")}
                  </Link>
                )}
              </p>
            )}
          </>
        }
      />

      {parsedBanner && parsedBanner.count > 0 && (
        <div
          data-testid="ai-parse-filled-banner"
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200"
        >
          <div className="flex items-start gap-2 min-w-0 flex-1">
            <CheckCircle2
              className="h-3.5 w-3.5 mt-0.5 text-emerald-600 dark:text-emerald-400 shrink-0"
              aria-hidden="true"
            />
            <span className="leading-snug">
              {t("candidates.aiParse.filledBanner", {
                count: parsedBanner.count,
              })}
            </span>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            data-testid="undo-parse-cv-btn"
            onClick={onUndoParse}
            className="h-7 px-2 text-xs gap-1 shrink-0 text-emerald-900 hover:bg-emerald-100 dark:text-emerald-200 dark:hover:bg-emerald-900/40 cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            <span>{t("candidates.aiParse.undoButton")}</span>
          </Button>
        </div>
      )}
    </div>
  );
}
