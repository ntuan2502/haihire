"use client";

import type { JobStatus } from "@/types";
import { useI18n } from "@/i18n";
import { cn } from "@/lib/utils";

export interface JobStatusPresentation {
  labelKey:
    | "jobs.openStatus"
    | "jobs.closed"
    | "jobs.archivedStatus"
    | "jobs.draftStatus";
  badgeClassName: string;
}

const JOB_STATUS_PRESENTATIONS: Record<string, JobStatusPresentation> = {
  PUBLISHED: {
    labelKey: "jobs.openStatus",
    badgeClassName:
      "bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/70",
  },
  CLOSED: {
    labelKey: "jobs.closed",
    badgeClassName: "bg-secondary text-secondary-foreground border-border",
  },
  ARCHIVED: {
    labelKey: "jobs.archivedStatus",
    badgeClassName: "bg-muted text-muted-foreground border-border",
  },
  DRAFT: {
    labelKey: "jobs.draftStatus",
    badgeClassName:
      "bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/70",
  },
};

export function getJobStatusPresentation(
  status: JobStatus | string,
): JobStatusPresentation {
  return JOB_STATUS_PRESENTATIONS[status] ?? JOB_STATUS_PRESENTATIONS.DRAFT;
}

export interface JobStatusBadgeProps {
  status: JobStatus | string;
  className?: string;
}

export function JobStatusBadge({
  status,
  className = "",
}: JobStatusBadgeProps) {
  const { t } = useI18n();
  const { labelKey, badgeClassName } = getJobStatusPresentation(status);

  return (
    <span
      className={cn(
        "inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium border shrink-0 whitespace-nowrap",
        badgeClassName,
        className,
      )}
    >
      {t(labelKey)}
    </span>
  );
}
