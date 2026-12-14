"use client";

import { Suspense, useMemo } from "react";
import { useParams, useRouter } from "next/navigation";
import { useAuth } from "@/context/auth-context";
import { useAnyPermissionState } from "@/hooks/use-has-permission";
import { useI18n } from "@/i18n";
import {
  useJob,
  useApplications,
  useApplicationStats,
} from "@/hooks/use-queries";
import { LoadingSpinner, StatusState } from "@/components/shared";
import { ApplicationsDataTable } from "@/components/applications/applications-data-table";
import {
  buildStageCounts,
  useApplicationsUrlParams,
} from "@/components/applications/applications-data-table/hooks/use-applications-url-params";

function JobApplicationsPageContent() {
  const params = useParams();
  const router = useRouter();
  const { t } = useI18n();
  const rawJobId = params?.id;
  const jobId = Array.isArray(rawJobId) ? rawJobId[0] : (rawJobId as string);
  const urlState = useApplicationsUrlParams({ defaultLimit: 20 });

  const { user } = useAuth();
  const { allowed: canViewApplications, isLoading: permLoading } =
    useAnyPermissionState(["application:view", "application:view_assigned"]);
  const { data: job, isLoading: jobLoading } = useJob(jobId);
  const jobs = useMemo(() => (job ? [job] : []), [job]);
  const { data: applicationsData, isLoading: appsLoading } = useApplications({
    organizationId: user?.organizationId,
    jobId,
    enabled: canViewApplications,
    ...urlState.queryParams,
  });
  const { data: appStats } = useApplicationStats(user?.organizationId, {
    enabled: canViewApplications,
  });

  const jobStageCounts = useMemo(
    () => buildStageCounts(appStats?.byJob?.[jobId] ?? null),
    [appStats, jobId],
  );

  if (permLoading) {
    return <LoadingSpinner />;
  }

  if (!canViewApplications) {
    return (
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10">
        <StatusState
          status="403"
          variant="card"
          actionLabel={t("common.dashboard")}
          actionHref="/dashboard"
          className="w-full max-w-lg"
        />
      </div>
    );
  }

  if (jobLoading || (appsLoading && !applicationsData)) {
    return <LoadingSpinner />;
  }

  if (!job) return null;

  return (
    <div
      data-layout="full-width"
      className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 w-full space-y-4"
    >
      <ApplicationsDataTable
        applications={applicationsData?.data || []}
        jobs={jobs}
        loading={jobLoading || appsLoading}
        fixedJobId={job.id}
        totalCount={applicationsData?.total ?? 0}
        totalPages={applicationsData?.totalPages ?? 1}
        currentPage={urlState.currentPage}
        rowsPerPage={urlState.rowsPerPage}
        search={urlState.search}
        stageFilter={urlState.stage}
        scoreFilter={urlState.score}
        sortField={urlState.sortField}
        sortDirection={urlState.sortDirection}
        selectedAppId={urlState.selectedAppId}
        drawerTab={urlState.drawerTab}
        stageCounts={jobStageCounts}
        onPageChange={urlState.onPageChange}
        onLimitChange={urlState.onLimitChange}
        onSearchChange={urlState.onSearchChange}
        onStageFilterChange={urlState.onStageFilterChange}
        onScoreFilterChange={urlState.onScoreFilterChange}
        onSortChange={urlState.onSortChange}
        onSelectedAppIdChange={urlState.onSelectedAppIdChange}
        onDrawerTabChange={urlState.onDrawerTabChange}
        onViewInPipeline={(appId, appStage) => {
          const query = new URLSearchParams({
            stage: appStage,
            applicationId: appId,
          });
          if (urlState.drawerTab && urlState.drawerTab !== "overview") {
            query.set("tab", urlState.drawerTab);
          }
          router.push(`/jobs/${jobId}/pipeline?${query.toString()}`);
        }}
      />
    </div>
  );
}

export default function JobApplicationsPage() {
  return (
    <Suspense fallback={<LoadingSpinner />}>
      <JobApplicationsPageContent />
    </Suspense>
  );
}
