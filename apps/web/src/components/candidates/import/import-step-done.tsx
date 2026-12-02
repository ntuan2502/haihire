"use client";

import Link from "next/link";
import { CheckCircle2, Download, Kanban, RotateCcw, Users } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { useI18n } from "@/i18n";
import { cn } from "@/lib/utils";

export interface ImportSummaryTotals {
  totalRows: number;
  created: number;
  updated: number;
  skipped: number;
  failed: number;
  applicationsCreated: number;
}

export interface ImportStepDoneProps {
  summary: ImportSummaryTotals;
  selectedJobId: string;
  failedRowCount: number;
  onDownloadFailedRows: () => void;
  onReset: () => void;
}

export function ImportStepDone({
  summary,
  selectedJobId,
  failedRowCount,
  onDownloadFailedRows,
  onReset,
}: ImportStepDoneProps) {
  const { t } = useI18n();

  return (
    <div
      data-testid="import-done-panel"
      className="rounded-xl border border-border bg-card p-6 shadow-xs space-y-6"
    >
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400 shrink-0">
          <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
        </div>
        <div>
          <h2 className="text-base font-semibold text-foreground">
            {t("candidates.import.done.title")}
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            {t("candidates.import.done.subtitle")}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 dark:border-emerald-900/50 dark:bg-emerald-950/20 p-3">
          <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
            {t("candidates.import.done.createdCount")}
          </p>
          <p className="text-xl font-semibold text-emerald-700 dark:text-emerald-300 mt-1 tabular-nums">
            {summary.created}
          </p>
        </div>
        <div className="rounded-lg border border-sky-200 bg-sky-50/50 dark:border-sky-900/50 dark:bg-sky-950/20 p-3">
          <p className="text-[11px] font-medium text-sky-700 dark:text-sky-300">
            {t("candidates.import.done.updatedCount")}
          </p>
          <p className="text-xl font-semibold text-sky-700 dark:text-sky-300 mt-1 tabular-nums">
            {summary.updated}
          </p>
        </div>
        <div className="rounded-lg border border-border bg-muted/40 p-3">
          <p className="text-[11px] font-medium text-muted-foreground">
            {t("candidates.import.done.skippedCount")}
          </p>
          <p className="text-xl font-semibold text-foreground mt-1 tabular-nums">
            {summary.skipped}
          </p>
        </div>
        <div className="rounded-lg border border-rose-200 bg-rose-50/50 dark:border-rose-900/50 dark:bg-rose-950/20 p-3">
          <p className="text-[11px] font-medium text-rose-700 dark:text-rose-300">
            {t("candidates.import.done.failedCount")}
          </p>
          <p className="text-xl font-semibold text-rose-700 dark:text-rose-300 mt-1 tabular-nums">
            {summary.failed}
          </p>
        </div>
        {selectedJobId && (
          <div className="rounded-lg border border-primary/30 bg-primary/5 p-3">
            <p className="text-[11px] font-medium text-primary">
              {t("candidates.import.done.applicationsCount")}
            </p>
            <p className="text-xl font-semibold text-primary mt-1 tabular-nums">
              {summary.applicationsCreated}
            </p>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3 pt-1">
        <Link
          href="/candidates"
          className={cn(
            buttonVariants({ variant: "default", size: "sm" }),
            "h-9 px-4 text-xs font-semibold gap-1.5 cursor-pointer",
          )}
        >
          <Users className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{t("candidates.import.done.viewCandidates")}</span>
        </Link>

        {selectedJobId && (
          <Link
            href={`/jobs/${selectedJobId}/pipeline`}
            className={cn(
              buttonVariants({ variant: "outline", size: "sm" }),
              "h-9 px-4 text-xs font-medium gap-1.5 cursor-pointer",
            )}
          >
            <Kanban className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t("candidates.import.done.openJobPipeline")}</span>
          </Link>
        )}

        {failedRowCount > 0 && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onDownloadFailedRows}
            className="h-9 px-4 text-xs font-medium gap-1.5 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t("candidates.import.done.downloadFailedRows")}</span>
          </Button>
        )}

        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onReset}
          className="h-9 px-3 text-xs font-medium gap-1.5 cursor-pointer"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{t("candidates.import.done.importAnother")}</span>
        </Button>
      </div>
    </div>
  );
}
