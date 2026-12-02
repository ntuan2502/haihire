"use client";

import type { ChangeEvent, DragEvent, RefObject } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Eye,
  EyeOff,
  FileText,
  Loader2,
  RotateCcw,
  Sparkles,
  UploadCloud,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n";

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
  isPreviewOpen?: boolean;
  onTogglePreview?: () => void;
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
  isPreviewOpen = false,
  onTogglePreview,
}: CandidateCvUploadZoneProps) {
  const { t } = useI18n();

  return (
    <div className="space-y-2.5">
      <div
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
        className={`rounded-xl border-2 border-dashed p-7 text-center transition-colors ${
          isDragging
            ? "border-primary bg-accent/50"
            : selectedFile
              ? "border-emerald-300 bg-emerald-50/30 dark:border-emerald-900/40 dark:bg-emerald-950/20"
              : "border-border bg-muted/30"
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf"
          aria-label={t("candidates.chooseFile")}
          aria-invalid={isFileError || undefined}
          aria-describedby={
            isFileError && errorMsg ? "candidate-new-error" : undefined
          }
          onChange={onFileChange}
          className="hidden"
        />

        {selectedFile ? (
          <div className="flex flex-col items-center justify-center space-y-2.5 max-w-full">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 dark:bg-emerald-900/50 text-emerald-600 dark:text-emerald-400">
              <FileText className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="flex items-center gap-2 max-w-full min-w-0">
              <span className="text-xs font-semibold text-foreground truncate min-w-0">
                {selectedFile.name}
              </span>
              <button
                type="button"
                disabled={isParsing}
                onClick={onRemoveFile}
                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:text-destructive hover:bg-accent cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                aria-label={t("candidates.removeFile")}
                title={t("candidates.removeFile")}
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
            <p className="text-[11px] text-emerald-600 dark:text-emerald-400 flex items-center gap-1 font-medium">
              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
              {t("candidates.cvAttached", {
                size: (selectedFile.size / 1024).toFixed(0),
              })}
            </p>

            <div className="flex flex-col items-center gap-1.5 pt-1">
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

                {onTogglePreview && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    data-testid="toggle-cv-preview-btn"
                    onClick={onTogglePreview}
                    className="h-8 gap-1.5 px-3 text-xs font-medium cursor-pointer"
                  >
                    {isPreviewOpen ? (
                      <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>
                      {isPreviewOpen
                        ? t("candidates.cvPreview.hide")
                        : t("candidates.cvPreview.show")}
                    </span>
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
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center space-y-1.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-muted text-muted-foreground mb-1">
              <UploadCloud className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2 className="text-xs font-semibold text-foreground">
              {t("candidates.dropCv")}
            </h2>
            <p className="text-[11px] text-muted-foreground max-w-sm">
              {t("candidates.dropCvHint")}
            </p>
            <button
              type="button"
              aria-describedby={
                isFileError && errorMsg ? "candidate-new-error" : undefined
              }
              onClick={() => fileInputRef.current?.click()}
              className="mt-2.5 inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-1.5 text-xs font-medium text-foreground shadow-xs hover:bg-accent transition-colors cursor-pointer"
            >
              {t("candidates.chooseFile")}
            </button>
          </div>
        )}
      </div>

      {parsedBanner && parsedBanner.count > 0 && (
        <div
          data-testid="ai-parse-filled-banner"
          className="flex items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200"
        >
          <div className="flex items-center gap-2 min-w-0">
            <CheckCircle2
              className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0"
              aria-hidden="true"
            />
            <span className="truncate">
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
