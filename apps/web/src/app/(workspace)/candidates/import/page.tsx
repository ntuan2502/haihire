"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { ImportStepper } from "@/components/candidates/import/import-stepper";
import { ImportStepUpload } from "@/components/candidates/import/import-step-upload";
import { ImportStepMapColumns } from "@/components/candidates/import/import-step-map-columns";
import { ImportStepReview } from "@/components/candidates/import/import-step-review";
import { ImportStepDone } from "@/components/candidates/import/import-step-done";
import { useCandidateImportFlow } from "./use-candidate-import-flow";

export default function ImportCandidatesPage() {
  const flow = useCandidateImportFlow();

  return (
    <div className="flex-1 w-full p-4 sm:p-6 space-y-6">
      <div>
        <Link
          href="/candidates"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{flow.t("candidates.import.backToCandidates")}</span>
        </Link>
      </div>

      <div className="space-y-4">
        <h1 className="text-lg sm:text-2xl font-bold text-foreground tracking-tight">
          {flow.t("candidates.import.title")}
        </h1>
        <ImportStepper currentStep={flow.step} />
      </div>

      {flow.step === 1 && (
        <ImportStepUpload
          selectedFile={flow.selectedFile}
          rowCount={flow.rawRows.length}
          columnCount={flow.headers.length}
          hasEncodingWarning={flow.hasEncodingWarning}
          errorMsg={flow.uploadError}
          isDragging={flow.isDragging}
          isParsingFile={flow.isParsingFile}
          sheetNames={flow.workbookSheets.map((s) => s.name)}
          selectedSheetIndex={flow.selectedSheetIndex}
          onSelectSheetIndex={(idx) =>
            flow.applySheetSelection(flow.workbookSheets, idx)
          }
          fileInputRef={flow.fileInputRef}
          onDragOver={flow.handleDragOver}
          onDragLeave={flow.handleDragLeave}
          onDrop={flow.handleDrop}
          onFileChange={flow.handleFileChange}
          onRemoveFile={flow.handleRemoveFile}
          onDownloadTemplate={flow.handleDownloadTemplate}
          onDownloadXlsxTemplate={() => void flow.handleDownloadXlsxTemplate()}
          jobs={flow.jobs}
          selectedJobId={flow.selectedJobId}
          onSelectJobId={flow.selectJobId}
          canAttachToJob={flow.canCreateApplication}
          onContinue={() => flow.setStep(2)}
        />
      )}

      {flow.step === 2 && (
        <ImportStepMapColumns
          headers={flow.headers}
          sampleRows={flow.rawRows.slice(0, 3)}
          columnMapping={flow.columnMapping}
          onChangeMapping={flow.updateColumnMapping}
          hasSelectedJob={Boolean(flow.selectedJobId)}
          isPreviewLoading={flow.isProcessing}
          onBack={() => flow.setStep(1)}
          onContinue={() => void flow.handleRunPreview()}
        />
      )}

      {flow.step === 3 && (
        <ImportStepReview
          previewRows={flow.previewRows}
          hasSelectedJob={Boolean(flow.selectedJobId)}
          canUpdateCandidate={flow.canUpdateCandidate}
          duplicateStrategy={flow.duplicateStrategy}
          onChangeDuplicateStrategy={flow.changeDuplicateStrategy}
          attachExistingToJob={flow.attachExistingToJob}
          onChangeAttachExistingToJob={flow.setAttachExistingToJob}
          isProcessing={flow.isProcessing}
          progress={flow.progress}
          errorMsg={flow.reviewError}
          onDownloadErrorRows={flow.handleDownloadPreviewErrors}
          onBack={() => flow.setStep(2)}
          onCommit={() => void flow.handleCommitImport()}
        />
      )}

      {flow.step === 4 && flow.doneSummary && (
        <ImportStepDone
          summary={flow.doneSummary}
          selectedJobId={flow.selectedJobId}
          failedRowCount={flow.failedRows.length}
          onDownloadFailedRows={() =>
            flow.handleDownloadErrorCsv(flow.failedRows)
          }
          onReset={flow.handleReset}
        />
      )}
    </div>
  );
}
