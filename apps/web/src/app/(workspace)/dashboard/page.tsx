"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, RefreshCw } from "lucide-react";
import {
  DashboardFunnel,
  DashboardHeaderBar,
  DashboardMetrics,
  DashboardPipeline,
  DashboardRecentApplications,
  DashboardSourcingChannels,
  DashboardUpcomingInterviews,
  StartRecruiting,
  type DashboardInterviewItem,
} from "@/components/dashboard";
import { InterviewScorecardModal } from "@/components/interviews/interview-scorecard-modal";
import { AppButton } from "@/components/shared";
import { useAuth } from "@/context/auth-context";
import {
  useHasAnyPermission,
  useHasPermission,
} from "@/hooks/use-has-permission";
import {
  useApplications,
  useApplicationStats,
  useCandidates,
  useInterviews,
  useJobs,
  useOrgNavCounts,
  useSourcingStatsQuery,
} from "@/hooks/use-queries";
import { useI18n } from "@/i18n";
import type { ScheduledInterviewInfo } from "@/lib/interviews";
import type { Application, Interview, Job } from "@/types";
import { cn } from "cn";

const OPERATIONAL_GRID_COLS: Record<number, string> = {
  1: "grid-cols-1",
  2: "grid-cols-1 xl:grid-cols-2",
  3: "grid-cols-1 xl:grid-cols-2 min-[1680px]:grid-cols-3",
};

function mapInterviewsToDashboardItems(
  interviews: Interview[],
  jobsById: Map<string, Job>,
  sortOrder: "asc" | "desc",
): DashboardInterviewItem[] {
  const results: DashboardInterviewItem[] = interviews.map((intv) => {
    const app: Application = intv.application ?? {
      id: intv.applicationId,
      candidateId: "",
      jobId: intv.jobId || "",
      candidateName: intv.candidateName || "",
      candidateEmail: intv.candidateEmail || "",
      resumeUrl: "",
      resumeFileName: "",
      stage: "INTERVIEW",
      orderIndex: 0,
      createdAt: intv.createdAt,
      updatedAt: intv.updatedAt,
    };
    const resolvedJobId = app.jobId || intv.jobId || "";
    const job = resolvedJobId ? jobsById.get(resolvedJobId) : undefined;

    const scheduledInfo: ScheduledInterviewInfo = {
      id: intv.id,
      applicationId: intv.applicationId,
      scheduledAt: intv.scheduledAt,
      type: intv.type,
      format: intv.format,
      linkOrLocation: intv.linkOrLocation,
      locationMapUrl: intv.locationMapUrl ?? undefined,
      interviewer: intv.interviewer,
      interviewerId: intv.interviewerId ?? undefined,
      notes: intv.notes ?? undefined,
      round: intv.round,
      scorecard: intv.scorecard ?? undefined,
    };

    return {
      application: app,
      interview: scheduledInfo,
      job,
      jobTitle: intv.jobTitle,
    };
  });

  results.sort((a, b) => {
    const msA = a.interview.scheduledAt
      ? new Date(a.interview.scheduledAt).getTime()
      : 0;
    const msB = b.interview.scheduledAt
      ? new Date(b.interview.scheduledAt).getTime()
      : 0;
    return sortOrder === "asc" ? msA - msB : msB - msA;
  });

  return results;
}

