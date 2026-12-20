"use client";

import { FileText, Eye, Download } from "lucide-react";
import { AppButton, EmptySectionState } from "@/components/shared";
import type { CandidateDocument } from "@/types";
import { formatDate } from "@/lib/utils";
import { getDocumentTypeLabel } from "@/lib/roles";
import { useI18n } from "@/i18n";
import { useHasPermission } from "@/hooks/use-has-permission";
import { useLocalization } from "@/components/providers";
import { ApplicationSectionCard } from "@/components/applications/detail/application-section-card";

interface ApplicationDocumentsSectionProps {
  documents: CandidateDocument[];
  appId?: string;
  onPreview: (doc: CandidateDocument) => void;
  onDownload: (url: string, filename?: string, appId?: string) => void;
  showHeader?: boolean;
  collapsible?: boolean;
}

export function ApplicationDocumentsSection({
  documents,
  appId,
  onPreview,
  onDownload,
  showHeader = true,
  collapsible = true,
}: ApplicationDocumentsSectionProps) {
  const { t, locale } = useI18n();
  const { localization } = useLocalization();
  const canDownloadApplicationDoc = useHasPermission(
    "application:document_download",
  );
  const canDownloadCandidateDoc = useHasPermission(
    "candidate:document_download",
  );

  const content =
    documents.length > 0 ? (
      <div className="@container divide-y divide-border rounded-xl border border-border bg-background/40 overflow-hidden">
        {documents.map((doc) => {
          const canAccessDoc =
            doc.sourceApplicationId || appId
              ? canDownloadApplicationDoc
              : canDownloadCandidateDoc;

          return (
            <div
              key={doc.id || doc.url}
              className="px-4 py-3 flex flex-col @md:flex-row @md:items-center justify-between gap-2.5 @md:gap-3 hover:bg-accent/30 transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <FileText className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1 space-y-0.5">
                  <h4
                    className="text-xs sm:text-sm font-semibold text-foreground truncate"
                    title={doc.name}
                  >
                    {doc.name}
                  </h4>
                  <p className="text-xs text-muted-foreground tabular-nums truncate">
                    {getDocumentTypeLabel(doc.type, t)} •{" "}
                    {formatDate(doc.createdAt, "short", {
                      ...localization,
                      defaultLanguage: locale,
                    })}
                  </p>
                </div>
              </div>

              {canAccessDoc && (
                <div className="flex items-center justify-start @md:justify-end gap-1.5 sm:gap-2 shrink-0 pl-11 @md:pl-0">
                  <AppButton
                    type="button"
                    variant="outline"
                    icon={Eye}
                    onClick={() => onPreview(doc)}
                  >
                    {t("common.preview")}
                  </AppButton>

                  <AppButton
                    type="button"
                    variant="outline"
                    icon={Download}
                    onClick={() =>
                      onDownload(
                        doc.url,
                        doc.name,
                        doc.sourceApplicationId || appId,
                      )
                    }
                  >
                    {t("common.download")}
                  </AppButton>
                </div>
              )}
            </div>
          );
        })}
      </div>
    ) : (
      <EmptySectionState icon={FileText} title={t("candidates.noDocuments")} />
    );

  if (!showHeader) {
    return (
      <div className="rounded-xl border border-border bg-card text-card-foreground p-5 sm:p-6 shadow-xs space-y-3">
        {content}
      </div>
    );
  }

  return (
    <ApplicationSectionCard
      icon={FileText}
      title={t("applications.documents")}
      collapsible={collapsible}
      testId="application-documents-section"
    >
      {content}
    </ApplicationSectionCard>
  );
}
