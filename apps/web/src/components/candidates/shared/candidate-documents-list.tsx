"use client";

import { useRef, type ChangeEvent, type RefObject } from "react";
import { MAX_RESUME_FILE_SIZE_MB } from "@haihire/shared";
import { Download, Eye, FileText, Trash2, Upload } from "lucide-react";
import {
  AppButton,
  MobileOverflowMenu,
  type MobileOverflowAction,
} from "@/components/shared";
import { useHasPermission } from "@/hooks/use-has-permission";
import { useI18n } from "@/i18n";
import { getDocumentTypeLabel } from "@/lib/roles";
import { formatDate } from "@/lib/utils";
import type { CandidateDocument } from "@/types";

export interface CandidateDocumentsListProps {
  documents: CandidateDocument[];
  isUploading: boolean;
  docInputRef?: RefObject<HTMLInputElement | null>;
  inputId?: string;
  onDocumentUpload?: (e: ChangeEvent<HTMLInputElement>) => void;
  onUploadFile?: (file: File) => Promise<void>;
  onPreviewDoc: (doc: CandidateDocument) => void;
  onDownloadDoc: (
    docUrl: string,
    docName?: string,
    appId?: string,
  ) => void | Promise<void>;
  onDeleteDoc: (doc: CandidateDocument) => void;
  density?: "default" | "compact";
}

/**
 * Shared candidate documents toolbar, list, and empty state enforcing upload,
 * download, and delete RBAC permissions identically across page and drawer.
 */
