"use client";

import type { ChangeEvent, DragEvent, RefObject } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  UploadCloud,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  CustomSelect,
  type CustomSelectOption,
} from "@/components/shared/custom-select";
import { useI18n } from "@/i18n";
import type { Job } from "@/types";
import { cn } from "@/lib/utils";

export interface ImportStepUploadProps {
  selectedFile: File | null;
  rowCount: number;
  columnCount: number;
  hasEncodingWarning: boolean;
  errorMsg: string;
  isDragging: boolean;
  fileInputRef: RefObject<HTMLInputElement | null>;
  onDragOver: (e: DragEvent) => void;
  onDragLeave: () => void;
  onDrop: (e: DragEvent) => void;
  onFileChange: (e: ChangeEvent<HTMLInputElement>) => void;
  onRemoveFile: () => void;
  onDownloadTemplate: () => void;
  jobs: Job[];
  selectedJobId: string;
  onSelectJobId: (jobId: string) => void;
  canAttachToJob: boolean;
  onContinue: () => void;
}

export function ImportStepUpload({
  selectedFile,
  rowCount,
  columnCount,
  hasEncodingWarning,
  errorMsg,
  isDragging,
  fileInputRef,
  onDragOver,
  onDragLeave,
  onDrop,
  onFileChange,
  onRemoveFile,
  onDownloadTemplate,
  jobs,
  selectedJobId,
  onSelectJobId,
  canAttachToJob,
  onContinue,
}: ImportStepUploadProps) {
  const { t } = useI18n();

  const jobOptions: CustomSelectOption<string>[] = [
    { value: "", label: t("candidates.import.upload.poolOption") },
    ...jobs.map((job) => ({
      value: job.id,
      label: job.title,
    })),
  ];

  return (
    <div className="space-y-6">
      {/* Dashed Upload Dropzone */}
      <div
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
        className={cn(
          "rounded-xl border-2 border-dashed px-6 py-12 text-center transition-colors",
          isDragging
            ? "border-primary bg-accent/50"
            : selectedFile && !errorMsg
              ? "border-emerald-300 bg-emerald-50/30 dark:border-emerald-900/40 dark:bg-emerald-950/20"
              : "border-border bg-card",
        )}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,text/csv"
          data-testid="csv-import-file-input"
          aria-label={t("candidates.import.upload.browseAction")}
          onChange={onFileChange}
          className="hidden"
        />

        {selectedFile && !errorMsg ? (
          <div className="flex flex-col items-center justify-center space-y-2.5">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-100 text-emerald-600 dark:bg-emerald-900/50 dark:text-emerald-400">
              <FileSpreadsheet className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="flex items-center gap-2 max-w-full">
              <span className="text-sm font-semibold text-foreground truncate">
                {selectedFile.name}
              </span>
              <button
                type="button"
                data-testid="remove-csv-file-btn"
                onClick={onRemoveFile}
                aria-label={t("candidates.removeFile")}
                title={t("candidates.removeFile")}
                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:text-destructive hover:bg-accent cursor-pointer shrink-0"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <p className="text-xs text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5 font-medium">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {t("candidates.import.upload.rowsDetected", {
                  rows: rowCount,
                  columns: columnCount,
                })}
              </span>
            </p>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center space-y-2">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl text-muted-foreground">
              <UploadCloud
                className="h-7 w-7 stroke-[1.75]"
                aria-hidden="true"
              />
            </div>
            <p className="text-sm font-medium text-foreground">
              <span>{t("candidates.import.upload.dropTitle")} </span>
              <button
                type="button"
                data-testid="browse-csv-btn"
                onClick={() => fileInputRef.current?.click()}
                className="font-semibold text-primary hover:underline underline-offset-2 cursor-pointer"
              >
                {t("candidates.import.upload.browseAction")}
              </button>
            </p>
            <p className="text-xs text-muted-foreground">
              {t("candidates.import.upload.hint")}
            </p>
          </div>
        )}
      </div>

      {/* Download Sample Template & Encoding Warning */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button
          type="button"
          variant="outline"
          size="sm"
          data-testid="download-csv-template-btn"
          onClick={onDownloadTemplate}
          className="h-8 gap-1.5 px-3 text-xs font-medium cursor-pointer"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{t("candidates.import.upload.downloadTemplate")}</span>
        </Button>
      </div>

      {hasEncodingWarning && (
        <div
          data-testid="csv-encoding-warning"
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-amber-300 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
        >
          <AlertTriangle
            className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <span>{t("candidates.import.upload.encodingWarning")}</span>
        </div>
      )}

      {errorMsg && (
        <div
          id="csv-import-error"
          role="alert"
          className="rounded-lg border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-xs font-medium text-destructive"
        >
          {errorMsg}
        </div>
      )}

      {/* Optional Job Assignment */}
      {canAttachToJob && (
        <div className="space-y-1.5 max-w-md">
          <label
            htmlFor="import-job-select-trigger"
            className="text-xs font-semibold text-foreground flex items-center gap-1.5"
          >
            <span>{t("candidates.import.upload.jobQuestion")}</span>
            <span className="font-normal text-muted-foreground">
              ({t("common.optional")})
            </span>
          </label>
          <CustomSelect
            id="import-job-select"
            aria-label={t("candidates.import.upload.jobQuestion")}
            value={selectedJobId}
            onChange={onSelectJobId}
            options={jobOptions}
            className="w-full"
            triggerClassName="h-9 text-xs font-normal bg-card"
          />
          <p className="text-[11px] text-muted-foreground leading-relaxed">
            {t("candidates.import.upload.jobHelper")}
          </p>
        </div>
      )}

      {/* Continue Action */}
      <div>
        <Button
          type="button"
          data-testid="import-continue-btn"
          disabled={!selectedFile || rowCount === 0 || Boolean(errorMsg)}
          onClick={onContinue}
          className="h-9 px-4 text-xs font-semibold gap-1.5 cursor-pointer"
        >
          <span>{t("candidates.import.upload.continueAction")}</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}
