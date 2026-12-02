"use client";

import type { ChangeEvent, DragEvent, RefObject } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Download,
  FileSpreadsheet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  CustomSelect,
  type CustomSelectOption,
} from "@/components/shared/custom-select";
import { FileUploadDropzone } from "@/components/shared/file-upload-dropzone";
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
    <div className="space-y-6">
      <FileUploadDropzone
        id="csv-import-file-input"
        fileInputRef={fileInputRef}
        accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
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
        emptyHint={t("candidates.import.upload.hint")}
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

      {/* Download Sample Templates */}
      <div className="flex flex-wrap items-center gap-2.5">
        <Button
          type="button"
          variant="outline"
          size="sm"
          data-testid="download-xlsx-template-btn"
          onClick={onDownloadXlsxTemplate}
          className="h-8 gap-1.5 px-3 text-xs font-medium cursor-pointer"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{t("candidates.import.upload.downloadXlsxTemplate")}</span>
        </Button>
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

      {/* Worksheet Selector (Multi-sheet XLSX workbooks) */}
      {selectedFile && sheetNames.length > 1 && (
        <div className="space-y-1.5 max-w-md">
          <label
            htmlFor="import-sheet-select-trigger"
            className="text-xs font-semibold text-foreground block"
          >
            {t("candidates.import.upload.sheetLabel")}
          </label>
          <CustomSelect
            id="import-sheet-select"
            aria-label={t("candidates.import.upload.sheetLabel")}
            value={String(selectedSheetIndex)}
            onChange={(val) => onSelectSheetIndex(Number(val))}
            options={sheetOptions}
            className="w-full"
            triggerClassName="h-9 text-xs font-normal bg-card"
          />
          <p className="text-[11px] text-muted-foreground leading-relaxed">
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
          disabled={
            !selectedFile ||
            isParsingFile ||
            rowCount === 0 ||
            Boolean(errorMsg)
          }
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
