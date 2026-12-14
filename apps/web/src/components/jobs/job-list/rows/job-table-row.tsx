"use client";

import Link from "next/link";
import { MapPin, ExternalLink, Eye, Pencil, Trash2 } from "lucide-react";
import type { Job } from "@/types";
import { AppButton, JobStatusBadge } from "@/components/shared";
import { TableCell, TableRow } from "@/components/ui/table";
import { useI18n } from "@/i18n";
import { buildCareerJobPath, getJobTypeLabel } from "@/lib/jobs";
import { useAuth } from "@/context/auth-context";
import type { JobStageCounts, VisibleColumns } from "../types";
import { JobStageBadgeGroup } from "./job-stage-badge-group";
import {
  useHasAnyPermission,
  useHasPermission,
} from "@/hooks/use-has-permission";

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
  const { t } = useI18n();
  const orgSlug = job.organization?.slug || user?.organization?.slug || "";
  const publicJobHref = orgSlug ? buildCareerJobPath(orgSlug, job) : "/careers";
  const jobTypeLabel = getJobTypeLabel(job.type, t);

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
            <span aria-hidden="true">•</span>
            <span className="inline-flex items-center gap-0.5">
              <MapPin
                className="h-3 w-3 text-muted-foreground shrink-0"
                aria-hidden="true"
              />
              <span>{job.location || t("jobs.defaultLocation")}</span>
            </span>
          </div>
        </div>
      </TableCell>

      {/* 2. Pipeline Funnel Progress Bar & Stage Pills */}
      {visibleColumns.pipeline && (
        <TableCell className="py-4 px-4 whitespace-normal">
          <JobStageBadgeGroup jobId={job.id} counts={counts} />
        </TableCell>
      )}

      {/* 3. Status Badge */}
      {visibleColumns.status && (
        <TableCell className="py-4 px-4 whitespace-nowrap">
          <JobStatusBadge status={job.status} />
        </TableCell>
      )}

      {/* 4. Actions */}
      <TableCell className="py-4 px-5 text-right whitespace-nowrap">
        <div className="flex items-center justify-end gap-1.5">
          <AppButton
            href={publicJobHref}
            target="_blank"
            rel="noopener noreferrer"
            prefetch={false}
            variant="ghost"
            size="icon-sm"
            icon={ExternalLink}
            title={t("jobs.viewPublicPage")}
            aria-label={`${t("jobs.viewPublicPage")}: ${job.title}`}
            className="text-muted-foreground hover:text-foreground"
          />

          {canOpenJobWorkspace && (
            <AppButton
              href={`/jobs/${job.id}`}
              variant="ghost"
              size="icon-sm"
              icon={Eye}
              title={t("common.view")}
              aria-label={`${t("common.view")}: ${job.title}`}
              className="text-muted-foreground hover:text-foreground"
            />
          )}

          {canUpdateJob && (
            <AppButton
              href={`/jobs/${job.id}/settings`}
              variant="ghost"
              size="icon-sm"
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
              size="icon-sm"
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
