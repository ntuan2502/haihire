"use client";

import Link from "next/link";
import {
  Calendar,
  Clock,
  Copy,
  ExternalLink,
  Eye,
  MapPin,
  Pencil,
  Trash2,
} from "lucide-react";
import type { Job } from "@/types";
import {
  JobStatusBadge,
  MobileOverflowMenu,
  StatusBadge,
  type MobileOverflowAction,
} from "@/components/shared";
import { useLocalization } from "@/components/providers";
import { useAuth } from "@/context/auth-context";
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
  const { t, locale } = useI18n();
  const { localization } = useLocalization();
  const { copy } = useCopyToClipboard();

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
      id: "copy",
      label: t("jobs.copyPublicLink"),
      icon: Copy,
      onSelect: () => {
        void handleCopyPublicLink();
      },
    },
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
          {visibleColumns.hiringTarget &&
            (hasOpeningsTarget || deadlineBadge || formattedDeadline) && (
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                {hasOpeningsTarget && (
                  <StatusBadge
                    tone={
                      counts.hired >= (job.openings ?? 0)
                        ? "success"
                        : "neutral"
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
