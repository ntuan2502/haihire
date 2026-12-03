"use client";

import { CandidateDocumentsList } from "@/components/candidates/shared/candidate-documents-list";
import type { CandidateDocument } from "@/types";

export interface CandidateDrawerDocumentsTabProps {
  documents: CandidateDocument[];
  onPreviewDoc: (doc: CandidateDocument) => void;
  onDownloadDoc: (
    docUrl: string,
    docName?: string,
    appId?: string,
  ) => Promise<void>;
  onDeleteDoc: (doc: CandidateDocument) => void;
  onUploadDoc: (file: File) => Promise<void>;
  isUploading: boolean;
}

export function CandidateDrawerDocumentsTab({
  documents,
  onPreviewDoc,
  onDownloadDoc,
  onDeleteDoc,
  onUploadDoc,
  isUploading,
}: CandidateDrawerDocumentsTabProps) {
  return (
    <CandidateDocumentsList
      documents={documents}
      isUploading={isUploading}
      inputId="drawer-doc-upload"
      onUploadFile={onUploadDoc}
      onPreviewDoc={onPreviewDoc}
      onDownloadDoc={onDownloadDoc}
      onDeleteDoc={onDeleteDoc}
      density="compact"
    />
  );
}
