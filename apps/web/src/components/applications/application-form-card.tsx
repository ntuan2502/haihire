"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  ChevronsUpDown,
  ClipboardList,
  Download,
  ExternalLink,
  Eye,
  FileText,
} from "lucide-react";
import {
  isScreeningFileAnswer,
  isValidHttpUrl,
  type ScreeningQuestionType,
} from "@haihire/shared";
import { AppButton, EmptySectionState } from "@/components/shared";
import { ApplicationSectionCard } from "@/components/applications/detail/application-section-card";
import { useI18n } from "@/i18n";
import { useHasPermission } from "@/hooks/use-has-permission";
import { cn, formatFileSize } from "@/lib/utils";
import type { Application, CandidateDocument } from "@/types";

export interface ApplicationFormCardProps {
  application: Application;
  onPreviewDoc?: (doc: CandidateDocument) => void;
  onDownloadDoc?: (
    url: string,
    filename?: string,
    targetAppId?: string,
  ) => void;
  showEmptyState?: boolean;
}

interface FormAccordionEntry {
  key: string;
  questionText: string;
  typeKey: ScreeningQuestionType | "cover_letter";
  rawAnswer: unknown;
}

function getTypeLabel(
  typeKey: FormAccordionEntry["typeKey"],
  t: (key: string) => string,
): string {
  return t(`applications.formCard.types.${typeKey}`);
}

