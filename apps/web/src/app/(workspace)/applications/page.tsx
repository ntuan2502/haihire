"use client";

import { Suspense, useMemo } from "react";
import { useAuth } from "@/context/auth-context";
import {
  useAllJobs,
  useApplications,
  useApplicationStats,
} from "@/hooks/use-queries";
import { ApplicationsDataTable } from "@/components/applications/applications-data-table";
import {
  buildStageCounts,
  useApplicationsUrlParams,
} from "@/components/applications/applications-data-table/hooks/use-applications-url-params";
import {
  useAnyPermissionState,
  useHasPermission,
} from "@/hooks/use-has-permission";
import { LoadingSpinner, PageHeader, StatusState } from "@/components/shared";
import { useI18n } from "@/i18n";

function ApplicationsPageContent() {
  const { user } = useAuth();
  const { t } = useI18n();
  const urlState = useApplicationsUrlParams();
  const { allowed: canViewApplications, isLoading: permLoading } =
    useAnyPermissionState(["application:view", "application:view_assigned"]);
  const canViewJobs = useHasPermission("job:view");

  const { data: jobs = [], isLoading: jobsLoading } = useAllJobs(
    user?.organizationId,
    { enabled: canViewApplications && canViewJobs },
  );

  const { data: applicationsData, isLoading: appsLoading } = useApplications({
    organizationId: user?.organizationId,
    ...urlState.queryParams,
    jobId: urlState.jobId || undefined,
    enabled: canViewApplications,
  });

  const { data: appStats } = useApplicationStats(user?.organizationId, {
    enabled: canViewApplications,
  });

  const stageCounts = useMemo(
    () =>
      buildStageCounts(
        appStats
          ? {
              total: appStats.totalApplications ?? 0,
              byStage: appStats.byStage,
            }
          : null,
      ),
    [appStats],
  );

  if (permLoading) {
    return <LoadingSpinner />;
  }

  if (!canViewApplications) {
    return (
      <div className="flex-1 flex flex-col">
        <StatusState
          status="403"
          variant="page"
          actionLabel={t("common.dashboard")}
          actionHref="/dashboard"
        />
      </div>
    );
  }

  if ((jobsLoading || appsLoading) && !applicationsData) {
    return <LoadingSpinner />;
  }

  return (
    <div className="flex-1 w-full max-w-[1440px] mx-auto p-4 sm:p-6 space-y-4">
      {/* Clean, Non-redundant Header Row */}
      <PageHeader
        title={t("applications.title")}
        badge={applicationsData ? applicationsData.total : undefined}
      />

      <ApplicationsDataTable
        applications={applicationsData?.data || []}
        jobs={jobs}
        loading={jobsLoading || appsLoading}
        totalCount={applicationsData?.total ?? 0}
        totalPages={applicationsData?.totalPages ?? 1}
        currentPage={urlState.currentPage}
        rowsPerPage={urlState.rowsPerPage}
        search={urlState.search}
        stageFilter={urlState.stage}
        jobFilter={urlState.jobId}
        scoreFilter={urlState.score}
        sortField={urlState.sortField}
        sortDirection={urlState.sortDirection}
        selectedAppId={urlState.selectedAppId}
        drawerTab={urlState.drawerTab}
        stageCounts={stageCounts}
        onPageChange={urlState.onPageChange}
        onLimitChange={urlState.onLimitChange}
        onSearchChange={urlState.onSearchChange}
        onStageFilterChange={urlState.onStageFilterChange}
        onJobFilterChange={urlState.onJobFilterChange}
        onScoreFilterChange={urlState.onScoreFilterChange}
        onSortChange={urlState.onSortChange}
        onSelectedAppIdChange={urlState.onSelectedAppIdChange}
        onDrawerTabChange={urlState.onDrawerTabChange}
      />
    </div>
  );
}

export default function ApplicationsPage() {
  return (
    <Suspense fallback={<LoadingSpinner />}>
      <ApplicationsPageContent />
    </Suspense>
  );
}
