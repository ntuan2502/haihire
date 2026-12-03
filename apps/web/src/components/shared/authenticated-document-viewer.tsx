"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Download,
  FileText,
  Loader2,
  RefreshCw,
} from "lucide-react";
import type { CandidateDocument } from "@/types";
import {
  buildDocumentDownloadPath,
  fetchAuthenticatedDocumentPreview,
  getDocumentUrl,
  type DocumentPreviewKind,
} from "@/lib/api";
import { getApiErrorMessage } from "@/lib/api-error";
import { useI18n } from "@/i18n";
import { AppButton } from "./app-button";
import { PdfCanvasViewer } from "./pdf-canvas-viewer";

export function shouldUseCanvasPdfViewer(): boolean {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return false;
  }

  const ua = navigator.userAgent || "";
  if (
    /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua)
  ) {
    return true;
  }

  // iPadOS 13+ reports Macintosh / MacIntel with touch points
  if (
    (navigator.platform === "MacIntel" || ua.includes("Macintosh")) &&
    typeof navigator.maxTouchPoints === "number" &&
    navigator.maxTouchPoints > 1
  ) {
    return true;
  }

  if (
    typeof window.matchMedia === "function" &&
    window.matchMedia("(max-width: 767px) and (pointer: coarse)").matches
  ) {
    return true;
  }

  return false;
}

export interface AuthenticatedDocumentViewerProps {
  document?: CandidateDocument | null;
  localFile?: File | null;
  applicationId?: string;
  candidateId?: string;
  onDownload?: (
    url: string,
    filename: string,
    appId?: string,
  ) => void | Promise<void>;
  forceCanvasPdf?: boolean;
  onPreviewSrcChange?: (src: string | null) => void;
  className?: string;
}

type ViewerState =
  | { status: "loading" }
  | { status: "ready"; src: string; kind: DocumentPreviewKind; isBlob: boolean }
  | { status: "unsupported" }
  | {
      status: "error";
      error?: unknown;
      fallbackKey:
        "errors.cannotDownloadDocument" | "candidates.previewUnavailable";
    };

/**
 * Fetches candidate/application documents via tenant-authenticated API download
 * endpoints and renders PDFs/images safely from same-origin Object URLs.
 */
