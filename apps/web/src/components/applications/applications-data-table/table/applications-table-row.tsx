"use client";

import { Mail, Building2, Trash2, Eye, Loader2 } from "lucide-react";
import { AppButton } from "@/components/shared";
import { TableCell, TableRow } from "@/components/ui/table";
import {
  formatRelativeTime,
  getCandidateDisplayName,
  getStageInfo,
} from "@/lib/utils";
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
  const stageInfo = getStageInfo(application.stage);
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
        <TableCell className="px-4 sm:px-5 font-semibold text-foreground whitespace-nowrap">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelectApp(application);
            }}
            className="text-left font-semibold text-foreground hover:text-primary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded cursor-pointer"
          >
            {displayName}
          </button>
        </TableCell>
      )}

      {/* Email */}
      {visibleColumns.email && (
        <TableCell className="px-4 sm:px-5 whitespace-nowrap">
          <span
            title={application.candidateEmail || undefined}
            className="inline-flex items-center gap-1.5 text-muted-foreground max-w-[220px]"
          >
            <Mail
              className="h-3.5 w-3.5 text-muted-foreground shrink-0"
              aria-hidden="true"
            />
            <span className="truncate">{application.candidateEmail}</span>
          </span>
        </TableCell>
      )}

      {/* Job */}
      {visibleColumns.job && (
        <TableCell className="px-4 sm:px-5 whitespace-nowrap">
          <div
            title={jobTitleTooltip}
            className="flex items-start gap-2 max-w-[240px]"
          >
            <Building2
              className="h-3.5 w-3.5 mt-0.5 text-muted-foreground shrink-0"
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
        <TableCell className="px-4 sm:px-5 whitespace-nowrap">
          <span className="inline-flex items-center gap-1.5 text-foreground font-medium">
            <span
              className={`h-1.5 w-1.5 rounded-full ${stageInfo.dotColor}`}
              aria-hidden="true"
            />
            <span>{stageInfo.label}</span>
          </span>
        </TableCell>
      )}

      {/* Score */}
      {visibleColumns.score && (
        <TableCell className="px-4 sm:px-5 text-muted-foreground whitespace-nowrap">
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
            <span className="font-mono tabular-nums font-medium text-foreground">
              {application.matchScore}%
            </span>
          ) : (
            "—"
          )}
        </TableCell>
      )}

      {/* Applied */}
      {visibleColumns.applied && (
        <TableCell className="px-4 sm:px-5 text-muted-foreground whitespace-nowrap tabular-nums">
          {formatRelativeTime(application.createdAt, {
            defaultLanguage: locale,
          })}
        </TableCell>
      )}

      {/* Actions */}
      <TableCell className="px-4 sm:px-5 text-right whitespace-nowrap">
        <div className="flex items-center justify-end gap-1.5">
          {/* Quick View */}
          <AppButton
            variant="ghost"
            size="icon-sm"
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
              size="icon-sm"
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