function formatRawNumericAnswer(value: number): string {
  const raw = String(value);
  if (/[eE]/.test(raw)) {
    return raw;
  }
  const isNegative = raw.startsWith("-");
  const unsigned = isNegative ? raw.slice(1) : raw;
  const dotIdx = unsigned.indexOf(".");
  const intPart = dotIdx >= 0 ? unsigned.slice(0, dotIdx) : unsigned;
  const fracPart = dotIdx >= 0 ? unsigned.slice(dotIdx) : "";
  const groupedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${isNegative ? "-" : ""}${groupedInt}${fracPart}`;
}

function buildCompactPreviewText(
  rawAnswer: unknown,
  t: (key: string) => string,
): string {
  if (isScreeningFileAnswer(rawAnswer)) {
    return rawAnswer.fileName;
  }
  if (typeof rawAnswer === "boolean") {
    return rawAnswer ? t("common.yes") : t("common.no");
  }
  if (typeof rawAnswer === "number" && Number.isFinite(rawAnswer)) {
    return formatRawNumericAnswer(rawAnswer);
  }
  if (Array.isArray(rawAnswer)) {
    return rawAnswer.length > 0
      ? rawAnswer.join(", ")
      : t("applications.sections.noAnswerProvided");
  }
  if (typeof rawAnswer === "string" && rawAnswer.trim()) {
    return rawAnswer.trim();
  }
  return t("applications.sections.noAnswerProvided");
}

export function getApplicationFormEntriesCount(
  application?: Pick<Application, "coverLetter" | "screeningAnswers"> | null,
): number {
  if (!application) return 0;
  const hasCoverLetter =
    typeof application.coverLetter === "string" &&
    application.coverLetter.trim().length > 0;
  const screeningCount = Array.isArray(application.screeningAnswers)
    ? application.screeningAnswers.length
    : 0;
  return (hasCoverLetter ? 1 : 0) + screeningCount;
}

export function ApplicationFormCard({
  application,
  onPreviewDoc,
  onDownloadDoc,
  showEmptyState = false,
}: ApplicationFormCardProps) {
  const { t } = useI18n();
  const canDownloadApplicationDoc = useHasPermission(
    "application:document_download",
  );
  const [expandedKeys, setExpandedKeys] = useState<string[]>([]);
  const [isCardCollapsed, setIsCardCollapsed] = useState(false);

  const entries = useMemo<FormAccordionEntry[]>(() => {
    const items: FormAccordionEntry[] = [];
    const coverLetterText =
      typeof application.coverLetter === "string"
        ? application.coverLetter.trim()
        : "";
    if (coverLetterText) {
      items.push({
        key: "cover-letter",
        questionText: t("applications.sections.coverLetter"),
        typeKey: "cover_letter",
        rawAnswer: coverLetterText,
      });
    }

    const screeningAnswers = Array.isArray(application.screeningAnswers)
      ? application.screeningAnswers
      : [];
    for (const ans of screeningAnswers) {
      items.push({
        key: ans.questionId,
        questionText: ans.questionText,
        typeKey: ans.questionType || "short_text",
        rawAnswer: ans.answer,
      });
    }
    return items;
  }, [application.coverLetter, application.screeningAnswers, t]);

  useEffect(() => {
    setExpandedKeys([]);
  }, [application.id]);

  const isFormEmpty = entries.length === 0;

  if (isFormEmpty && !showEmptyState) {
    return null;
  }

  if (isFormEmpty) {
    return (
      <ApplicationSectionCard
        icon={ClipboardList}
        title={t("applications.formCard.title")}
        collapsible
        collapsed={isCardCollapsed}
        onToggleCollapse={() => setIsCardCollapsed((prev) => !prev)}
        testId="application-form-card"
      >
        <EmptySectionState
          icon={ClipboardList}
          title={t("applications.formCard.emptyState")}
        />
      </ApplicationSectionCard>
    );
  }

  const allExpanded =
    entries.length > 0 &&
    entries.every((item) => expandedKeys.includes(item.key));

  const toggleExpandAll = () => {
    if (allExpanded) {
      setExpandedKeys([]);
    } else {
      setExpandedKeys(entries.map((item) => item.key));
    }
  };

  const toggleEntry = (key: string) => {
    setExpandedKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    );
  };

  return (
    <ApplicationSectionCard
      icon={ClipboardList}
      title={t("applications.formCard.title")}
      headerActions={
        !isCardCollapsed ? (
          <AppButton
            type="button"
            variant="ghost"
            size="sm"
            icon={ChevronsUpDown}
            responsiveIconOnly
            onClick={toggleExpandAll}
            className="text-muted-foreground hover:text-foreground"
          >
            {allExpanded
              ? t("applications.aiEvaluation.collapseAll")
              : t("applications.aiEvaluation.expandAll")}
          </AppButton>
        ) : null
      }
      collapsible
      collapsed={isCardCollapsed}
      onToggleCollapse={() => setIsCardCollapsed((prev) => !prev)}
      testId="application-form-card"
    >
      {/* Accordion Rows */}
      <div className="divide-y divide-border rounded-xl border border-border bg-background/40 overflow-hidden">
        {entries.map((entry) => {
          const isOpen = expandedKeys.includes(entry.key);
          const previewText = buildCompactPreviewText(entry.rawAnswer, t);
          const isChoiceArray =
            Array.isArray(entry.rawAnswer) && entry.rawAnswer.length > 0;

          return (
            <div key={entry.key}>
              <button
                type="button"
                onClick={() => toggleEntry(entry.key)}
                aria-expanded={isOpen}
                className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left hover:bg-accent/40 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
              >
                <div className="min-w-0 flex-1">
                  <p
                    className={cn(
                      "text-xs sm:text-sm font-semibold text-foreground",
                      !isOpen ? "truncate" : "break-words",
                    )}
                  >
                    {entry.questionText}
                  </p>
                  {!isOpen && (
                    <p className="text-xs text-muted-foreground truncate mt-0.5">
                      {previewText}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  <span className="hidden sm:inline-flex items-center rounded-full border border-border bg-card px-2 py-0.5 text-xs font-medium text-muted-foreground">
                    {getTypeLabel(entry.typeKey, t)}
                  </span>
                  {isOpen ? (
                    <ChevronUp
                      className="h-4 w-4 text-muted-foreground"
                      aria-hidden="true"
                    />
                  ) : (
                    <ChevronDown
                      className="h-4 w-4 text-muted-foreground"
                      aria-hidden="true"
                    />
                  )}
                </div>
              </button>

              {isOpen && (
                <div className="px-4 pb-4 pt-2 border-t border-border/60 bg-card/50 space-y-2.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-muted-foreground">
                      {t("applications.formCard.answerLabel")}
                    </p>
                    <span className="sm:hidden inline-flex items-center rounded-full border border-border bg-card px-2 py-0.5 text-xs font-medium text-muted-foreground">
                      {getTypeLabel(entry.typeKey, t)}
                    </span>
                  </div>

                  {isScreeningFileAnswer(entry.rawAnswer) ? (
                    <div className="flex items-center justify-between gap-2.5 rounded-lg border border-border bg-card px-2.5 py-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <FileText
                          className="h-3.5 w-3.5 text-primary shrink-0"
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <p
                            className="text-xs font-semibold text-foreground truncate"
                            title={entry.rawAnswer.fileName}
                          >
                            {entry.rawAnswer.fileName}
                          </p>
                          <p className="text-xs text-muted-foreground tabular-nums">
                            {formatFileSize(entry.rawAnswer.size)}
                          </p>
                        </div>
                      </div>

                      {canDownloadApplicationDoc && (
                        <div className="flex items-center justify-end gap-1.5 shrink-0">
                          {onPreviewDoc && (
                            <AppButton
                              type="button"
                              variant="outline"
                              size="sm"
                              icon={Eye}
                              responsiveIconOnly
                              onClick={() => {
                                if (!isScreeningFileAnswer(entry.rawAnswer)) {
                                  return;
                                }
                                onPreviewDoc({
                                  id: `screening-${entry.key}`,
                                  name: entry.rawAnswer.fileName,
                                  url: entry.rawAnswer.url,
                                  mimeType: entry.rawAnswer.mimeType,
                                  size: entry.rawAnswer.size,
                                  createdAt:
                                    application.createdAt ||
                                    new Date(0).toISOString(),
                                  sourceApplicationId: application.id,
                                });
                              }}
                            >
                              {t("common.preview")}
                            </AppButton>
                          )}
                          {onDownloadDoc && (
                            <AppButton
                              type="button"
                              variant="outline"
                              size="sm"
                              icon={Download}
                              responsiveIconOnly
                              onClick={() => {
                                if (!isScreeningFileAnswer(entry.rawAnswer)) {
                                  return;
                                }
                                onDownloadDoc(
                                  entry.rawAnswer.url,
                                  entry.rawAnswer.fileName,
                                  application.id,
                                );
                              }}
                            >
                              {t("common.download")}
                            </AppButton>
                          )}
                        </div>
                      )}
                    </div>
                  ) : entry.typeKey === "url" &&
                    typeof entry.rawAnswer === "string" &&
                    isValidHttpUrl(entry.rawAnswer) ? (
                    <a
                      href={entry.rawAnswer}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline break-all"
                    >
                      <ExternalLink
                        className="h-3 w-3 shrink-0"
                        aria-hidden="true"
                      />
                      <span>{entry.rawAnswer}</span>
                    </a>
                  ) : isChoiceArray ? (
                    <div className="flex flex-wrap gap-1.5">
                      {(entry.rawAnswer as string[]).map((opt) => (
                        <span
                          key={opt}
                          className="inline-flex items-center rounded-md border border-border bg-secondary/50 px-2.5 py-0.5 text-xs font-medium text-foreground"
                        >
                          {opt}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-foreground/90 whitespace-pre-wrap break-words leading-relaxed">
                      {previewText}
                    </p>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </ApplicationSectionCard>
  );
}
