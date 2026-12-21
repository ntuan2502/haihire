"use client";

import { useEffect, useMemo, useRef, Suspense, type ReactNode } from "react";
import Link from "next/link";
import axios from "axios";
import { useParams, usePathname } from "next/navigation";
import { useAuth } from "@/context/auth-context";
import { useCopyToClipboard } from "@/hooks/use-copy-to-clipboard";
import { useHorizontalScroll } from "@/hooks/use-horizontal-scroll";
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
  StatusBadge,
  StatusState,
} from "@/components/shared";
import {
  BarChart2,
  Briefcase,
  Building2,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Columns3,
  Copy,
  ExternalLink,
  FileText,
  History,
  MapPin,
  Settings,
} from "lucide-react";
import {
  buildCareerJobPath,
  getJobDeadlineBadgeInfo,
  getJobTypeLabel,
  getWorkplaceLabel,
} from "@/lib/jobs";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import { useI18n } from "@/i18n";

function JobDetailLayoutContent({ children }: { children: ReactNode }) {
  const params = useParams();
  const pathname = usePathname();
  const rawJobId = params?.id;
  const jobId = Array.isArray(rawJobId) ? rawJobId[0] : (rawJobId as string);

  const { t } = useI18n();
  const { user } = useAuth();
  const { copied, copy } = useCopyToClipboard({ resetDelayMs: 1800 });
  const { allowed: canViewJobs, isLoading: viewPermLoading } =
    usePermissionState("job:view");
  const canViewApplications = useHasAnyPermission([
    "application:view",
    "application:view_assigned",
  ]);
  const canViewSourcing = useHasPermission("sourcing:view");
  const canUpdateJob = useHasPermission("job:update");
  const canViewAuditLog = useHasPermission("org:view_audit_log");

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

  const activeTabRef = useRef<HTMLAnchorElement | null>(null);
  const {
    ref: tabsNavRef,
    canScrollLeft,
    canScrollRight,
    updateScrollState,
    scrollBy: scrollTabsBy,
  } = useHorizontalScroll<HTMLElement>();
  useEffect(() => {
    activeTabRef.current?.scrollIntoView?.({
      inline: "nearest",
      block: "nearest",
    });
    updateScrollState();
  }, [activeNavTab, job?.id, updateScrollState]);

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
  const workplaceLabel = getWorkplaceLabel(job.workplace, t);
  const deadlineBadge = getJobDeadlineBadgeInfo(job.applicationDeadline, t);
  const orgSlug = job.organization?.slug || user?.organization?.slug || "";
  const publicJobHref = orgSlug ? buildCareerJobPath(orgSlug, job) : "";
  const hiredCount = job.applicationsByStage?.HIRED ?? 0;
  const hasOpeningsProgress =
    typeof job.openings === "number" &&
    job.openings > 0 &&
    Boolean(job.applicationsByStage);
  const activePipelineCount = job.applicationsByStage
    ? Math.max(
        0,
        (job.applicationsCount ?? 0) -
          (job.applicationsByStage.HIRED ?? 0) -
          (job.applicationsByStage.REJECTED ?? 0),
      )
    : undefined;

  const hasMetaRow = Boolean(
    job.department ||
    workplaceLabel ||
    job.location ||
    hasOpeningsProgress ||
    deadlineBadge,
  );

  const handleCopyPublicLink = async () => {
    if (!publicJobHref) return;
    const url =
      typeof window !== "undefined"
        ? `${window.location.origin}${publicJobHref}`
        : publicJobHref;
    const ok = await copy(url);
    if (ok) {
      toast.success(t("jobs.linkCopiedToast"));
    }
  };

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
            count: activePipelineCount,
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
      {/* 1. Job Workspace Header: Context + Quick Career Actions + Navigation Tabs */}
      <header className="shrink-0 border-b border-border bg-card text-card-foreground z-20 px-4 py-2 sm:px-6 flex flex-col 2xl:flex-row 2xl:items-center 2xl:justify-between gap-2">
        {/* Left: job title/status, public links & secondary operational context */}
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 min-w-0 flex-wrap sm:flex-nowrap">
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

              {publicJobHref && (
                <div className="flex items-center gap-1 shrink-0">
                  <AppButton
                    type="button"
                    variant="ghost"
                    size="icon-xs"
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
                    size="icon-xs"
                    icon={ExternalLink}
                    title={t("jobs.viewPublicPage")}
                    aria-label={`${t("jobs.viewPublicPage")}: ${job.title}`}
                    className="text-muted-foreground hover:text-foreground"
                  />
                </div>
              )}

              {canViewAuditLog && (
                <AppButton
                  href={`/settings/audit-log?targetId=${encodeURIComponent(job.id)}`}
                  variant="ghost"
                  size="icon-xs"
                  icon={History}
                  title={t("settings.auditLog.viewChangeHistory")}
                  aria-label={`${t("settings.auditLog.viewChangeHistory")}: ${job.title}`}
                  className="text-muted-foreground hover:text-foreground shrink-0"
                />
              )}
            </div>

            {hasMetaRow && (
              <div className="hidden sm:flex items-center flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground mt-0.5">
                {job.department && (
                  <span className="inline-flex items-center gap-1">
                    <Building2
                      className="h-3 w-3 shrink-0"
                      aria-hidden="true"
                    />
                    <span>{job.department}</span>
                  </span>
                )}
                {workplaceLabel && (
                  <span className="inline-flex items-center gap-1">
                    <Briefcase
                      className="h-3 w-3 shrink-0"
                      aria-hidden="true"
                    />
                    <span>{workplaceLabel}</span>
                  </span>
                )}
                {job.location && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>{job.location}</span>
                  </span>
                )}
                {hasOpeningsProgress && (
                  <span
                    className={cn(
                      "font-medium tabular-nums",
                      hiredCount >= (job.openings ?? 0)
                        ? "text-emerald-700 dark:text-emerald-400"
                        : "text-foreground",
                    )}
                  >
                    {t("dashboard.hiredTarget", {
                      hired: hiredCount,
                      openings: job.openings ?? 0,
                    })}
                  </span>
                )}
                {deadlineBadge && (
                  <StatusBadge className={cn("gap-1", deadlineBadge.className)}>
                    <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>{deadlineBadge.label}</span>
                  </StatusBadge>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right: Feature Navigation Tabs */}
        {subTabs.length > 0 && (
          <div className="relative flex items-center gap-1 min-w-0 max-w-full shrink-0 sm:block">
            {canScrollLeft && (
              <button
                type="button"
                data-scroll-cue="left"
                aria-label={t("common.scrollLeft")}
                onClick={() => scrollTabsBy(-160)}
                className="sm:hidden inline-flex w-6 h-7 shrink-0 items-center justify-center rounded-md border border-border/70 bg-card text-muted-foreground hover:text-foreground cursor-pointer transition-colors"
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
            <nav
              ref={tabsNavRef}
              aria-label={t("jobs.title")}
              onScroll={updateScrollState}
              className="flex flex-1 min-w-0 items-center gap-1 overflow-x-auto sm:flex-wrap sm:overflow-visible [scrollbar-width:none] [&::-webkit-scrollbar]:hidden text-xs font-medium text-muted-foreground"
            >
              {subTabs.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeNavTab === tab.id;
                return (
                  <Link
                    key={tab.id}
                    ref={isActive ? activeTabRef : undefined}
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
            {canScrollRight && (
              <button
                type="button"
                data-scroll-cue="right"
                aria-label={t("common.scrollRight")}
                onClick={() => scrollTabsBy(160)}
                className="sm:hidden inline-flex w-6 h-7 shrink-0 items-center justify-center rounded-md border border-border/70 bg-card text-muted-foreground hover:text-foreground cursor-pointer transition-colors"
              >
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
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
