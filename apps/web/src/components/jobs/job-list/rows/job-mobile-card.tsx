"use client";

import Link from "next/link";
import { ExternalLink, Eye, MapPin, Pencil, Trash2 } from "lucide-react";
import type { Job } from "@/types";
import {
  JobStatusBadge,
  MobileOverflowMenu,
  type MobileOverflowAction,
} from "@/components/shared";
import { useAuth } from "@/context/auth-context";
import {
  useHasAnyPermission,
  useHasPermission,
} from "@/hooks/use-has-permission";
import { useI18n } from "@/i18n";
import { buildCareerJobPath, getJobTypeLabel } from "@/lib/jobs";
import type { JobStageCounts, VisibleColumns } from "../types";
import { JobStageBadgeGroup } from "./job-stage-badge-group";

export interface JobMobileCardProps {
  job: Job;
  counts: JobStageCounts;
  visibleColumns: VisibleColumns;
  onDeleteJob: (jobId: string) => void;
}

export function JobMobileCard({
  job,
  counts,
  visibleColumns,
  onDeleteJob,
}: JobMobileCardProps) {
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

  const actions: MobileOverflowAction[] = [
    ...(canOpenJobWorkspace
      ? [
          {
            id: "view",
            label: t("common.view"),
            icon: Eye,
            href: `/jobs/${job.id}`,
          },
        ]
      : []),
    {
      id: "public",
      label: t("jobs.viewPublicPage"),
      icon: ExternalLink,
      href: publicJobHref,
      external: true,
    },
    ...(canUpdateJob
      ? [
          {
            id: "edit",
            label: t("common.edit"),
            icon: Pencil,
            href: `/jobs/${job.id}/settings`,
          },
        ]
      : []),
    ...(canDeleteJob
      ? [
          {
            id: "delete",
            label: t("common.delete"),
            icon: Trash2,
            destructive: true,
            onSelect: () => onDeleteJob(job.id),
          },
        ]
      : []),
  ];

  return (
    <div className="p-3.5 space-y-2.5 bg-card text-card-foreground">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            {canOpenJobWorkspace ? (
              <Link
                href={`/jobs/${job.id}`}
                className="text-sm font-semibold text-foreground hover:underline underline-offset-4 break-words"
              >
                {job.title}
              </Link>
            ) : (
              <span className="text-sm font-semibold text-foreground break-words">
                {job.title}
              </span>
            )}
            {visibleColumns.status && <JobStatusBadge status={job.status} />}
          </div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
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

        <MobileOverflowMenu
          visibility="always"
          size="sm"
          ariaLabel={`${t("common.actions")}: ${job.title}`}
          actions={actions}
        />
      </div>

      {visibleColumns.pipeline && (
        <div className="pt-1 border-t border-border/60">
          <JobStageBadgeGroup jobId={job.id} counts={counts} />
        </div>
      )}
    </div>
  );
}
