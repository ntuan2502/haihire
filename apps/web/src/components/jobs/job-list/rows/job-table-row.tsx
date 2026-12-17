"use client";

import Link from "next/link";
import {
  Calendar,
  Check,
  Clock,
  Copy,
  ExternalLink,
  MapPin,
  Pencil,
  Trash2,
} from "lucide-react";
import type { Job } from "@/types";
import { AppButton, JobStatusBadge, StatusBadge } from "@/components/shared";
import { TableCell, TableRow } from "@/components/ui/table";
import { useLocalization } from "@/components/providers";
import { useCopyToClipboard } from "@/hooks/use-copy-to-clipboard";
import {
  useHasAnyPermission,
  useHasPermission,
} from "@/hooks/use-has-permission";
import { useI18n } from "@/i18n";
import {
  buildCareerJobPath,
  formatDateOnlyDisplay,
  formatLocalizedSalary,
  getJobDeadlineBadgeInfo,
  getJobTypeLabel,
  getWorkplaceLabel,
} from "@/lib/jobs";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import { useAuth } from "@/context/auth-context";
import type { JobStageCounts, VisibleColumns } from "../types";
import { JobStageBadgeGroup } from "./job-stage-badge-group";

export interface JobTableRowProps {
  job: Job;
  counts: JobStageCounts;
  visibleColumns: VisibleColumns;
  onDeleteJob: (jobId: string) => void;
}

