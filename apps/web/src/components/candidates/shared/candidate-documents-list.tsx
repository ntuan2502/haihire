"use client";

import { useRef, type ChangeEvent, type RefObject } from "react";
import { Download, Eye, FileText, Trash2, Upload } from "lucide-react";
import {
  AppButton,
  EmptySectionState,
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
  hideUploadButton?: boolean;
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
  hideUploadButton = false,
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
  const canDeleteApplicationDoc = useHasPermission(
    "application:document_delete",
  );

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
      {canUploadDoc &&
        (hideUploadButton ? (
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
        ) : (
          <div
            className={`flex items-center justify-end ${isCompact ? "gap-2" : "gap-3"}`}
          >
            <div>
              <AppButton
                type="button"
                variant="outline"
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
        ))}

      {documents.length > 0 ? (
        <div
          className={
            isCompact ? "space-y-2.5" : "grid grid-cols-1 2xl:grid-cols-2 gap-3"
          }
        >
          {documents.map((doc) => {
            const canDownloadThisDoc = doc.sourceApplicationId
              ? canDownloadApplicationDoc
              : canDownloadCandidateDoc;
            const canDeleteThisDoc = doc.sourceApplicationId
              ? canDeleteApplicationDoc
              : canDeleteDoc;
            const mobileActions: MobileOverflowAction[] = [
              ...(canDownloadThisDoc
                ? [
                    {
                      id: "preview",
                      label: t("common.preview"),
                      icon: Eye,
                      onSelect: () => onPreviewDoc(doc),
                    },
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
              ...(canDeleteThisDoc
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
                    {canDownloadThisDoc && (
                      <>
                        <AppButton
                          type="button"
                          variant="ghost"
                          size="icon"
                          icon={Eye}
                          onClick={() => onPreviewDoc(doc)}
                          className="text-muted-foreground hover:text-foreground"
                          aria-label={t("common.preview")}
                          title={t("common.preview")}
                        />

                        <AppButton
                          type="button"
                          variant="ghost"
                          size="icon"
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
                      </>
                    )}

                    {canDeleteThisDoc && (
                      <AppButton
                        type="button"
                        variant="ghost"
                        size="icon"
                        icon={Trash2}
                        onClick={() => onDeleteDoc(doc)}
                        className="text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                        aria-label={t("common.delete")}
                        title={t("common.delete")}
                      />
                    )}
                  </div>

                  {mobileActions.length > 0 && (
                    <MobileOverflowMenu
                      size="sm"
                      ariaLabel={`${t("common.actions")}: ${doc.name}`}
                      actions={mobileActions}
                    />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <EmptySectionState
          icon={FileText}
          title={t("candidates.noDocuments")}
        />
      )}
    </div>
  );
}
