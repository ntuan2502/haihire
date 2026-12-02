"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Download,
  Loader2,
  Upload,
} from "lucide-react";
import {
  formatCandidateDisplayName,
  type CandidateImportDuplicateStrategy,
  type CandidateImportPreviewRowResult,
} from "@haihire/shared";
import { useLocalization } from "@/components/providers/localization-provider";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n";
import { cn } from "@/lib/utils";

type ReviewFilterTab = "all" | "ready" | "duplicates" | "errors";

const MAX_RENDERED_ROWS = 100;

export interface ImportStepReviewProps {
  previewRows: CandidateImportPreviewRowResult[];
  hasSelectedJob: boolean;
  canUpdateCandidate?: boolean;
  duplicateStrategy: CandidateImportDuplicateStrategy;
  onChangeDuplicateStrategy: (
    strategy: CandidateImportDuplicateStrategy,
  ) => void;
  attachExistingToJob: boolean;
  onChangeAttachExistingToJob: (attach: boolean) => void;
  isProcessing: boolean;
  progress: { processed: number; total: number } | null;
  errorMsg: string;
  onDownloadErrorRows: () => void;
  onBack: () => void;
  onCommit: () => void;
}

export function ImportStepReview({
  previewRows,
  hasSelectedJob,
  canUpdateCandidate = true,
  duplicateStrategy,
  onChangeDuplicateStrategy,
  attachExistingToJob,
  onChangeAttachExistingToJob,
  isProcessing,
  progress,
  errorMsg,
  onDownloadErrorRows,
  onBack,
  onCommit,
}: ImportStepReviewProps) {
  const { t } = useI18n();
  const { localization } = useLocalization();
  const [activeTab, setActiveTab] = useState<ReviewFilterTab>("all");
  const effectiveStrategy = canUpdateCandidate ? duplicateStrategy : "SKIP";

  const stats = useMemo(() => {
    let ready = 0;
    let duplicates = 0;
    let errors = 0;
    let phoneWarnings = 0;
    let attachableExisting = 0;

    for (const r of previewRows) {
      if (r.status === "READY") ready++;
      else if (
        r.status === "DUPLICATE_EXISTING" ||
        r.status === "DUPLICATE_IN_FILE"
      ) {
        duplicates++;
        if (
          r.status === "DUPLICATE_EXISTING" &&
          hasSelectedJob &&
          !r.alreadyAppliedToJob
        ) {
          attachableExisting++;
        }
      } else if (r.status === "ERROR") {
        errors++;
      }
      if (r.phoneWarning) phoneWarnings++;
    }

    const existingCount = previewRows.filter(
      (r) => r.status === "DUPLICATE_EXISTING",
    ).length;

    const actionableCount =
      ready +
      (effectiveStrategy === "UPDATE"
        ? existingCount
        : attachExistingToJob
          ? attachableExisting
          : 0);

    return {
      total: previewRows.length,
      ready,
      duplicates,
      errors,
      phoneWarnings,
      existingCount,
      actionableCount,
    };
  }, [previewRows, effectiveStrategy, attachExistingToJob, hasSelectedJob]);

  const filteredRows = useMemo(() => {
    switch (activeTab) {
      case "ready":
        return previewRows.filter((r) => r.status === "READY");
      case "duplicates":
        return previewRows.filter(
          (r) =>
            r.status === "DUPLICATE_EXISTING" ||
            r.status === "DUPLICATE_IN_FILE",
        );
      case "errors":
        return previewRows.filter((r) => r.status === "ERROR");
      default:
        return previewRows;
    }
  }, [previewRows, activeTab]);

  const visibleRows = filteredRows.slice(0, MAX_RENDERED_ROWS);

  const tabs: Array<{ id: ReviewFilterTab; label: string }> = [
    {
      id: "all",
      label: t("candidates.import.review.tabAll", { count: stats.total }),
    },
    {
      id: "ready",
      label: t("candidates.import.review.tabReady", { count: stats.ready }),
    },
    {
      id: "duplicates",
      label: t("candidates.import.review.tabDuplicates", {
        count: stats.duplicates,
      }),
    },
    {
      id: "errors",
      label: t("candidates.import.review.tabErrors", { count: stats.errors }),
    },
  ];

  const progressPct =
    progress && progress.total > 0
      ? Math.min(100, Math.round((progress.processed / progress.total) * 100))
      : 0;

  return (
    <div className="space-y-5">
      {/* Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-xl border border-border bg-card p-3.5 shadow-2xs">
          <p className="text-[11px] font-medium text-muted-foreground">
            {t("candidates.import.review.totalRows")}
          </p>
          <p className="text-xl font-semibold text-foreground mt-1 tabular-nums">
            {stats.total}
          </p>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 dark:border-emerald-900/50 dark:bg-emerald-950/20 p-3.5 shadow-2xs">
          <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
            {t("candidates.import.review.readyCount")}
          </p>
          <p className="text-xl font-semibold text-emerald-700 dark:text-emerald-300 mt-1 tabular-nums">
            {stats.ready}
          </p>
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50/50 dark:border-amber-900/50 dark:bg-amber-950/20 p-3.5 shadow-2xs">
          <p className="text-[11px] font-medium text-amber-800 dark:text-amber-300">
            {t("candidates.import.review.duplicateCount")}
          </p>
          <p className="text-xl font-semibold text-amber-800 dark:text-amber-300 mt-1 tabular-nums">
            {stats.duplicates}
          </p>
        </div>
        <div className="rounded-xl border border-rose-200 bg-rose-50/50 dark:border-rose-900/50 dark:bg-rose-950/20 p-3.5 shadow-2xs">
          <p className="text-[11px] font-medium text-rose-700 dark:text-rose-300">
            {t("candidates.import.review.errorCount")}
          </p>
          <p className="text-xl font-semibold text-rose-700 dark:text-rose-300 mt-1 tabular-nums">
            {stats.errors}
          </p>
        </div>
      </div>

      {/* Duplicate Strategy Card */}
      <div className="rounded-xl border border-border bg-card p-5 shadow-xs space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-foreground">
            {t("candidates.import.review.title")}
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            {t("candidates.import.review.subtitle")}
          </p>
        </div>

        <div className="space-y-2.5">
          <p className="text-xs font-medium text-foreground">
            {t("candidates.import.review.duplicateStrategyLabel")}
          </p>
          <div className="flex flex-wrap gap-3">
            <label className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-xs cursor-pointer hover:bg-accent/50">
              <input
                type="radio"
                name="duplicateStrategy"
                value="SKIP"
                checked={effectiveStrategy === "SKIP"}
                disabled={isProcessing}
                onChange={() => onChangeDuplicateStrategy("SKIP")}
              />
              <span>{t("candidates.import.review.skipDuplicates")}</span>
            </label>
            <label
              className={cn(
                "inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-xs",
                canUpdateCandidate
                  ? "cursor-pointer hover:bg-accent/50"
                  : "opacity-60 cursor-not-allowed",
              )}
            >
              <input
                type="radio"
                name="duplicateStrategy"
                value="UPDATE"
                checked={effectiveStrategy === "UPDATE"}
                disabled={isProcessing || !canUpdateCandidate}
                onChange={() => onChangeDuplicateStrategy("UPDATE")}
              />
              <span>{t("candidates.import.review.updateDuplicates")}</span>
            </label>
          </div>

          {hasSelectedJob && (
            <label className="inline-flex items-center gap-2 text-xs text-muted-foreground cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={attachExistingToJob}
                disabled={isProcessing}
                onChange={(e) => onChangeAttachExistingToJob(e.target.checked)}
              />
              <span>{t("candidates.import.review.attachExistingToJob")}</span>
            </label>
          )}
        </div>

        {/* Filter Tabs + Download Errors */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-1.5">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                aria-pressed={activeTab === tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                  activeTab === tab.id
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted/60 text-muted-foreground hover:text-foreground hover:bg-muted",
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {stats.errors > 0 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onDownloadErrorRows}
              className="h-8 gap-1.5 px-2.5 text-xs font-medium cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t("candidates.import.review.downloadErrorRows")}</span>
            </Button>
          )}
        </div>

        {/* Rows Table */}
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full text-left text-xs">
            <thead className="bg-muted/50 text-muted-foreground border-b border-border">
              <tr>
                <th className="px-3 py-2 font-medium">
                  {t("candidates.import.review.rowColumn")}
                </th>
                <th className="px-3 py-2 font-medium">
                  {t("candidates.import.review.nameColumn")}
                </th>
                <th className="px-3 py-2 font-medium">
                  {t("candidates.import.review.emailColumn")}
                </th>
                <th className="px-3 py-2 font-medium">
                  {t("candidates.import.review.phoneColumn")}
                </th>
                <th className="px-3 py-2 font-medium">{t("common.status")}</th>
                <th className="px-3 py-2 font-medium">
                  {t("candidates.import.review.detailsColumn")}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border bg-card">
              {visibleRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-3 py-6 text-center text-muted-foreground"
                  >
                    {t("candidates.import.review.noRowsInFilter")}
                  </td>
                </tr>
              ) : (
                visibleRows.map((row) => {
                  const fullName =
                    formatCandidateDisplayName(
                      row,
                      localization.nameDisplayOrder,
                    ) ||
                    row.displayName ||
                    "—";

                  return (
                    <tr key={`${row.rowNumber}-${row.email}`}>
                      <td className="px-3 py-2 tabular-nums text-muted-foreground">
                        {row.rowNumber}
                      </td>
                      <td className="px-3 py-2 font-medium text-foreground whitespace-nowrap">
                        {fullName}
                      </td>
                      <td className="px-3 py-2 text-muted-foreground">
                        {row.email || "—"}
                      </td>
                      <td className="px-3 py-2 text-muted-foreground">
                        {row.phone || "—"}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        {row.status === "READY" && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-medium text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                            <CheckCircle2
                              className="h-3 w-3"
                              aria-hidden="true"
                            />
                            <span>
                              {t("candidates.import.review.statusReady")}
                            </span>
                          </span>
                        )}
                        {row.status === "DUPLICATE_EXISTING" && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                            {t(
                              "candidates.import.review.statusDuplicateExisting",
                            )}
                          </span>
                        )}
                        {row.status === "DUPLICATE_IN_FILE" && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                            {t(
                              "candidates.import.review.statusDuplicateInFile",
                            )}
                          </span>
                        )}
                        {row.status === "ERROR" && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-medium text-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
                            {t("candidates.import.review.statusError")}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-muted-foreground">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {row.errorCode && (
                            <span className="text-rose-600 dark:text-rose-400">
                              {t(
                                `candidates.import.review.errorReasons.${row.errorCode}`,
                              )}
                            </span>
                          )}
                          {row.alreadyAppliedToJob && (
                            <span className="rounded bg-muted px-1.5 py-0.5 text-[10px]">
                              {t("candidates.import.review.alreadyInJobBadge")}
                            </span>
                          )}
                          {row.phoneWarning && (
                            <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                              <AlertTriangle
                                className="h-3 w-3"
                                aria-hidden="true"
                              />
                              <span>
                                {t(
                                  "candidates.import.review.phoneWarningBadge",
                                )}
                              </span>
                            </span>
                          )}
                          {!row.errorCode &&
                            !row.alreadyAppliedToJob &&
                            !row.phoneWarning && <span>—</span>}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {filteredRows.length > MAX_RENDERED_ROWS && (
          <p className="text-[11px] text-muted-foreground">
            {t("candidates.import.review.showingSubset", {
              shown: MAX_RENDERED_ROWS,
              total: filteredRows.length,
            })}
          </p>
        )}

        {isProcessing && progress && (
          <div
            data-testid="import-progress-bar"
            className="space-y-1.5 rounded-lg border border-border bg-muted/30 p-3"
          >
            <div className="flex items-center justify-between text-xs font-medium text-foreground">
              <span
                role="status"
                aria-live="polite"
                className="flex items-center gap-1.5"
              >
                <Loader2
                  className="h-3.5 w-3.5 animate-spin"
                  aria-hidden="true"
                />
                <span>
                  {t("candidates.import.review.progressLabel", {
                    processed: progress.processed,
                    total: progress.total,
                  })}
                </span>
              </span>
              <span className="tabular-nums">{progressPct}%</span>
            </div>
            <div
              role="progressbar"
              aria-label={t("candidates.import.review.progressLabel", {
                processed: progress.processed,
                total: progress.total,
              })}
              aria-valuenow={progressPct}
              aria-valuemin={0}
              aria-valuemax={100}
              className="h-2 w-full overflow-hidden rounded-full bg-muted"
            >
              <div
                className="h-full bg-primary transition-all"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="rounded-lg border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-xs font-medium text-destructive"
          >
            {errorMsg}
          </div>
        )}
      </div>

      <div className="flex items-center justify-between gap-3">
        <Button
          type="button"
          variant="outline"
          disabled={isProcessing}
          onClick={onBack}
          className="h-9 px-4 text-xs font-medium gap-1.5 cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{t("common.back")}</span>
        </Button>

        <Button
          type="button"
          data-testid="import-commit-btn"
          disabled={isProcessing || stats.actionableCount === 0}
          onClick={onCommit}
          className="h-9 px-4 text-xs font-semibold gap-1.5 cursor-pointer"
        >
          {isProcessing ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span>
            {t("candidates.import.review.importButton", {
              count: stats.actionableCount,
            })}
          </span>
        </Button>
      </div>
    </div>
  );
}
