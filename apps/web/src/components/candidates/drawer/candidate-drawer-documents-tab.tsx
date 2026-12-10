"use client";

import type { RefObject } from "react";
import { CandidateDocumentsList } from "@/components/candidates/shared/candidate-documents-list";
import type { CandidateDocument } from "@/types";

export interface CandidateDrawerDocumentsTabProps {
  documents: CandidateDocument[];
  docInputRef?: RefObject<HTMLInputElement | null>;
  onPreviewDoc: (doc: CandidateDocument) => void;
  onDownloadDoc: (
    docUrl: string,
    docName?: string,
    appId?: string,
  ) => Promise<void>;
  onDeleteDoc: (doc: CandidateDocument) => void;
  onUploadDoc: (file: File) => Promise<void>;
  isUploading: boolean;
  hideUploadButton?: boolean;
}

export function CandidateDrawerDocumentsTab({
  documents,
  docInputRef,
  onPreviewDoc,
  onDownloadDoc,
  onDeleteDoc,
  onUploadDoc,
  isUploading,
  hideUploadButton,
}: CandidateDrawerDocumentsTabProps) {
  return (
    <CandidateDocumentsList
      documents={documents}
      isUploading={isUploading}
      docInputRef={docInputRef}
      inputId="drawer-doc-upload"
      onUploadFile={onUploadDoc}
      onPreviewDoc={onPreviewDoc}
      onDownloadDoc={onDownloadDoc}
      onDeleteDoc={onDeleteDoc}
      hideUploadButton={hideUploadButton}
      density="compact"
    />
  );
}
