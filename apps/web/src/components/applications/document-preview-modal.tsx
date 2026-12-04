"use client";

import { useState } from "react";
import { Download, ExternalLink } from "lucide-react";
import type { CandidateDocument } from "@/types";
import {
  AppButton,
  appButtonVariants,
  PreviewModal,
} from "@/components/shared";
import { AuthenticatedDocumentViewer } from "@/components/shared/authenticated-document-viewer";
import { cn } from "@/lib/utils";
import { useI18n } from "@/i18n";

interface DocumentPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  document?: CandidateDocument | null;
  localFile?: File | null;
  appId?: string;
  candidateId?: string;
  onDownload?: (
    url: string,
    filename?: string,
    appId?: string,
  ) => Promise<void> | void;
}

export function DocumentPreviewModal({
  isOpen,
  onClose,
  document,
  localFile,
  appId,
  candidateId,
  onDownload,
}: DocumentPreviewModalProps) {
  const { t } = useI18n();
  const [isDownloading, setIsDownloading] = useState(false);
  const [previewSrc, setPreviewSrc] = useState<string | null>(null);

  const handleClose = () => {
    setPreviewSrc(null);
    onClose();
  };

  const handleDownloadClick = async () => {
    if (!document || !onDownload || isDownloading) return;
    try {
      setIsDownloading(true);
      await onDownload(
        document.url,
        document.name,
        document.sourceApplicationId || appId,
      );
    } finally {
      setIsDownloading(false);
    }
  };

  const hasTarget = Boolean(document || localFile);

  return (
    <PreviewModal
      isOpen={Boolean(isOpen && hasTarget)}
      onClose={handleClose}
      title={localFile?.name || document?.name || t("common.details")}
      size="xl"
      height="h-[90dvh]"
      allowMaximize={true}
      headerActions={
        hasTarget ? (
          <div className="flex items-center gap-1.5">
            {previewSrc && (
              <a
                href={previewSrc}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={t("candidates.openInNewTab")}
                title={t("candidates.openInNewTab")}
                className={cn(
                  appButtonVariants({ variant: "outline", size: "sm" }),
                  "px-2.5 sm:px-3 shadow-2xs",
                )}
              >
                <ExternalLink
                  className="h-3.5 w-3.5 text-muted-foreground shrink-0"
                  aria-hidden="true"
                />
                <span className="hidden sm:inline">
                  {t("candidates.openInNewTab")}
                </span>
              </a>
            )}
            {document && onDownload && (
              <AppButton
                type="button"
                variant="outline"
                size="sm"
                icon={Download}
                pending={isDownloading}
                onClick={handleDownloadClick}
                aria-label={t("common.download")}
                title={t("common.download")}
                className="px-2.5 sm:px-3 shadow-2xs"
              >
                <span className="hidden sm:inline">{t("common.download")}</span>
              </AppButton>
            )}
          </div>
        ) : undefined
      }
      contentClassName="flex-1 w-full overflow-hidden"
    >
      {hasTarget && (
        <div className="flex-1 w-full h-full bg-muted/40 overflow-hidden relative">
          <AuthenticatedDocumentViewer
            document={document}
            localFile={localFile}
            applicationId={appId}
            candidateId={candidateId}
            onDownload={onDownload}
            onPreviewSrcChange={setPreviewSrc}
          />
        </div>
      )}
    </PreviewModal>
  );
}