function DashboardContent() {
  const router = useRouter();
  const { user } = useAuth();
  const { t } = useI18n();
  const orgId = user?.organizationId;

  const canViewJobs = useHasPermission("job:view");
  const canViewCandidates = useHasPermission("candidate:view");
  const canViewApplications = useHasAnyPermission([
    "application:view",
    "application:view_assigned",
  ]);
  const canViewInterviews = useHasAnyPermission([
    "interview:view",
    "interview:view_own",
  ]);
  const canViewSourcing = useHasPermission("sourcing:view");

  const canCreateJob = useHasPermission("job:create");
  const canCreateCandidate = useHasPermission("candidate:create");
  const canCreateInterview = useHasPermission("interview:create");
  // rbac-scope-allow: Show "My interviews only" toggle exclusively to users with full interview:view scope
  const canViewAllInterviews = useHasPermission("interview:view");
  const canSubmitScorecard = useHasPermission("interview:scorecard_submit");

  const [onlyMyInterviews, setOnlyMyInterviews] = useState(false);
  const [scorecardTarget, setScorecardTarget] = useState<{
    app: Application;
    interview: ScheduledInterviewInfo;
  } | null>(null);

  const publishedJobsQuery = useJobs(orgId, {
    status: "PUBLISHED",
    page: 1,
    limit: 25,
    sortBy: "createdAt",
    sortOrder: "desc",
    enabled: canViewJobs,
  });
  const draftJobsQuery = useJobs(orgId, {
    status: "DRAFT",
    page: 1,
    limit: 1,
    enabled: canViewJobs,
  });
  const navCountsQuery = useOrgNavCounts({ enabled: canViewJobs });

  const statsQuery = useApplicationStats(orgId, {
    enabled: canViewApplications,
  });
  const recentAppsQuery = useApplications({
    organizationId: orgId,
    page: 1,
    limit: 25,
    enabled: canViewApplications,
  });
  const candidatesQuery = useCandidates(orgId, {
    limit: 1,
    enabled: canViewCandidates,
  });
  const upcomingInterviewsQuery = useInterviews({
    organizationId: orgId,
    tab: "UPCOMING",
    limit: 25,
    mine: canViewAllInterviews && onlyMyInterviews ? true : undefined,
    enabled: canViewInterviews,
  });
  const awaitingInterviewsQuery = useInterviews({
    organizationId: orgId,
    tab: "AWAITING",
    limit: 25,
    mine: canViewAllInterviews && onlyMyInterviews ? true : undefined,
    enabled: canViewInterviews,
  });
  const sourcingStatsQuery = useSourcingStatsQuery(
    { timeRange: "30d" },
    { enabled: canViewSourcing },
  );

  const publishedJobs = useMemo(
    () => publishedJobsQuery.data?.data ?? [],
    [publishedJobsQuery.data?.data],
  );
  const jobsById = useMemo(() => {
    const map = new Map<string, Job>();
    for (const job of publishedJobs) {
      map.set(job.id, job);
    }
    return map;
  }, [publishedJobs]);

  const openJobsCount = publishedJobsQuery.data?.total ?? publishedJobs.length;
  const draftJobsCount = draftJobsQuery.data?.total ?? 0;
  const totalJobsInOrg =
    navCountsQuery.data?.jobs ?? openJobsCount + draftJobsCount;
  const closedJobsCount = Math.max(
    0,
    totalJobsInOrg - openJobsCount - draftJobsCount,
  );

  const totalCandidatesCount = candidatesQuery.data?.total ?? 0;
  const totalApplicationsCount = statsQuery.data?.totalApplications ?? 0;
  const toReviewCount = statsQuery.data?.byStage.APPLIED ?? 0;

  const recentApplications = useMemo(() => {
    return (recentAppsQuery.data?.data ?? []).filter((app) =>
      Boolean(app.jobId && String(app.jobId).trim() !== ""),
    );
  }, [recentAppsQuery.data?.data]);

  const upcomingInterviews = useMemo(
    () =>
      mapInterviewsToDashboardItems(
        upcomingInterviewsQuery.data?.data ?? [],
        jobsById,
        "asc",
      ),
    [upcomingInterviewsQuery.data?.data, jobsById],
  );

  const awaitingInterviews = useMemo(
    () =>
      mapInterviewsToDashboardItems(
        awaitingInterviewsQuery.data?.data ?? [],
        jobsById,
        "desc",
      ),
    [awaitingInterviewsQuery.data?.data, jobsById],
  );

  const enabledQueries = [
    ...(canViewJobs
      ? [publishedJobsQuery, draftJobsQuery, navCountsQuery]
      : []),
    ...(canViewApplications ? [statsQuery, recentAppsQuery] : []),
    ...(canViewCandidates ? [candidatesQuery] : []),
    ...(canViewInterviews
      ? [upcomingInterviewsQuery, awaitingInterviewsQuery]
      : []),
    ...(canViewSourcing ? [sourcingStatsQuery] : []),
  ];

  const hasAnyError = enabledQueries.some((q) => Boolean(q?.isError));
  const handleRetry = () => {
    for (const query of enabledQueries) {
      if (query?.isError && typeof query.refetch === "function") {
        void query.refetch();
      }
    }
  };

  const showStartRecruiting =
    canViewJobs &&
    canCreateJob &&
    !publishedJobsQuery.isLoading &&
    !draftJobsQuery.isLoading &&
    !navCountsQuery.isLoading &&
    !publishedJobsQuery.isError &&
    !draftJobsQuery.isError &&
    totalJobsInOrg === 0 &&
    (!canViewCandidates ||
      (!candidatesQuery.isLoading && totalCandidatesCount === 0)) &&
    (!canViewApplications ||
      (!statsQuery.isLoading && totalApplicationsCount === 0)) &&
    (!canViewInterviews ||
      (!upcomingInterviewsQuery.isLoading &&
        !awaitingInterviewsQuery.isLoading &&
        upcomingInterviews.length === 0 &&
        awaitingInterviews.length === 0));

  if (showStartRecruiting) {
    return (
      <div className="flex flex-1 flex-col">
        <StartRecruiting onOpenCreateJob={() => router.push("/jobs/new")} />
      </div>
    );
  }

  const hasAnyVisibleSection =
    canViewJobs ||
    canViewCandidates ||
    canViewApplications ||
    canViewInterviews ||
    canViewSourcing;

  const operationalColumnsCount = [
    canViewJobs,
    canViewApplications,
    canViewInterviews,
  ].filter(Boolean).length;

  const analyticsColumnsCount = [canViewApplications, canViewSourcing].filter(
    Boolean,
  ).length;

  return (
    <div className="flex flex-1 flex-col w-full max-w-[1440px] mx-auto gap-6 p-4 sm:p-6">
      <DashboardHeaderBar
        canCreateJob={canCreateJob}
        canCreateCandidate={canCreateCandidate}
        canCreateInterview={canCreateInterview}
      />

      {hasAnyError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="font-medium">{t("dashboard.loadErrorTitle")}</span>
          </div>
          <AppButton variant="outline" icon={RefreshCw} onClick={handleRetry}>
            {t("dashboard.reloadData")}
          </AppButton>
        </div>
      )}

      {!hasAnyVisibleSection ? (
        <div className="rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground">
          {t("dashboard.noPermittedWidgets")}
        </div>
      ) : (
        <>
          <DashboardMetrics
            openJobsCount={openJobsCount}
            draftJobsCount={draftJobsCount}
            closedJobsCount={closedJobsCount}
            totalCandidatesCount={totalCandidatesCount}
            totalApplicationsCount={totalApplicationsCount}
            toReviewCount={toReviewCount}
            canViewJobs={canViewJobs}
            canViewCandidates={canViewCandidates}
            canViewApplications={canViewApplications}
            jobsLoading={
              publishedJobsQuery.isLoading || draftJobsQuery.isLoading
            }
            candidatesLoading={candidatesQuery.isLoading}
            statsLoading={statsQuery.isLoading}
          />

          {operationalColumnsCount > 0 && (
            <div
              className={cn(
                "grid gap-6 items-stretch",
                OPERATIONAL_GRID_COLS[operationalColumnsCount] ??
                  "grid-cols-1 xl:grid-cols-2 min-[1680px]:grid-cols-3",
              )}
            >
              {canViewJobs && (
                <DashboardPipeline
                  pipelineJobs={publishedJobs}
                  totalActiveJobs={openJobsCount}
                  statsByJob={statsQuery.data?.byJob}
                  canCreateJob={canCreateJob}
                  isLoading={publishedJobsQuery.isLoading}
                />
              )}
              {canViewApplications && (
                <DashboardRecentApplications
                  applications={recentApplications}
                  jobs={publishedJobs}
                  totalCount={
                    recentAppsQuery.data?.total ?? recentApplications.length
                  }
                  isLoading={recentAppsQuery.isLoading}
                />
              )}
              {canViewInterviews && (
                <div
                  className={
                    operationalColumnsCount === 3
                      ? "xl:col-span-2 min-[1680px]:col-span-1 min-w-0"
                      : "min-w-0"
                  }
                >
                  <DashboardUpcomingInterviews
                    upcomingInterviews={upcomingInterviews}
                    totalCount={
                      upcomingInterviewsQuery.data?.total ??
                      upcomingInterviews.length
                    }
                    upcomingLoading={upcomingInterviewsQuery.isLoading}
                    awaitingInterviews={awaitingInterviews}
                    awaitingTotalCount={
                      awaitingInterviewsQuery.data?.total ??
                      awaitingInterviews.length
                    }
                    awaitingLoading={awaitingInterviewsQuery.isLoading}
                    currentUserId={user?.id}
                    canCreateInterview={canCreateInterview}
                    canViewApplications={canViewApplications}
                    canSubmitScorecard={canSubmitScorecard}
                    onOpenScorecard={(app, interview) =>
                      setScorecardTarget({ app, interview })
                    }
                    showMineToggle={canViewAllInterviews}
                    onlyMine={onlyMyInterviews}
                    onToggleOnlyMine={setOnlyMyInterviews}
                  />
                </div>
              )}
            </div>
          )}

          {analyticsColumnsCount > 0 && (
            <div
              className={cn(
                "grid gap-6",
                analyticsColumnsCount === 2
                  ? "grid-cols-1 lg:grid-cols-2"
                  : "grid-cols-1",
              )}
            >
              {canViewApplications && (
                <DashboardFunnel
                  stats={statsQuery.data}
                  isLoading={statsQuery.isLoading}
                />
              )}
              {canViewSourcing && (
                <DashboardSourcingChannels
                  stats={sourcingStatsQuery.data}
                  isLoading={sourcingStatsQuery.isLoading}
                />
              )}
            </div>
          )}
          {scorecardTarget && (
            <InterviewScorecardModal
              isOpen
              onClose={() => setScorecardTarget(null)}
              application={scorecardTarget.app}
              interview={scorecardTarget.interview}
              job={jobsById.get(scorecardTarget.app.jobId)}
            />
          )}
        </>
      )}
    </div>
  );
}

export default function DashboardPage() {
  return <DashboardContent />;
}