export function AuthenticatedDocumentViewer({
  document,
  localFile,
  applicationId,
  candidateId,
  onDownload,
  forceCanvasPdf = false,
  onPreviewSrcChange,
  className = "w-full h-full",
}: AuthenticatedDocumentViewerProps) {
  const { t } = useI18n();
  const [state, setState] = useState<ViewerState>({ status: "loading" });
  const [reloadToken, setReloadToken] = useState(0);
  const [isMobilePdfEnv, setIsMobilePdfEnv] = useState(false);
  const activeBlobUrlRef = useRef<string | null>(null);
  const onPreviewSrcChangeRef = useRef(onPreviewSrcChange);

  const displayName = localFile?.name || document?.name || "";
  const effectiveAppId = document?.sourceApplicationId || applicationId;

  useEffect(() => {
    onPreviewSrcChangeRef.current = onPreviewSrcChange;
  }, [onPreviewSrcChange]);

  useEffect(() => {
    setIsMobilePdfEnv(shouldUseCanvasPdfViewer());
  }, []);

  const revokeActiveBlob = useCallback(() => {
    if (activeBlobUrlRef.current) {
      window.URL.revokeObjectURL(activeBlobUrlRef.current);
      activeBlobUrlRef.current = null;
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    revokeActiveBlob();
    onPreviewSrcChangeRef.current?.(null);

    if (localFile) {
      if (
        typeof window === "undefined" ||
        typeof window.URL?.createObjectURL !== "function"
      ) {
        setState({
          status: "error",
          fallbackKey: "candidates.previewUnavailable",
        });
        return;
      }

      const blobUrl = window.URL.createObjectURL(localFile);
      activeBlobUrlRef.current = blobUrl;
      onPreviewSrcChangeRef.current?.(blobUrl);
      const kind: DocumentPreviewKind = localFile.type.startsWith("image/")
        ? "image"
        : "pdf";
      setState({
        status: "ready",
        src: blobUrl,
        kind,
        isBlob: true,
      });

      return () => {
        onPreviewSrcChangeRef.current?.(null);
        revokeActiveBlob();
      };
    }

    if (!document) {
      setState({
        status: "error",
        fallbackKey: "candidates.previewUnavailable",
      });
      return;
    }

    const downloadPath = buildDocumentDownloadPath({
      url: document.url,
      name: document.name,
      applicationId: effectiveAppId,
      candidateId,
      disposition: "inline",
    });

    if (!downloadPath) {
      // Allow non-MinIO static files (e.g. demo resumes), but fail closed for private MinIO paths
      const fallbackUrl = getDocumentUrl(document.url, {
        name: document.name,
        applicationId: effectiveAppId,
        candidateId,
      });
      if (!fallbackUrl) {
        setState({
          status: "error",
          fallbackKey: "errors.cannotDownloadDocument",
        });
        return;
      }
      onPreviewSrcChangeRef.current?.(fallbackUrl);
      setState({
        status: "ready",
        src: fallbackUrl,
        kind: "pdf",
        isBlob: false,
      });
      return;
    }

    setState({ status: "loading" });

    fetchAuthenticatedDocumentPreview(downloadPath, {
      mimeType: document.mimeType,
      fileName: document.name,
      url: document.url,
    })
      .then((result) => {
        if (cancelled) {
          if (result.blobUrl) {
            window.URL.revokeObjectURL(result.blobUrl);
          }
          return;
        }
        if (result.kind === "unsupported" || !result.blobUrl) {
          setState({ status: "unsupported" });
          return;
        }
        activeBlobUrlRef.current = result.blobUrl;
        onPreviewSrcChangeRef.current?.(result.blobUrl);
        setState({
          status: "ready",
          src: result.blobUrl,
          kind: result.kind,
          isBlob: true,
        });
      })
      .catch((err) => {
        if (cancelled) return;
        setState({
          status: "error",
          error: err,
          fallbackKey: "candidates.previewUnavailable",
        });
      });

    return () => {
      cancelled = true;
      onPreviewSrcChangeRef.current?.(null);
      revokeActiveBlob();
    };
  }, [
    localFile,
    document,
    effectiveAppId,
    candidateId,
    reloadToken,
    revokeActiveBlob,
  ]);

  if (state.status === "loading") {
    return (
      <div
        className={`${className} flex flex-col items-center justify-center gap-2.5 p-6 text-center text-muted-foreground`}
      >
        <Loader2 className="h-6 w-6 animate-spin text-foreground" />
        <p className="text-xs font-medium">{t("candidates.loadingPreview")}</p>
      </div>
    );
  }

  if (state.status === "error") {
    const detailMessage = state.error
      ? getApiErrorMessage(state.error, t, state.fallbackKey) ||
        t(state.fallbackKey)
      : t(state.fallbackKey);

    return (
      <div
        className={`${className} flex flex-col items-center justify-center gap-3 p-6 text-center`}
      >
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-rose-50 text-rose-500 border border-rose-100 dark:bg-rose-950/40 dark:text-rose-400 dark:border-rose-900/50">
          <AlertCircle className="h-5 w-5" />
        </div>
        <div className="space-y-1 max-w-sm">
          <p className="text-xs font-semibold text-foreground">
            {t("candidates.previewUnavailable")}
          </p>
          <p className="text-xs text-muted-foreground">{detailMessage}</p>
        </div>
        <div className="flex items-center gap-2">
          <AppButton
            type="button"
            variant="outline"
            size="sm"
            icon={RefreshCw}
            onClick={() => setReloadToken((n) => n + 1)}
          >
            <span>{t("candidates.retryPreview")}</span>
          </AppButton>
          {document && onDownload && (
            <AppButton
              type="button"
              size="sm"
              icon={Download}
              onClick={() =>
                onDownload(document.url, document.name, effectiveAppId)
              }
            >
              <span>{t("common.download")}</span>
            </AppButton>
          )}
        </div>
      </div>
    );
  }

  if (state.status === "unsupported") {
    return (
      <div
        className={`${className} flex flex-col items-center justify-center gap-3 p-6 text-center`}
      >
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-muted text-muted-foreground">
          <FileText className="h-5 w-5" />
        </div>
        <div className="space-y-1 max-w-sm">
          <p className="text-xs font-semibold text-foreground truncate">
            {displayName}
          </p>
          <p className="text-xs text-muted-foreground">
            {t("candidates.previewUnsupportedFormat")}
          </p>
        </div>
        {document && onDownload && (
          <AppButton
            type="button"
            size="sm"
            icon={Download}
            onClick={() =>
              onDownload(document.url, document.name, effectiveAppId)
            }
          >
            <span>{t("common.download")}</span>
          </AppButton>
        )}
      </div>
    );
  }

  if (state.kind === "image") {
    return (
      <div
        className={`${className} flex items-center justify-center overflow-auto p-4`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={state.src}
          alt={displayName}
          className="max-w-full max-h-full object-contain rounded-lg shadow-xs"
        />
      </div>
    );
  }

  if (forceCanvasPdf || isMobilePdfEnv) {
    return (
      <PdfCanvasViewer
        src={state.src}
        title={displayName}
        className={className}
        onError={(err) => {
          onPreviewSrcChangeRef.current?.(null);
          setState({
            status: "error",
            error: err,
            fallbackKey: "candidates.previewUnavailable",
          });
        }}
      />
    );
  }

  return (
    <iframe
      src={state.src}
      className={`${className} border-0`}
      referrerPolicy="no-referrer"
      title={displayName}
    />
  );
}
