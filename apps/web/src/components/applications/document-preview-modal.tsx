"use client";

import { useState } from "react";
import { Download, ExternalLink, Maximize2, Minimize2 } from "lucide-react";
import type { CandidateDocument } from "@/types";
import {
  AppButton,
  appButtonVariants,
  PreviewModal,
  type MobileOverflowAction,
} from "@/components/shared";
import { AuthenticatedDocumentViewer } from "@/components/shared/authenticated-document-viewer";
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
      mobileHeaderActions={
        hasTarget
          ? ({ isMaximized, toggleMaximize }) => {
              const actions: MobileOverflowAction[] = [];
              if (previewSrc) {
                actions.push({
                  id: "open-in-new-tab",
                  label: t("candidates.openInNewTab"),
                  icon: ExternalLink,
                  href: previewSrc,
                  external: true,
                });
              }
              if (document && onDownload) {
                actions.push({
                  id: "download",
                  label: t("common.download"),
                  icon: Download,
                  disabled: isDownloading,
                  onSelect: () => {
                    void handleDownloadClick();
                  },
                });
              }
              actions.push({
                id: "maximize",
                label: isMaximized ? t("common.restore") : t("common.maximize"),
                icon: isMaximized ? Minimize2 : Maximize2,
                onSelect: toggleMaximize,
              });
              return actions;
            }
          : undefined
      }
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
                className={appButtonVariants({
                  variant: "outline",
                  size: "default",
                })}
              >
                <ExternalLink
                  className="text-muted-foreground shrink-0"
                  aria-hidden="true"
                />
                <span>{t("candidates.openInNewTab")}</span>
              </a>
            )}
            {document && onDownload && (
              <AppButton
                type="button"
                variant="outline"
                icon={Download}
                pending={isDownloading}
                onClick={handleDownloadClick}
                aria-label={t("common.download")}
                title={t("common.download")}
              >
                {t("common.download")}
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
