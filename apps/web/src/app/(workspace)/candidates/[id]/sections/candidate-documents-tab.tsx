import type { ChangeEvent, RefObject } from "react";
import { CandidateDocumentsList } from "@/components/candidates/shared/candidate-documents-list";
import type { CandidateDocument } from "@/types";

interface CandidateDocumentsTabProps {
  documents: CandidateDocument[];
  isUploadingDoc: boolean;
  docInputRef: RefObject<HTMLInputElement | null>;
  onDocumentUpload: (e: ChangeEvent<HTMLInputElement>) => void;
  onPreviewDoc: (doc: CandidateDocument) => void;
  onDownloadDoc: (url: string, filename?: string, appId?: string) => void;
  onDeleteDoc: (doc: CandidateDocument) => void;
  hideUploadButton?: boolean;
}

export function CandidateDocumentsTab({
  documents,
  isUploadingDoc,
  docInputRef,
  onDocumentUpload,
  onPreviewDoc,
  onDownloadDoc,
  onDeleteDoc,
  hideUploadButton,
}: CandidateDocumentsTabProps) {
  return (
    <CandidateDocumentsList
      documents={documents}
      isUploading={isUploadingDoc}
      docInputRef={docInputRef}
      inputId="candidate-detail-doc-upload"
      onDocumentUpload={onDocumentUpload}
      onPreviewDoc={onPreviewDoc}
      onDownloadDoc={onDownloadDoc}
      onDeleteDoc={onDeleteDoc}
      hideUploadButton={hideUploadButton}
      density="default"
    />
  );
}
