"use client";

import { Mail, Building2, Trash2, Eye, Loader2 } from "lucide-react";
import { AppButton, StageBadge } from "@/components/shared";
import { TableCell, TableRow } from "@/components/ui/table";
import { cn, formatRelativeTime, getCandidateDisplayName } from "@/lib/utils";
import { getScoreTextColorClass } from "@/components/applications/ai-score-helpers";
import { getJobTypeLabel } from "@/lib/jobs";
import type { Application, Job } from "@/types";
import { useHasPermission } from "@/hooks/use-has-permission";
import { useI18n } from "@/i18n";

interface ApplicationsTableRowProps {
  application: Application;
  job: Job | null;
  visibleColumns: {
    candidate: boolean;
    email: boolean;
    job: boolean;
    status: boolean;
    score: boolean;
    applied: boolean;
  };
  onSelectApp: (app: Application) => void;
  onDeleteApp: (app: Application) => void;
  canEdit?: boolean;
}

export function ApplicationsTableRow({
  application,
  job,
  visibleColumns,
  onSelectApp,
  onDeleteApp,
  canEdit,
}: ApplicationsTableRowProps) {
  const { t, locale } = useI18n();
  const canDeleteApplication = useHasPermission("application:delete");
  const displayName = getCandidateDisplayName(application);
  const jobName = job?.title || t("candidates.role");
  const jobTypeLabel = getJobTypeLabel(job?.type, t);
  const jobTitleTooltip = jobTypeLabel
    ? `${jobName} (${jobTypeLabel})`
    : jobName;

  return (
    <TableRow
      onClick={() => onSelectApp(application)}
      className="cursor-pointer"
    >
      {/* Candidate Name */}
      {visibleColumns.candidate && (
        <TableCell className="px-2 2xl:px-3.5 font-semibold text-foreground whitespace-nowrap">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelectApp(application);
            }}
            className="text-left font-semibold text-foreground hover:text-primary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded cursor-pointer truncate max-w-[140px] 2xl:max-w-[240px] block"
          >
            {displayName}
          </button>
        </TableCell>
      )}

      {/* Email */}
      {visibleColumns.email && (
        <TableCell className="px-2 2xl:px-3.5 whitespace-nowrap">
          <div
            title={application.candidateEmail || undefined}
            className="flex items-center gap-1.5 text-muted-foreground max-w-[165px] 2xl:max-w-[290px] overflow-hidden"
          >
            <Mail
              className="h-3.5 w-3.5 text-muted-foreground shrink-0 hidden 2xl:block"
              aria-hidden="true"
            />
            <span className="truncate min-w-0">
              {application.candidateEmail}
            </span>
          </div>
        </TableCell>
      )}

      {/* Job */}
      {visibleColumns.job && (
        <TableCell className="px-2 2xl:px-3.5 whitespace-nowrap">
          <div
            title={jobTitleTooltip}
            className="flex items-start gap-2 max-w-[155px] 2xl:max-w-[310px] overflow-hidden"
          >
            <Building2
              className="h-3.5 w-3.5 mt-0.5 text-muted-foreground shrink-0 hidden 2xl:block"
              aria-hidden="true"
            />
            <div className="min-w-0 leading-snug">
              <p className="font-medium text-foreground truncate">{jobName}</p>
              {jobTypeLabel && (
                <p className="text-xs text-muted-foreground font-normal truncate">
                  {jobTypeLabel}
                </p>
              )}
            </div>
          </div>
        </TableCell>
      )}

      {/* Status */}
      {visibleColumns.status && (
        <TableCell className="px-2 2xl:px-3.5 whitespace-nowrap">
          <StageBadge stage={application.stage} />
        </TableCell>
      )}

      {/* Score */}
      {visibleColumns.score && (
        <TableCell className="px-2 2xl:px-3.5 text-muted-foreground whitespace-nowrap">
          {application.aiScoreStatus === "PENDING" ||
          application.aiScoreStatus === "PROCESSING" ? (
            <span
              title={t("applications.aiEvaluation.scoringInProgress")}
              className="inline-flex items-center gap-1 text-xs text-primary"
            >
              <Loader2
                className="h-3.5 w-3.5 animate-spin"
                aria-hidden="true"
              />
              <span className="sr-only">
                {t("applications.aiEvaluation.scoringInProgress")}
              </span>
            </span>
          ) : typeof application.matchScore === "number" ? (
            <span
              className={cn(
                "font-mono tabular-nums font-semibold",
                getScoreTextColorClass(application.matchScore),
              )}
            >
              {application.matchScore}%
            </span>
          ) : (
            "—"
          )}
        </TableCell>
      )}

      {/* Applied */}
      {visibleColumns.applied && (
        <TableCell className="px-2 2xl:px-3.5 text-muted-foreground whitespace-nowrap tabular-nums">
          {formatRelativeTime(application.createdAt, {
            defaultLanguage: locale,
          })}
        </TableCell>
      )}

      {/* Actions */}
      <TableCell className="px-1.5 2xl:px-3 text-right whitespace-nowrap">
        <div className="flex items-center justify-end gap-0.5 2xl:gap-1">
          {/* Quick View */}
          <AppButton
            variant="ghost"
            size="icon"
            icon={Eye}
            href={`/applications/${application.id}`}
            onClick={(e) => e.stopPropagation()}
            title={t("common.view")}
            aria-label={`${t("common.view")}: ${displayName}`}
            className="text-muted-foreground hover:text-foreground"
          />
          {canEdit && canDeleteApplication && (
            <AppButton
              type="button"
              variant="ghost"
              size="icon"
              icon={Trash2}
              onClick={(e) => {
                e.stopPropagation();
                onDeleteApp(application);
              }}
              title={t("common.delete")}
              aria-label={`${t("common.delete")}: ${displayName}`}
              className="text-muted-foreground hover:text-destructive hover:bg-destructive/10"
            />
          )}
        </div>
      </TableCell>
    </TableRow>
  );
}