export function CandidateDocumentsList({
  documents,
  isUploading,
  docInputRef,
  inputId = "candidate-doc-upload",
  onDocumentUpload,
  onUploadFile,
  onPreviewDoc,
  onDownloadDoc,
  onDeleteDoc,
  density = "default",
}: CandidateDocumentsListProps) {
  const { t } = useI18n();
  const internalInputRef = useRef<HTMLInputElement>(null);
  const effectiveInputRef = docInputRef ?? internalInputRef;

  const canUploadDoc = useHasPermission("candidate:document_upload");
  const canDownloadCandidateDoc = useHasPermission(
    "candidate:document_download",
  );
  const canDownloadApplicationDoc = useHasPermission(
    "application:document_download",
  );
  const canDeleteDoc = useHasPermission("candidate:document_delete");

  const isCompact = density === "compact";

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    if (onDocumentUpload) {
      onDocumentUpload(e);
      return;
    }
    const file = e.target.files?.[0];
    if (!file || !onUploadFile) return;
    try {
      await onUploadFile(file);
    } finally {
      if (effectiveInputRef.current) {
        effectiveInputRef.current.value = "";
      }
    }
  };

  return (
    <div className={isCompact ? "space-y-3" : "space-y-4"}>
      {canUploadDoc && (
        <div
          className={`flex items-center justify-end ${isCompact ? "gap-2" : "gap-3"}`}
        >
          <div>
            <AppButton
              type="button"
              variant="outline"
              size="sm"
              icon={Upload}
              responsiveIconOnly
              pending={isUploading}
              onClick={() => effectiveInputRef.current?.click()}
              aria-label={t("candidates.uploadDoc")}
              title={t("candidates.uploadDoc")}
            >
              {t("candidates.uploadDoc")}
            </AppButton>
            <input
              id={inputId}
              name={inputId}
              aria-label={t("candidates.uploadDoc")}
              ref={effectiveInputRef}
              type="file"
              accept=".pdf"
              className="hidden"
              onChange={handleFileChange}
            />
          </div>
        </div>
      )}

      {documents.length > 0 ? (
        <div className={isCompact ? "space-y-2.5" : "space-y-3"}>
          {documents.map((doc) => {
            const canDownloadThisDoc = doc.sourceApplicationId
              ? canDownloadApplicationDoc
              : canDownloadCandidateDoc;
            const mobileActions: MobileOverflowAction[] = [
              {
                id: "preview",
                label: t("common.preview"),
                icon: Eye,
                onSelect: () => onPreviewDoc(doc),
              },
              ...(canDownloadThisDoc
                ? [
                    {
                      id: "download",
                      label: t("common.download"),
                      icon: Download,
                      onSelect: () =>
                        onDownloadDoc(
                          doc.url,
                          doc.name,
                          doc.sourceApplicationId,
                        ),
                    },
                  ]
                : []),
              ...(canDeleteDoc
                ? [
                    {
                      id: "delete",
                      label: t("common.delete"),
                      icon: Trash2,
                      destructive: true,
                      onSelect: () => onDeleteDoc(doc),
                    },
                  ]
                : []),
            ];

            return (
              <div
                key={doc.id || doc.url}
                className={
                  isCompact
                    ? "p-3 rounded-xl border border-border bg-card/60 text-card-foreground shadow-xs flex items-center justify-between gap-3"
                    : "p-4 rounded-xl border border-border bg-card/60 text-card-foreground shadow-xs flex items-center justify-between gap-4"
                }
              >
                <div
                  className={`flex items-center min-w-0 ${isCompact ? "gap-2.5" : "gap-3.5"}`}
                >
                  <div
                    className={
                      isCompact
                        ? "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-500 border border-rose-100 dark:bg-rose-950/40 dark:text-rose-400 dark:border-rose-900/50"
                        : "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-500 border border-rose-100 dark:bg-rose-950/40 dark:text-rose-400 dark:border-rose-900/50"
                    }
                  >
                    <FileText
                      className={isCompact ? "h-4 w-4" : "h-5 w-5"}
                      aria-hidden="true"
                    />
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <h4
                      title={doc.name}
                      className="text-xs font-semibold text-foreground truncate"
                    >
                      {doc.name}
                    </h4>
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground flex-wrap tabular-nums">
                      <span>{getDocumentTypeLabel(doc.type, t)}</span>
                      <span aria-hidden="true">•</span>
                      <span>{formatDate(doc.createdAt, "short")}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center shrink-0">
                  <div
                    className={`hidden sm:flex items-center shrink-0 text-muted-foreground ${
                      isCompact ? "gap-0.5" : "gap-1"
                    }`}
                  >
                    <AppButton
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      icon={Eye}
                      onClick={() => onPreviewDoc(doc)}
                      className="text-muted-foreground hover:text-foreground"
                      aria-label={t("common.preview")}
                      title={t("common.preview")}
                    />

                    {canDownloadThisDoc && (
                      <AppButton
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        icon={Download}
                        onClick={() =>
                          onDownloadDoc(
                            doc.url,
                            doc.name,
                            doc.sourceApplicationId,
                          )
                        }
                        className="text-muted-foreground hover:text-foreground"
                        aria-label={t("common.download")}
                        title={t("common.download")}
                      />
                    )}

                    {canDeleteDoc && (
                      <AppButton
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        icon={Trash2}
                        onClick={() => onDeleteDoc(doc)}
                        className="text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                        aria-label={t("common.delete")}
                        title={t("common.delete")}
                      />
                    )}
                  </div>

                  <MobileOverflowMenu
                    size="sm"
                    ariaLabel={`${t("common.actions")}: ${doc.name}`}
                    actions={mobileActions}
                  />
                </div>
              </div>
            );
          })}
        </div>
      ) : isCompact ? (
        <div className="rounded-xl border border-border p-6 flex flex-col items-center justify-center text-center space-y-1.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-muted text-muted-foreground mb-0.5">
            <FileText className="h-4 w-4" aria-hidden="true" />
          </div>
          <h4 className="text-xs font-semibold text-foreground">
            {t("candidates.noDocuments")}
          </h4>
          {canUploadDoc && (
            <p className="text-xs text-muted-foreground max-w-xs">
              {t("candidates.uploadDocHint", {
                size: MAX_RESUME_FILE_SIZE_MB,
              })}
            </p>
          )}
        </div>
      ) : (
        <div className="w-full rounded-xl border border-dashed border-border p-10 flex flex-col items-center justify-center text-center space-y-2">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-muted text-muted-foreground">
            <FileText className="h-5 w-5" aria-hidden="true" />
          </div>
          <h4 className="text-xs font-semibold text-foreground">
            {t("candidates.noDocuments")}
          </h4>
          {canUploadDoc && (
            <p className="text-xs text-muted-foreground max-w-sm">
              {t("candidates.uploadDocHint", {
                size: MAX_RESUME_FILE_SIZE_MB,
              })}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
