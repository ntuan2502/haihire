"use client";

import type { ChangeEvent, DragEvent, RefObject } from "react";
import { CANDIDATE_IMPORT_MAX_FILE_MB } from "@haihire/shared";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Download,
  FileSpreadsheet,
} from "lucide-react";
import {
  AppButton,
  CustomSelect,
  type CustomSelectOption,
  FileUploadDropzone,
} from "@/components/shared";
import { useI18n } from "@/i18n";
import { formatFileSize } from "@/lib/utils";
import type { Job } from "@/types";

export interface ImportStepUploadProps {
  selectedFile: File | null;
  rowCount: number;
  columnCount: number;
  hasEncodingWarning: boolean;
  errorMsg: string;
  isDragging: boolean;
  isParsingFile?: boolean;
  sheetNames: string[];
  selectedSheetIndex: number;
  onSelectSheetIndex: (index: number) => void;
  fileInputRef: RefObject<HTMLInputElement | null>;
  onDragOver: (e: DragEvent) => void;
  onDragLeave: () => void;
  onDrop: (e: DragEvent) => void;
  onFileChange: (e: ChangeEvent<HTMLInputElement>) => void;
  onRemoveFile: () => void;
  onDownloadTemplate: () => void;
  onDownloadXlsxTemplate: () => void;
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
  isParsingFile = false,
  sheetNames,
  selectedSheetIndex,
  onSelectSheetIndex,
  fileInputRef,
  onDragOver,
  onDragLeave,
  onDrop,
  onFileChange,
  onRemoveFile,
  onDownloadTemplate,
  onDownloadXlsxTemplate,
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

  const sheetOptions: CustomSelectOption<string>[] = sheetNames.map(
    (name, index) => ({
      value: String(index),
      label: name,
    }),
  );

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_380px] 2xl:grid-cols-[minmax(0,1fr)_440px] gap-6 items-start">
      {/* Left Column: Dropzone, sheet selector, warnings/errors */}
      <div className="space-y-4 min-w-0">
        <FileUploadDropzone
          id="csv-import-file-input"
          fileInputRef={fileInputRef}
          accept=".csv,.xlsx"
          selectedFile={
            selectedFile && (!errorMsg || sheetNames.length > 1)
              ? selectedFile
              : null
          }
          isDragging={isDragging}
          selectedIcon={FileSpreadsheet}
          emptyTitle={
            <>
              {t("candidates.import.upload.dropTitle")}{" "}
              <span className="text-primary">
                {t("candidates.import.upload.browseAction")}
              </span>
            </>
          }
          emptyHint={t("candidates.import.upload.hint", {
            size: CANDIDATE_IMPORT_MAX_FILE_MB,
          })}
          selectedMeta={
            <>
              <CheckCircle2 className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>
                {t("candidates.import.upload.rowsDetected", {
                  rows: rowCount,
                  columns: columnCount,
                })}
                {selectedFile ? ` · ${formatFileSize(selectedFile.size)}` : ""}
              </span>
            </>
          }
          inputAriaLabel={t("candidates.import.upload.browseAction")}
          removeAriaLabel={t("candidates.removeFile")}
          describedBy={errorMsg ? "csv-import-error" : undefined}
          invalid={Boolean(errorMsg)}
          inputTestId="csv-import-file-input"
          removeTestId="remove-csv-file-btn"
          onFileChange={onFileChange}
          onDragOver={onDragOver}
          onDragLeave={onDragLeave}
          onDrop={onDrop}
          onRemoveFile={onRemoveFile}
        />

        {/* Worksheet Selector (Multi-sheet XLSX workbooks) */}
        {selectedFile && sheetNames.length > 1 && (
          <div className="space-y-1.5 w-full max-w-md">
            <label
              htmlFor="import-sheet-select-trigger"
              className="text-xs font-semibold text-foreground block"
            >
              {t("candidates.import.upload.sheetLabel")}
            </label>
            <CustomSelect
              id="import-sheet-select"
              value={String(selectedSheetIndex)}
              onChange={(val) => onSelectSheetIndex(Number(val))}
              options={sheetOptions}
              className="w-full"
              triggerClassName="bg-card"
            />
            <p className="text-xs text-muted-foreground leading-relaxed">
              {t("candidates.import.upload.sheetHelper")}
            </p>
          </div>
        )}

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
      </div>

      {/* Right Column: Templates, Optional Job Assignment, Continue Action */}
      <div className="rounded-xl border border-border bg-card p-5 shadow-xs space-y-5 xl:sticky xl:top-20">
        {/* Download Sample Templates */}
        <div className="flex flex-wrap items-center gap-2">
          <AppButton
            type="button"
            variant="outline"
            icon={Download}
            data-testid="download-xlsx-template-btn"
            onClick={onDownloadXlsxTemplate}
          >
            {t("candidates.import.upload.downloadXlsxTemplate")}
          </AppButton>
          <AppButton
            type="button"
            variant="outline"
            icon={Download}
            data-testid="download-csv-template-btn"
            onClick={onDownloadTemplate}
          >
            {t("candidates.import.upload.downloadTemplate")}
          </AppButton>
        </div>

        {/* Optional Job Assignment */}
        {canAttachToJob && (
          <div className="space-y-1.5 w-full border-t border-border pt-4">
            <label
              htmlFor="import-job-select-trigger"
              className="text-xs font-semibold text-foreground flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5"
            >
              <span>{t("candidates.import.upload.jobQuestion")}</span>
              <span className="font-normal text-muted-foreground">
                ({t("common.optional")})
              </span>
            </label>
            <CustomSelect
              id="import-job-select"
              searchable
              value={selectedJobId}
              onChange={onSelectJobId}
              options={jobOptions}
              className="w-full"
              triggerClassName="bg-card"
            />
            <p className="text-xs text-muted-foreground leading-relaxed">
              {t("candidates.import.upload.jobHelper")}
            </p>
          </div>
        )}

        {/* Continue Action */}
        <div className="border-t border-border pt-4 flex justify-end">
          <AppButton
            type="button"
            icon={ArrowRight}
            data-testid="import-continue-btn"
            disabled={
              !selectedFile ||
              isParsingFile ||
              rowCount === 0 ||
              Boolean(errorMsg)
            }
            onClick={onContinue}
          >
            {t("candidates.import.upload.continueAction")}
          </AppButton>
        </div>
      </div>
    </div>
  );
}
