"use client";

import type { ComponentType, SVGProps } from "react";
import { Briefcase, FileText, Inbox, Users } from "lucide-react";
import { MetricCard, type MetricCardColor } from "@/components/shared";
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
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  color: MetricCardColor;
  loading: boolean;
  highlightAmber?: boolean;
}

const GRID_COLUMNS_BY_COUNT: Record<number, string> = {
  1: "grid-cols-1",
  2: "grid-cols-2",
  3: "grid-cols-2 sm:grid-cols-3",
  4: "grid-cols-2 xl:grid-cols-4",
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
            icon: Briefcase,
            color: "blue" as const,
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
            icon: Users,
            color: "indigo" as const,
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
            icon: FileText,
            color: "slate" as const,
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
            icon: Inbox,
            color: (!statsLoading && toReviewCount > 0
              ? "amber"
              : "slate") as MetricCardColor,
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
        GRID_COLUMNS_BY_COUNT[cards.length] ?? "grid-cols-2 xl:grid-cols-4",
      )}
    >
      {cards.map((card) => (
        <MetricCard
          key={card.id}
          href={card.href}
          label={card.title}
          icon={card.icon}
          color={card.color}
          value={
            card.loading ? (
              <Skeleton className="h-7 sm:h-8 w-14 sm:w-16 inline-block align-middle" />
            ) : (
              card.value
            )
          }
          subtext={
            card.loading ? (
              <Skeleton className="h-3.5 w-24 sm:w-28 inline-block align-middle" />
            ) : (
              card.subtitle
            )
          }
          className={cn(
            cards.length === 3 && "last:col-span-2 sm:last:col-span-1",
            card.highlightAmber &&
              "border-amber-300/80 dark:border-amber-800/70",
          )}
        />
      ))}
    </div>
  );
}