export function JobTableRow({
  job,
  counts,
  visibleColumns,
  onDeleteJob,
}: JobTableRowProps) {
  const canUpdateJob = useHasPermission("job:update");
  const canDeleteJob = useHasPermission("job:delete");
  const canOpenJobWorkspace = useHasAnyPermission([
    "application:view",
    "application:view_assigned",
    "sourcing:view",
    "job:update",
  ]);
  const { user } = useAuth();
  const { t, locale } = useI18n();
  const { localization } = useLocalization();
  const { copied, copy } = useCopyToClipboard({ resetDelayMs: 1800 });

  const orgSlug = job.organization?.slug || user?.organization?.slug || "";
  const publicJobHref = orgSlug ? buildCareerJobPath(orgSlug, job) : "/careers";
  const jobTypeLabel = getJobTypeLabel(job.type, t);
  const workplaceLabel = getWorkplaceLabel(job.workplace, t);
  const salaryLabel = formatLocalizedSalary(job, t);

  const hasOpeningsTarget =
    typeof job.openings === "number" && job.openings > 0;
  const deadlineBadge = getJobDeadlineBadgeInfo(job.applicationDeadline, t);
  const formattedDeadline = job.applicationDeadline
    ? formatDateOnlyDisplay(
        job.applicationDeadline,
        localization,
        locale ?? "vi",
      )
    : "";

  const handleCopyPublicLink = async () => {
    const url =
      typeof window !== "undefined"
        ? `${window.location.origin}${publicJobHref}`
        : publicJobHref;
    const ok = await copy(url);
    if (ok) {
      toast.success(t("jobs.linkCopiedToast"));
    }
  };

  return (
    <TableRow className="hover:bg-muted/40 transition-colors group">
      {/* 1. Job Title & Meta (Always Visible) */}
      <TableCell className="py-4 px-5 whitespace-normal">
        <div className="space-y-1">
          {canOpenJobWorkspace ? (
            <Link
              href={`/jobs/${job.id}`}
              className="text-sm font-semibold text-foreground group-hover:underline underline-offset-4 transition-colors block"
            >
              {job.title}
            </Link>
          ) : (
            <span className="text-sm font-semibold text-foreground block">
              {job.title}
            </span>
          )}
          <div className="flex items-center gap-2 text-xs text-muted-foreground flex-wrap">
            <span className="font-medium text-foreground/80">
              {job.department || t("jobs.wizard.generalDepartment")}
            </span>
            {jobTypeLabel && (
              <>
                <span aria-hidden="true">•</span>
                <span>{jobTypeLabel}</span>
              </>
            )}
            {workplaceLabel && (
              <>
                <span aria-hidden="true">•</span>
                <span>{workplaceLabel}</span>
              </>
            )}
            <span aria-hidden="true">•</span>
            <span className="inline-flex items-center gap-0.5">
              <MapPin
                className="h-3 w-3 text-muted-foreground shrink-0"
                aria-hidden="true"
              />
              <span>{job.location || t("jobs.defaultLocation")}</span>
            </span>
          </div>
          {salaryLabel && (
            <div className="text-xs text-muted-foreground">{salaryLabel}</div>
          )}
        </div>
      </TableCell>

      {/* 2. Target & Deadline */}
      {visibleColumns.hiringTarget && (
        <TableCell className="py-4 px-4 whitespace-nowrap align-top">
          {!hasOpeningsTarget && !deadlineBadge && !formattedDeadline ? (
            <span className="text-xs text-muted-foreground">—</span>
          ) : (
            <div className="flex flex-col items-start gap-1.5">
              {hasOpeningsTarget && (
                <StatusBadge
                  tone={
                    counts.hired >= (job.openings ?? 0) ? "success" : "neutral"
                  }
                  className="tabular-nums"
                >
                  {t("dashboard.hiredTarget", {
                    hired: counts.hired,
                    openings: job.openings ?? 0,
                  })}
                </StatusBadge>
              )}
              {deadlineBadge ? (
                <StatusBadge className={cn("gap-1", deadlineBadge.className)}>
                  <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>{deadlineBadge.label}</span>
                </StatusBadge>
              ) : formattedDeadline ? (
                <span className="inline-flex items-center gap-1 text-xs text-muted-foreground tabular-nums">
                  <Calendar className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>{formattedDeadline}</span>
                </span>
              ) : null}
            </div>
          )}
        </TableCell>
      )}

      {/* 3. Pipeline Funnel Progress Bar & Stage Dots */}
      {visibleColumns.pipeline && (
        <TableCell className="py-4 px-4 whitespace-normal">
          <JobStageBadgeGroup jobId={job.id} counts={counts} />
        </TableCell>
      )}

      {/* 4. Status Badge */}
      {visibleColumns.status && (
        <TableCell className="py-4 px-4 whitespace-nowrap">
          <JobStatusBadge status={job.status} />
        </TableCell>
      )}

      {/* 5. Actions */}
      <TableCell className="py-4 px-5 text-right whitespace-nowrap">
        <div className="flex items-center justify-end gap-1.5">
          <AppButton
            type="button"
            variant="ghost"
            size="icon"
            icon={copied ? Check : Copy}
            onClick={() => {
              void handleCopyPublicLink();
            }}
            title={t("jobs.copyPublicLink")}
            aria-label={`${t("jobs.copyPublicLink")}: ${job.title}`}
            className={cn(
              "text-muted-foreground hover:text-foreground",
              copied && "text-emerald-600 dark:text-emerald-400",
            )}
          />

          <AppButton
            href={publicJobHref}
            target="_blank"
            rel="noopener noreferrer"
            prefetch={false}
            variant="ghost"
            size="icon"
            icon={ExternalLink}
            title={t("jobs.viewPublicPage")}
            aria-label={`${t("jobs.viewPublicPage")}: ${job.title}`}
            className="text-muted-foreground hover:text-foreground"
          />

          {canUpdateJob && (
            <AppButton
              href={`/jobs/${job.id}/settings`}
              variant="ghost"
              size="icon"
              icon={Pencil}
              title={t("common.edit")}
              aria-label={`${t("common.edit")}: ${job.title}`}
              className="text-muted-foreground hover:text-foreground"
            />
          )}

          {canDeleteJob && (
            <AppButton
              type="button"
              variant="ghost"
              size="icon"
              icon={Trash2}
              onClick={() => onDeleteJob(job.id)}
              title={t("common.delete")}
              aria-label={`${t("common.delete")}: ${job.title}`}
              className="text-muted-foreground hover:text-destructive hover:bg-destructive/10"
            />
          )}
        </div>
      </TableCell>
    </TableRow>
  );
}
