"use client";

import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import {
  CANDIDATE_IMPORT_MAX_COLUMNS,
  CANDIDATE_IMPORT_MAX_ROWS,
  autoMapCsvHeaders,
  chunkCandidateImportRows,
  escapeCsvCell,
  generateCandidateImportTemplateCsv,
  importCandidateRowSchema,
  type CandidateImportDuplicateStrategy,
  type CandidateImportErrorCode,
  type CandidateImportFieldKey,
  type CandidateImportPreviewRowResult,
  type ImportCandidateRowInput,
} from "@haihire/shared";
import { useAuth } from "@/context/auth-context";
import { usePermissionState } from "@/hooks/use-has-permission";
import {
  useAllJobs,
  useCommitCandidateImportMutation,
  usePreviewCandidateImportMutation,
} from "@/hooks/use-queries";
import {
  ImportStepper,
  type CandidateImportStep,
} from "@/components/candidates/import/import-stepper";
import { ImportStepUpload } from "@/components/candidates/import/import-step-upload";
import { ImportStepMapColumns } from "@/components/candidates/import/import-step-map-columns";
import { ImportStepReview } from "@/components/candidates/import/import-step-review";
import {
  ImportStepDone,
  type ImportSummaryTotals,
} from "@/components/candidates/import/import-step-done";
import { useI18n } from "@/i18n";
import { getApiErrorMessage } from "@/lib/api-error";
import {
  downloadCandidateImportTemplateXlsx,
  parseCandidateImportFile,
  type CandidateImportUploadErrorCode,
  type ParsedImportSheet,
} from "@/lib/candidate-import-file";
import { toast } from "@/lib/toast";

interface FailedCsvRow {
  rowNumber: number;
  email: string;
  reason: string;
}

function downloadCsvBlob(filename: string, content: string): void {
  const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.URL.revokeObjectURL(url);
}

function buildMappedRowInput(
  rawRow: string[],
  rowNumber: number,
  columnMapping: Record<number, CandidateImportFieldKey>,
): ImportCandidateRowInput {
  const mapped: ImportCandidateRowInput = {
    rowNumber,
    firstName: "",
    lastName: "",
    email: "",
  };

  Object.entries(columnMapping).forEach(([colIdxStr, field]) => {
    if (!field || field === "ignore") return;
    const value = (rawRow[Number(colIdxStr)] ?? "").trim();
    if (!value) return;

    switch (field) {
      case "firstName":
        mapped.firstName = value;
        break;
      case "lastName":
        mapped.lastName = value;
        break;
      case "fullName":
        mapped.fullName = value;
        break;
      case "displayName":
        mapped.displayName = value;
        break;
      case "email":
        mapped.email = value;
        break;
      case "phone":
        mapped.phone = value;
        break;
      case "gender":
        mapped.gender = value;
        break;
      case "dateOfBirth":
        mapped.dateOfBirth = value;
        break;
      case "notes":
        mapped.notes = value;
        break;
      case "sourceChannel":
        mapped.sourceChannel = value;
        break;
    }
  });

  return mapped;
}

