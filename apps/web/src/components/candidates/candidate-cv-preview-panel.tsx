"use client";

import { useEffect, useState } from "react";
import {
  AlertCircle,
  ExternalLink,
  FileText,
  Maximize2,
  X,
} from "lucide-react";
import {
  PdfCanvasViewer,
  PreviewModal,
  shouldUseCanvasPdfViewer,
} from "@/components/shared";
import { Button, buttonVariants } from "@/components/ui/button";
import { useI18n } from "@/i18n";
import { cn } from "@/lib/utils";

export interface CandidateCvPreviewPanelProps {
  file: File;
  previewUrl: string | null;
  isExpanded: boolean;
  onExpandChange: (open: boolean) => void;
  onHide: () => void;
  className?: string;
}

/**
 * Renders an inline desktop/mobile preview card for a locally uploaded PDF resume
 * along with an expandable modal view.
 */
export function CandidateCvPreviewPanel({
  file,
  previewUrl,
  isExpanded,
  onExpandChange,
  onHide,
  className,
}: CandidateCvPreviewPanelProps) {
  const { t } = useI18n();
  const [isMobilePdfEnv, setIsMobilePdfEnv] = useState(false);
  const [failedPreviewUrl, setFailedPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    setIsMobilePdfEnv(shouldUseCanvasPdfViewer());
  }, []);

  const previewError = Boolean(previewUrl && failedPreviewUrl === previewUrl);

  const openInNewTabLink = previewUrl ? (
    <a
      href={previewUrl}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={t("candidates.openInNewTab")}
      title={t("candidates.openInNewTab")}
      className={cn(
        buttonVariants({ variant: "outline", size: "sm" }),
        "h-7 px-2 text-xs font-medium gap-1 cursor-pointer shadow-2xs",
      )}
    >
      <ExternalLink
        className="h-3.5 w-3.5 text-muted-foreground shrink-0"
        aria-hidden="true"
      />
      <span className="hidden sm:inline">{t("candidates.openInNewTab")}</span>
    </a>
  ) : undefined;

  const renderViewer = (testIdPrefix: string) => {
    if (!previewUrl || previewError) {
      return (
        <div className="flex h-full flex-col items-center justify-center gap-2.5 p-6 text-center">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-50 text-rose-500 border border-rose-100 dark:bg-rose-950/40 dark:text-rose-400 dark:border-rose-900/50">
            <AlertCircle className="h-5 w-5" aria-hidden="true" />
          </div>
          <p className="text-xs font-medium text-muted-foreground max-w-xs">
            {t("candidates.previewUnavailable")}
          </p>
        </div>
      );
    }

    if (isMobilePdfEnv) {
      return (
        <PdfCanvasViewer
          src={previewUrl}
          title={file.name}
          className="w-full h-full"
          onError={() => setFailedPreviewUrl(previewUrl)}
        />
      );
    }

    return (
      <iframe
        data-testid={testIdPrefix}
        src={previewUrl}
        title={file.name}
        referrerPolicy="no-referrer"
        className="w-full h-full border-0 bg-white"
      />
    );
  };

  return (
    <>
      <div
        data-testid="cv-preview-panel"
        className={cn(
          "rounded-xl border border-border bg-card overflow-hidden flex flex-col shadow-xs",
          className,
        )}
      >
        <div className="flex items-center justify-between gap-2 px-3 py-2.5 border-b border-border bg-card shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <FileText
              className="h-4 w-4 text-primary shrink-0"
              aria-hidden="true"
            />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-foreground leading-tight">
                {t("candidates.cvPreview.title")}
              </p>
              <p className="text-[11px] text-muted-foreground truncate">
                {file.name}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {openInNewTabLink}
            <Button
              type="button"
              variant="ghost"
              size="icon"
              data-testid="expand-cv-preview-btn"
              onClick={() => onExpandChange(true)}
              aria-label={t("candidates.cvPreview.expand")}
              title={t("candidates.cvPreview.expand")}
              className="h-7 w-7 cursor-pointer text-muted-foreground hover:text-foreground"
            >
              <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              data-testid="hide-cv-preview-btn"
              onClick={onHide}
              aria-label={t("candidates.cvPreview.hide")}
              title={t("candidates.cvPreview.hide")}
              className="h-7 w-7 cursor-pointer text-muted-foreground hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          </div>
        </div>

        <div className="flex-1 min-h-0 bg-muted/40 relative">
          {renderViewer("cv-preview-iframe")}
        </div>
      </div>

      <PreviewModal
        isOpen={isExpanded}
        onClose={() => onExpandChange(false)}
        title={file.name}
        size="xl"
        height="h-[90dvh]"
        allowMaximize={true}
        headerActions={openInNewTabLink}
        contentClassName="flex-1 w-full overflow-hidden"
      >
        <div className="flex-1 w-full h-full bg-muted/40 overflow-hidden relative">
          {renderViewer("cv-preview-modal-iframe")}
        </div>
      </PreviewModal>
    </>
  );
}
