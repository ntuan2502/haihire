"use client";

import type { ComponentType, ReactNode, SVGProps } from "react";
import type {
  ApplicationDailyTrendPoint,
  ApplicationPeriodComparison,
} from "@haihire/shared";
import { Briefcase, FileText, Inbox, Users } from "lucide-react";
import { MetricCard, type MetricCardColor } from "@/components/shared";
import { Skeleton } from "@/components/ui/skeleton";
import { useI18n } from "@/i18n";
import { cn } from "cn";

interface DashboardMetricsProps {
  openJobsCount: number;
  draftJobsCount: number;
  closedJobsCount?: number;
  totalOpeningsCount?: number;
  hiredCount?: number;
  totalCandidatesCount: number;
  upcomingTodayCount?: number;
  totalApplicationsCount: number;
  periodApplicationsCount?: number;
  periodComparison?: ApplicationPeriodComparison;
  dailyTrend?: ApplicationDailyTrendPoint[];
  toReviewCount: number;
  awaitingFeedbackCount?: number;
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
  badge?: {
    text: string;
    variant?: "success" | "warning" | "danger" | "info" | "neutral";
  };
  footer?: ReactNode;
}

const GRID_COLUMNS_BY_COUNT: Record<number, string> = {
  1: "grid-cols-1",
  2: "grid-cols-2",
  3: "grid-cols-2 sm:grid-cols-3",
  4: "grid-cols-2 xl:grid-cols-4",
};

function renderSparklineBars(points: ApplicationDailyTrendPoint[] | undefined) {
  if (!points || points.length === 0) return null;
  const recent = points.slice(-14);
  const maxVal = Math.max(1, ...recent.map((p) => p.applications));
  return (
    <div className="flex items-end gap-0.5 h-5 pt-0.5" aria-hidden="true">
      {recent.map((pt) => {
        const pct =
          pt.applications > 0
            ? Math.max(18, Math.round((pt.applications / maxVal) * 100))
            : 8;
        return (
          <span
            key={pt.date}
            className={cn(
              "flex-1 rounded-xs transition-all",
              pt.applications > 0
                ? "bg-sky-500/75 dark:bg-sky-400/75"
                : "bg-muted",
            )}
            style={{ height: `${pct}%` }}
          />
        );
      })}
    </div>
  );
}

export function DashboardMetrics({
  openJobsCount,
  draftJobsCount,
  closedJobsCount = 0,
  totalOpeningsCount = 0,
  hiredCount = 0,
  totalCandidatesCount,
  upcomingTodayCount = 0,
  totalApplicationsCount,
  periodApplicationsCount,
  periodComparison,
  dailyTrend,
  toReviewCount,
  awaitingFeedbackCount = 0,
  canViewJobs = true,
  canViewCandidates = true,
  canViewApplications = true,
  jobsLoading = false,
  candidatesLoading = false,
  statsLoading = false,
}: DashboardMetricsProps) {
  const { t } = useI18n();

  const displayedApplications =
    periodApplicationsCount !== undefined
      ? periodApplicationsCount
      : totalApplicationsCount;

  const deltaPercent = periodComparison?.deltaPercent ?? null;
  const deltaBadge =
    !statsLoading && deltaPercent !== null
      ? {
          text: `${deltaPercent > 0 ? "+" : ""}${deltaPercent}%`,
          variant: (deltaPercent > 0
            ? "success"
            : deltaPercent < 0
              ? "danger"
              : "neutral") as "success" | "danger" | "neutral",
        }
      : undefined;

  const fillRatePercent =
    totalOpeningsCount > 0
      ? Math.min(100, Math.round((hiredCount / totalOpeningsCount) * 100))
      : 0;

  const hireRate =
    displayedApplications > 0
      ? Math.round(
          ((periodComparison?.currentHired ?? hiredCount) /
            displayedApplications) *
            100,
        )
      : 0;

  const applicationsSubtext =
    periodComparison?.avgTimeToHireDays != null
      ? `${t("dashboard.funnelHireRate", { rate: hireRate })} · ${t("dashboard.avgTimeToHireDays", { days: periodComparison.avgTimeToHireDays })}`
      : displayedApplications > 0
        ? t("dashboard.funnelHireRate", { rate: hireRate })
        : t("dashboard.totalReceived");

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
            badge:
              !jobsLoading && totalOpeningsCount > 0
                ? {
                    text: t("dashboard.openingsProgress", {
                      hired: hiredCount,
                      openings: totalOpeningsCount,
                    }),
                    variant: (fillRatePercent >= 100
                      ? "success"
                      : "neutral") as "success" | "neutral",
                  }
                : undefined,
            footer:
              !jobsLoading && totalOpeningsCount > 0 ? (
                <div
                  className="h-1.5 w-full rounded-full bg-muted overflow-hidden"
                  aria-hidden="true"
                >
                  <div
                    className="h-full rounded-full bg-sky-600 dark:bg-sky-400 transition-all"
                    style={{ width: `${fillRatePercent}%` }}
                  />
                </div>
              ) : undefined,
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
            badge:
              !candidatesLoading && upcomingTodayCount > 0
                ? {
                    text: t("dashboard.interviewsTodayBadge", {
                      count: upcomingTodayCount,
                    }),
                    variant: "info" as const,
                  }
                : undefined,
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
            value: displayedApplications,
            subtitle: applicationsSubtext,
            badge: deltaBadge,
            footer: !statsLoading ? renderSparklineBars(dailyTrend) : undefined,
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
              awaitingFeedbackCount > 0
                ? t("dashboard.awaitingCountInline", {
                    count: awaitingFeedbackCount,
                  })
                : toReviewCount > 0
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
          badge={card.badge}
          footer={card.footer}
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
