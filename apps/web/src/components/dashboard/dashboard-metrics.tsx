"use client";

import Link from "next/link";
import { Skeleton } from "@/components/ui/skeleton";
import { useI18n } from "@/i18n";
import { cn } from "cn";

interface DashboardMetricsProps {
  openJobsCount: number;
  draftJobsCount: number;
  closedJobsCount?: number;
  totalCandidatesCount: number;
  totalApplicationsCount: number;
  toReviewCount: number;
  canViewJobs?: boolean;
  canViewCandidates?: boolean;
  canViewApplications?: boolean;
  jobsLoading?: boolean;
  candidatesLoading?: boolean;
  statsLoading?: boolean;
}

interface MetricCardItem {
  id: string;
  href: string;
  title: string;
  value: number;
  subtitle: string;
  loading: boolean;
  highlightAmber?: boolean;
}

const GRID_COLUMNS_BY_COUNT: Record<number, string> = {
  1: "grid-cols-1",
  2: "grid-cols-2",
  3: "grid-cols-2 sm:grid-cols-3",
  4: "grid-cols-2 lg:grid-cols-4",
};

export function DashboardMetrics({
  openJobsCount,
  draftJobsCount,
  closedJobsCount = 0,
  totalCandidatesCount,
  totalApplicationsCount,
  toReviewCount,
  canViewJobs = true,
  canViewCandidates = true,
  canViewApplications = true,
  jobsLoading = false,
  candidatesLoading = false,
  statsLoading = false,
}: DashboardMetricsProps) {
  const { t } = useI18n();

  const cards: MetricCardItem[] = [
    ...(canViewJobs
      ? [
          {
            id: "open-jobs",
            href: "/jobs?status=PUBLISHED",
            title: t("dashboard.openJobsUpper"),
            value: openJobsCount,
            subtitle:
              closedJobsCount > 0
                ? t("dashboard.draftsAndClosedCount", {
                    drafts: draftJobsCount,
                    closed: closedJobsCount,
                  })
                : t("dashboard.draftsCount", { count: draftJobsCount }),
            loading: jobsLoading,
          },
        ]
      : []),
    ...(canViewCandidates
      ? [
          {
            id: "candidates",
            href: "/candidates",
            title: t("dashboard.candidatesUpper"),
            value: totalCandidatesCount,
            subtitle: t("dashboard.talentPoolSubtitle"),
            loading: candidatesLoading,
          },
        ]
      : []),
    ...(canViewApplications
      ? [
          {
            id: "applications",
            href: "/applications",
            title: t("dashboard.applicationsUpper"),
            value: totalApplicationsCount,
            subtitle: t("dashboard.totalReceived"),
            loading: statsLoading,
          },
          {
            id: "to-review",
            href: "/applications?stage=APPLIED",
            title: t("dashboard.toReviewUpper"),
            value: toReviewCount,
            subtitle:
              toReviewCount > 0
                ? t("dashboard.youHaventViewed")
                : t("dashboard.allViewed"),
            loading: statsLoading,
            highlightAmber: !statsLoading && toReviewCount > 0,
          },
        ]
      : []),
  ];

  if (cards.length === 0) {
    return null;
  }

  return (
    <div
      className={cn(
        "grid gap-2.5 sm:gap-4",
        GRID_COLUMNS_BY_COUNT[cards.length] ?? "grid-cols-2 lg:grid-cols-4",
      )}
    >
      {cards.map((card) => (
        <Link
          key={card.id}
          href={card.href}
          className={cn(
            "relative overflow-hidden rounded-xl border bg-card p-3.5 sm:p-5 text-card-foreground transition-colors hover:border-primary/40 hover:bg-accent/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            cards.length === 3 && "last:col-span-2 sm:last:col-span-1",
            card.highlightAmber
              ? "border-amber-200/90 dark:border-amber-900/50"
              : "border-border",
          )}
        >
          <div
            className={cn(
              "text-xs font-medium truncate",
              card.highlightAmber
                ? "text-amber-600 dark:text-amber-400"
                : "text-muted-foreground",
            )}
          >
            {card.title}
          </div>

          {card.loading ? (
            <div className="mt-2 space-y-2">
              <Skeleton className="h-7 sm:h-8 w-14 sm:w-16" />
              <Skeleton className="h-3.5 w-24 sm:w-28" />
            </div>
          ) : (
            <>
              <div
                className={cn(
                  "mt-1 text-2xl sm:text-3xl font-medium font-mono tracking-tight tabular-nums",
                  card.highlightAmber
                    ? "text-amber-600 dark:text-amber-400"
                    : "text-foreground",
                )}
              >
                {card.value}
              </div>
              <div
                className={cn(
                  "mt-1 text-xs truncate",
                  card.highlightAmber
                    ? "text-amber-600/80 dark:text-amber-400/80"
                    : "text-muted-foreground",
                )}
              >
                {card.subtitle}
              </div>
            </>
          )}
        </Link>
      ))}
    </div>
  );
}