function ImportCandidatesPageContent() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { t } = useI18n();

  const canCreateCandidateState = usePermissionState("candidate:create");
  const canViewCandidateState = usePermissionState("candidate:view");
  const canCreateCandidate = canCreateCandidateState.allowed;
  const canViewCandidate = canViewCandidateState.allowed;
  const permLoading =
    canCreateCandidateState.isLoading || canViewCandidateState.isLoading;
  const canUpdateCandidate = usePermissionState("candidate:update").allowed;
  const canCreateApplication = usePermissionState("application:create").allowed;

  useEffect(() => {
    if (
      !authLoading &&
      !permLoading &&
      (!canCreateCandidate || !canViewCandidate)
    ) {
      router.replace("/candidates");
    }
  }, [authLoading, permLoading, canCreateCandidate, canViewCandidate, router]);

  const { data: jobs = [] } = useAllJobs(user?.organizationId);
  const previewMutation = usePreviewCandidateImportMutation();
  const commitMutation = useCommitCandidateImportMutation();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const uploadRequestRef = useRef(0);

  const [step, setStep] = useState<CandidateImportStep>(1);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isParsingFile, setIsParsingFile] = useState(false);
  const [workbookSheets, setWorkbookSheets] = useState<ParsedImportSheet[]>([]);
  const [selectedSheetIndex, setSelectedSheetIndex] = useState(0);
  const [headers, setHeaders] = useState<string[]>([]);
  const [rawRows, setRawRows] = useState<string[][]>([]);
  const [hasEncodingWarning, setHasEncodingWarning] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [selectedJobId, setSelectedJobId] = useState("");

  const [columnMapping, setColumnMapping] = useState<
    Record<number, CandidateImportFieldKey>
  >({});

  const [previewRows, setPreviewRows] = useState<
    CandidateImportPreviewRowResult[]
  >([]);
  const [previewedMappedRows, setPreviewedMappedRows] = useState<
    ImportCandidateRowInput[]
  >([]);
  const [duplicateStrategy, setDuplicateStrategy] =
    useState<CandidateImportDuplicateStrategy>("SKIP");
  const [attachExistingToJob, setAttachExistingToJob] = useState(true);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState<{
    processed: number;
    total: number;
  } | null>(null);
  const [reviewError, setReviewError] = useState("");

  const [doneSummary, setDoneSummary] = useState<ImportSummaryTotals | null>(
    null,
  );
  const [failedRows, setFailedRows] = useState<FailedCsvRow[]>([]);

  useEffect(() => {
    if (!canUpdateCandidate && duplicateStrategy === "UPDATE") {
      setDuplicateStrategy("SKIP");
    }
  }, [canUpdateCandidate, duplicateStrategy]);

  const clearParsedData = () => {
    setWorkbookSheets([]);
    setSelectedSheetIndex(0);
    setHeaders([]);
    setRawRows([]);
    setColumnMapping({});
    setPreviewRows([]);
    setPreviewedMappedRows([]);
  };

  const handleReset = () => {
    uploadRequestRef.current += 1;
    setStep(1);
    setSelectedFile(null);
    setIsParsingFile(false);
    clearParsedData();
    setHasEncodingWarning(false);
    setUploadError("");
    setDuplicateStrategy("SKIP");
    setAttachExistingToJob(true);
    setIsProcessing(false);
    setProgress(null);
    setReviewError("");
    setDoneSummary(null);
    setFailedRows([]);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const resolveUploadErrorMessage = (
    errorCode: CandidateImportUploadErrorCode,
    unclosedQuoteLine?: number,
  ): string => {
    switch (errorCode) {
      case "invalidType":
        return t("candidates.import.upload.invalidType");
      case "tooLarge":
        return t("candidates.import.upload.tooLarge");
      case "invalidXlsx":
        return t("candidates.import.upload.invalidXlsx");
      case "unclosedQuote":
        return t("candidates.import.upload.unclosedQuote", {
          line: unclosedQuoteLine ?? 1,
        });
      case "tooManyColumns":
        return t("candidates.import.upload.tooManyColumns", {
          max: CANDIDATE_IMPORT_MAX_COLUMNS,
        });
      case "tooManyRows":
        return t("candidates.import.upload.tooManyRows", {
          max: CANDIDATE_IMPORT_MAX_ROWS,
        });
      case "emptyFile":
        return t("candidates.import.upload.emptyCsv");
    }
  };

  const applySheetSelection = (sheets: ParsedImportSheet[], index: number) => {
    setSelectedSheetIndex(index);
    setPreviewRows([]);
    setPreviewedMappedRows([]);
    const sheet = sheets[index];
    if (!sheet) {
      setHeaders([]);
      setRawRows([]);
      setColumnMapping({});
      setUploadError(resolveUploadErrorMessage("emptyFile"));
      return;
    }
    if (sheet.exceededColumnLimit) {
      setHeaders([]);
      setRawRows([]);
      setColumnMapping({});
      setUploadError(resolveUploadErrorMessage("tooManyColumns"));
      return;
    }
    if (sheet.exceededRowLimit) {
      setHeaders([]);
      setRawRows([]);
      setColumnMapping({});
      setUploadError(resolveUploadErrorMessage("tooManyRows"));
      return;
    }
    if (sheet.headers.length === 0 || sheet.rows.length === 0) {
      setHeaders([]);
      setRawRows([]);
      setColumnMapping({});
      setUploadError(resolveUploadErrorMessage("emptyFile"));
      return;
    }
    setUploadError("");
    setHeaders(sheet.headers);
    setRawRows(sheet.rows);
    setColumnMapping(autoMapCsvHeaders(sheet.headers));
  };

  const processImportFile = async (file: File) => {
    const requestId = ++uploadRequestRef.current;
    setUploadError("");
    setHasEncodingWarning(false);
    setIsParsingFile(true);

    try {
      const parsed = await parseCandidateImportFile(file);
      if (requestId !== uploadRequestRef.current) return;

      if (!parsed.ok) {
        setSelectedFile(null);
        clearParsedData();
        setUploadError(
          resolveUploadErrorMessage(parsed.errorCode, parsed.unclosedQuoteLine),
        );
        return;
      }

      setSelectedFile(file);
      setHasEncodingWarning(parsed.hasEncodingWarning);
      setWorkbookSheets(parsed.sheets);
      applySheetSelection(parsed.sheets, parsed.defaultSheetIndex);
    } catch {
      if (requestId !== uploadRequestRef.current) return;
      setSelectedFile(null);
      clearParsedData();
      setUploadError(resolveUploadErrorMessage("invalidXlsx"));
    } finally {
      if (requestId === uploadRequestRef.current) {
        setIsParsingFile(false);
      }
    }
  };

  const handleDragOver = (e: DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e: DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files?.[0]) {
      void processImportFile(e.dataTransfer.files[0]);
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files?.[0]) {
      void processImportFile(e.target.files[0]);
    }
  };

  const handleRemoveFile = () => {
    uploadRequestRef.current += 1;
    setSelectedFile(null);
    setIsParsingFile(false);
    clearParsedData();
    setHasEncodingWarning(false);
    setUploadError("");
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleDownloadTemplate = () => {
    downloadCsvBlob(
      "haihire-candidates-template.csv",
      generateCandidateImportTemplateCsv(),
    );
  };

  const handleDownloadXlsxTemplate = async () => {
    try {
      await downloadCandidateImportTemplateXlsx();
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, t, "errors.generic"));
    }
  };

  const getErrorReasonText = (code: CandidateImportErrorCode): string =>
    t(`candidates.import.review.errorReasons.${code}`);

  const buildMappedRows = (): ImportCandidateRowInput[] =>
    rawRows.map((row, idx) => buildMappedRowInput(row, idx + 2, columnMapping));

  const handleRunPreview = async () => {
    if (isProcessing) return;
    const mappedRows = buildMappedRows();
    if (mappedRows.length === 0) return;

    const validForPreview: ImportCandidateRowInput[] = [];
    const localErrorRows: CandidateImportPreviewRowResult[] = [];
    for (const row of mappedRows) {
      if (importCandidateRowSchema.safeParse(row).success) {
        validForPreview.push(row);
      } else {
        localErrorRows.push({
          rowNumber: row.rowNumber,
          firstName: (row.firstName ?? "").slice(0, 120),
          lastName: (row.lastName ?? "").slice(0, 120),
          displayName: row.displayName ? row.displayName.slice(0, 120) : null,
          email: (row.email ?? "").slice(0, 255),
          phone: row.phone ? row.phone.slice(0, 50) : null,
          gender: null,
          dateOfBirth: null,
          status: "ERROR",
          errorCode: "FIELD_TOO_LONG",
          existingCandidateId: null,
          alreadyAppliedToJob: false,
          phoneWarning: false,
        });
      }
    }

    if (validForPreview.length === 0) {
      setPreviewedMappedRows(mappedRows);
      setPreviewRows(localErrorRows);
      setStep(3);
      return;
    }

    setIsProcessing(true);
    setReviewError("");
    setProgress({ processed: 0, total: validForPreview.length });

    try {
      const aggregated: CandidateImportPreviewRowResult[] = [...localErrorRows];
      const seenEmailsAcrossChunks = new Set<string>();
      const previewChunks = chunkCandidateImportRows(validForPreview);
      let processedCount = 0;

      for (const chunk of previewChunks) {
        const res = await previewMutation.mutateAsync({
          jobId: selectedJobId || null,
          rows: chunk,
        });

        for (const rowResult of res.rows) {
          if (rowResult.errorCode) {
            aggregated.push(rowResult);
            continue;
          }
          const lowerEmail = rowResult.email.trim().toLowerCase();
          if (lowerEmail && seenEmailsAcrossChunks.has(lowerEmail)) {
            aggregated.push({
              ...rowResult,
              status: "DUPLICATE_IN_FILE",
              errorCode: "DUPLICATE_IN_FILE",
              existingCandidateId: null,
              alreadyAppliedToJob: false,
            });
            continue;
          }
          if (lowerEmail) {
            seenEmailsAcrossChunks.add(lowerEmail);
          }
          aggregated.push(rowResult);
        }

        processedCount += chunk.length;
        setProgress({
          processed: processedCount,
          total: validForPreview.length,
        });
      }

      aggregated.sort((a, b) => a.rowNumber - b.rowNumber);
      setPreviewedMappedRows(mappedRows);
      setPreviewRows(aggregated);
      setStep(3);
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, t, "errors.generic"));
    } finally {
      setIsProcessing(false);
      setProgress(null);
    }
  };

  const handleDownloadErrorCsv = (rowsToExport: FailedCsvRow[]) => {
    const csvLines = [
      ["Row", "Email", "Reason"].map(escapeCsvCell).join(","),
      ...rowsToExport.map((item) =>
        [item.rowNumber, item.email, item.reason].map(escapeCsvCell).join(","),
      ),
    ];
    downloadCsvBlob(
      "haihire-import-errors.csv",
      `\uFEFF${csvLines.join("\r\n")}\r\n`,
    );
  };

  const handleDownloadPreviewErrors = () => {
    const items: FailedCsvRow[] = previewRows
      .filter((r) => r.status === "ERROR" && r.errorCode)
      .map((r) => ({
        rowNumber: r.rowNumber,
        email: r.email,
        reason: r.errorCode ? getErrorReasonText(r.errorCode) : "",
      }));
    handleDownloadErrorCsv(items);
  };

  const handleCommitImport = async () => {
    if (isProcessing || previewedMappedRows.length === 0) return;
    const mappedByRowNumber = new Map<number, ImportCandidateRowInput>();
    for (const r of previewedMappedRows) {
      mappedByRowNumber.set(r.rowNumber, r);
    }

    const actionableRows: ImportCandidateRowInput[] = [];
    let preSkippedInFile = 0;
    const preFailedRows: FailedCsvRow[] = [];

    for (const previewRow of previewRows) {
      if (previewRow.status === "DUPLICATE_IN_FILE") {
        preSkippedInFile++;
        continue;
      }
      if (previewRow.status === "ERROR") {
        preFailedRows.push({
          rowNumber: previewRow.rowNumber,
          email: previewRow.email,
          reason: previewRow.errorCode
            ? getErrorReasonText(previewRow.errorCode)
            : "",
        });
        continue;
      }
      const mapped = mappedByRowNumber.get(previewRow.rowNumber);
      if (mapped) {
        actionableRows.push(mapped);
      }
    }

    if (actionableRows.length === 0) return;

    setIsProcessing(true);
    setReviewError("");
    setProgress({ processed: 0, total: actionableRows.length });

    const totals: ImportSummaryTotals = {
      totalRows: previewRows.length,
      created: 0,
      updated: 0,
      skipped: preSkippedInFile,
      failed: preFailedRows.length,
      applicationsCreated: 0,
    };
    const commitFailed: FailedCsvRow[] = [...preFailedRows];

    try {
      const commitChunks = chunkCandidateImportRows(actionableRows);
      let processedCount = 0;

      for (let chunkIdx = 0; chunkIdx < commitChunks.length; chunkIdx++) {
        const chunk = commitChunks[chunkIdx];
        const isFinalBatch = chunkIdx === commitChunks.length - 1;

        const effectiveDuplicateStrategy = canUpdateCandidate
          ? duplicateStrategy
          : "SKIP";

        const res = await commitMutation.mutateAsync({
          jobId: selectedJobId || null,
          duplicateStrategy: effectiveDuplicateStrategy,
          attachExistingToJob,
          isFinalBatch,
          rows: chunk,
        });

        totals.created += res.summary.created;
        totals.updated += res.summary.updated;
        totals.skipped += res.summary.skipped;
        totals.failed += res.summary.failed;
        totals.applicationsCreated += res.summary.applicationsCreated;

        for (const r of res.rows) {
          if (
            r.outcome === "FAILED" ||
            (Boolean(r.errorCode) && r.outcome !== "SKIPPED")
          ) {
            commitFailed.push({
              rowNumber: r.rowNumber,
              email: r.email,
              reason: r.errorCode ? getErrorReasonText(r.errorCode) : "",
            });
          }
        }

        processedCount += chunk.length;
        setProgress({
          processed: processedCount,
          total: actionableRows.length,
        });
      }

      setDoneSummary(totals);
      setFailedRows(commitFailed);
      setStep(4);
    } catch (err: unknown) {
      const msg = getApiErrorMessage(err, t, "errors.generic");
      setReviewError(msg);
      toast.error(msg);
    } finally {
      setIsProcessing(false);
      setProgress(null);
    }
  };

  return (
    <div className="flex-1 w-full p-4 sm:p-6 space-y-6">
      <div>
        <Link
          href="/candidates"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{t("candidates.import.backToCandidates")}</span>
        </Link>
      </div>

      <div className="space-y-4">
        <h1 className="text-xl font-semibold text-foreground">
          {t("candidates.import.title")}
        </h1>
        <ImportStepper currentStep={step} />
      </div>

      {step === 1 && (
        <ImportStepUpload
          selectedFile={selectedFile}
          rowCount={rawRows.length}
          columnCount={headers.length}
          hasEncodingWarning={hasEncodingWarning}
          errorMsg={uploadError}
          isDragging={isDragging}
          isParsingFile={isParsingFile}
          sheetNames={workbookSheets.map((s) => s.name)}
          selectedSheetIndex={selectedSheetIndex}
          onSelectSheetIndex={(idx) => applySheetSelection(workbookSheets, idx)}
          fileInputRef={fileInputRef}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onFileChange={handleFileChange}
          onRemoveFile={handleRemoveFile}
          onDownloadTemplate={handleDownloadTemplate}
          onDownloadXlsxTemplate={() => void handleDownloadXlsxTemplate()}
          jobs={jobs}
          selectedJobId={selectedJobId}
          onSelectJobId={(jobId) => {
            setSelectedJobId(jobId);
            setPreviewRows([]);
            setPreviewedMappedRows([]);
          }}
          canAttachToJob={canCreateApplication}
          onContinue={() => setStep(2)}
        />
      )}

      {step === 2 && (
        <ImportStepMapColumns
          headers={headers}
          sampleRows={rawRows.slice(0, 3)}
          columnMapping={columnMapping}
          onChangeMapping={(colIdx, target) => {
            setColumnMapping((prev) => ({ ...prev, [colIdx]: target }));
            setPreviewRows([]);
            setPreviewedMappedRows([]);
          }}
          hasSelectedJob={Boolean(selectedJobId)}
          isPreviewLoading={isProcessing}
          onBack={() => setStep(1)}
          onContinue={() => void handleRunPreview()}
        />
      )}

      {step === 3 && (
        <ImportStepReview
          previewRows={previewRows}
          hasSelectedJob={Boolean(selectedJobId)}
          canUpdateCandidate={canUpdateCandidate}
          duplicateStrategy={duplicateStrategy}
          onChangeDuplicateStrategy={(strategy) => {
            if (strategy === "UPDATE" && !canUpdateCandidate) return;
            setDuplicateStrategy(strategy);
          }}
          attachExistingToJob={attachExistingToJob}
          onChangeAttachExistingToJob={setAttachExistingToJob}
          isProcessing={isProcessing}
          progress={progress}
          errorMsg={reviewError}
          onDownloadErrorRows={handleDownloadPreviewErrors}
          onBack={() => setStep(2)}
          onCommit={() => void handleCommitImport()}
        />
      )}

      {step === 4 && doneSummary && (
        <ImportStepDone
          summary={doneSummary}
          selectedJobId={selectedJobId}
          failedRowCount={failedRows.length}
          onDownloadFailedRows={() => handleDownloadErrorCsv(failedRows)}
          onReset={handleReset}
        />
      )}
    </div>
  );
}

export default function ImportCandidatesPage() {
  return <ImportCandidatesPageContent />;
}
