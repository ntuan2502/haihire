"use client";

import { useMemo, Suspense, type ReactNode } from "react";
import Link from "next/link";
import axios from "axios";
import { useParams, usePathname } from "next/navigation";
import {
  useHasAnyPermission,
  useHasPermission,
  usePermissionState,
} from "@/hooks/use-has-permission";
import { useJob } from "@/hooks/use-queries";
import {
  AppButton,
  CountBadge,
  JobStatusBadge,
  LoadingSpinner,
  StatusState,
} from "@/components/shared";
import {
  ArrowLeft,
  Columns3,
  FileText,
  BarChart2,
  Settings,
} from "lucide-react";
import { getJobTypeLabel } from "@/lib/jobs";
import { useI18n } from "@/i18n";

function JobDetailLayoutContent({ children }: { children: ReactNode }) {
  const params = useParams();
  const pathname = usePathname();
  const rawJobId = params?.id;
  const jobId = Array.isArray(rawJobId) ? rawJobId[0] : (rawJobId as string);

  const { t } = useI18n();
  const { allowed: canViewJobs, isLoading: viewPermLoading } =
    usePermissionState("job:view");
  const canViewApplications = useHasAnyPermission([
    "application:view",
    "application:view_assigned",
  ]);
  const canViewSourcing = useHasPermission("sourcing:view");
  const canUpdateJob = useHasPermission("job:update");

  const {
    data: job,
    isLoading: jobLoading,
    error: jobError,
  } = useJob(jobId, { enabled: canViewJobs });

  // Active tab based on pathname
  const activeNavTab = useMemo(() => {
    if (pathname.includes("/applications")) return "applications";
    if (pathname.includes("/pipeline")) return "pipeline";
    if (pathname.includes("/settings")) return "settings";
    if (pathname.includes("/source-tracking")) return "source-tracking";
    return "pipeline";
  }, [pathname]);

  const isForbiddenError =
    axios.isAxiosError(jobError) && jobError.response?.status === 403;

  if (viewPermLoading) {
    return <LoadingSpinner />;
  }

  if (!canViewJobs || isForbiddenError) {
    return (
      <div className="flex-1 min-h-0 w-full flex flex-col bg-background text-foreground font-sans">
        <StatusState
          status="403"
          variant="page"
          actionLabel={t("common.dashboard")}
          actionHref="/dashboard"
        />
      </div>
    );
  }

  if (jobLoading) {
    return <LoadingSpinner />;
  }

  if (!job) {
    return (
      <div className="flex-1 min-h-0 w-full flex flex-col bg-background text-foreground font-sans">
        <StatusState
          status="404"
          variant="page"
          title={t("careers.jobNotFound")}
          description={t("careers.jobNotFoundDesc")}
          actionLabel={t("jobs.allJobs")}
          actionHref="/jobs"
        />
      </div>
    );
  }

  const jobTypeLabel = getJobTypeLabel(job.type, t);
  const subTabs: Array<{
    id: string;
    href: string;
    label: string;
    icon: typeof Columns3;
    count?: number;
  }> = [
    ...(canViewApplications
      ? [
          {
            id: "pipeline",
            href: `/jobs/${jobId}/pipeline`,
            label: t("jobs.tabs.pipeline"),
            icon: Columns3,
          },
          {
            id: "applications",
            href: `/jobs/${jobId}/applications`,
            label: t("jobs.tabs.applications"),
            icon: FileText,
            count: job.applicationsCount,
          },
        ]
      : []),
    ...(canViewSourcing
      ? [
          {
            id: "source-tracking",
            href: `/jobs/${jobId}/source-tracking`,
            label: t("jobs.tabs.sourceTracking"),
            icon: BarChart2,
            count: job.trackingLinksCount,
          },
        ]
      : []),
    ...(canUpdateJob
      ? [
          {
            id: "settings",
            href: `/jobs/${jobId}/settings`,
            label: t("jobs.tabs.settings"),
            icon: Settings,
          },
        ]
      : []),
  ];

  return (
    <div className="h-[calc(100dvh-3.5rem)] min-h-0 w-full flex flex-col bg-background text-foreground font-sans overflow-hidden transition-colors duration-200">
      {/* 1. Job Workspace Header: Single Compact Desktop Row */}
      <header className="shrink-0 border-b border-border bg-card text-card-foreground z-20 px-4 py-2 sm:px-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2">
        {/* Left: Back link, clean job title & explicit status badge */}
        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1">
          <AppButton
            href="/jobs"
            variant="ghost"
            icon={ArrowLeft}
            responsiveIconOnly
            aria-label={t("jobs.allJobs")}
            title={t("jobs.allJobs")}
            className="shrink-0 -ml-2 sm:ml-0 text-muted-foreground hover:text-foreground"
          >
            {t("jobs.allJobs")}
          </AppButton>

          <div className="hidden sm:block h-4 w-px bg-border shrink-0" />

          <h1
            title={`${job.title}${jobTypeLabel ? ` (${jobTypeLabel})` : ""}`}
            className="text-sm sm:text-base font-bold text-foreground truncate min-w-0"
          >
            {job.title}
            {jobTypeLabel && (
              <span className="font-normal text-muted-foreground">
                {" "}
                ({jobTypeLabel})
              </span>
            )}
          </h1>

          <JobStatusBadge status={job.status} />
        </div>

        {/* Right: Feature Navigation Tabs */}
        {subTabs.length > 0 && (
          <nav
            aria-label={t("jobs.title")}
            className="flex items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden text-xs font-medium text-muted-foreground shrink-0 max-w-full"
          >
            {subTabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeNavTab === tab.id;
              return (
                <Link
                  key={tab.id}
                  href={tab.href}
                  aria-current={isActive ? "page" : undefined}
                  className={`px-2.5 py-1.5 rounded-md flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? "bg-muted text-foreground font-semibold shadow-2xs border border-border"
                      : "hover:bg-accent hover:text-accent-foreground"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{tab.label}</span>
                  {typeof tab.count === "number" && (
                    <CountBadge
                      count={tab.count}
                      tone={isActive ? "primary" : "muted"}
                    />
                  )}
                </Link>
              );
            })}
          </nav>
        )}
      </header>

      {/* Main Workspace Area (Sub-pages render here) */}
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
        {children}
      </div>
    </div>
  );
}

export default function JobDetailLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<LoadingSpinner />}>
      <JobDetailLayoutContent>{children}</JobDetailLayoutContent>
    </Suspense>
  );
}
