"use client";

import { Suspense, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { BarChart2, Check, Copy, Sparkles } from "lucide-react";
import { MAX_BATCH_AI_SCORE_LIMIT } from "@haihire/shared";
import { useAuth } from "@/context/auth-context";
import { useCopyToClipboard } from "@/hooks/use-copy-to-clipboard";
import {
  useAnyPermissionState,
  useHasPermission,
} from "@/hooks/use-has-permission";
import { useI18n } from "@/i18n";
import {
  useAiStatusQuery,
  useApplicationStats,
  useApplications,
  useBatchAiScoreMutation,
  useJob,
} from "@/hooks/use-queries";
import { getApiErrorMessage } from "@/lib/api-error";
import { buildCareerJobPath } from "@/lib/jobs";
import { toast } from "@/lib/toast";
import {
  AppButton,
  ConfirmDestructiveModal,
  LoadingSpinner,
  StatusState,
} from "@/components/shared";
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
  const { copied, copy } = useCopyToClipboard({ resetDelayMs: 1800 });
  const { allowed: canViewApplications, isLoading: permLoading } =
    useAnyPermissionState(["application:view", "application:view_assigned"]);
  const canUpdateApplication = useHasPermission("application:update");
  const canViewSourcing = useHasPermission("sourcing:view");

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
  const { data: aiStatus } = useAiStatusQuery({ enabled: canViewApplications });
  const batchAiMutation = useBatchAiScoreMutation();
  const [isBatchConfirmOpen, setIsBatchConfirmOpen] = useState(false);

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

  const visibleApps = applicationsData?.data || [];
  const unscoredOrFailedCount = visibleApps.filter(
    (app) =>
      app.aiScoreStatus === "FAILED" ||
      (app.aiScoreStatus !== "PENDING" &&
        app.aiScoreStatus !== "PROCESSING" &&
        app.aiScoreStatus !== "COMPLETED" &&
        (app.matchScore === null || app.matchScore === undefined)),
  ).length;
  const batchEligibleCount = Math.min(
    MAX_BATCH_AI_SCORE_LIMIT,
    unscoredOrFailedCount,
  );
  const isAiScoringEnabled = Boolean(
    aiStatus?.features?.APPLICATION_SCORING?.enabled ?? aiStatus?.enabled,
  );

  const orgSlug = job.organization?.slug || user?.organization?.slug || "";
  const publicJobHref = orgSlug ? buildCareerJobPath(orgSlug, job) : "/careers";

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

  const handleBatchAiScore = async () => {
    try {
      const res = await batchAiMutation.mutateAsync({
        jobId: job.id,
        limit: MAX_BATCH_AI_SCORE_LIMIT,
      });
      toast.success(
        t("applications.aiEvaluation.batchSuccess", { count: res.enqueued }),
      );
      setIsBatchConfirmOpen(false);
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, t, "errors.GENERIC_ERROR"));
    }
  };

  return (
    <div
      data-layout="full-width"
      className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 w-full space-y-4"
    >
      <ApplicationsDataTable
        applications={visibleApps}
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
        extraActions={
          canUpdateApplication &&
          isAiScoringEnabled &&
          batchEligibleCount > 0 ? (
            <AppButton
              type="button"
              variant="outline"
              responsiveIconOnly
              icon={Sparkles}
              pending={batchAiMutation.isPending}
              onClick={() => setIsBatchConfirmOpen(true)}
              className="shrink-0"
            >
              {t("applications.aiEvaluation.batchButton", {
                count: batchEligibleCount,
              })}
            </AppButton>
          ) : undefined
        }
        emptyStateAction={
          <div className="flex flex-wrap items-center justify-center gap-2">
            <AppButton
              type="button"
              icon={copied ? Check : Copy}
              onClick={() => {
                void handleCopyPublicLink();
              }}
            >
              {copied ? t("common.copied") : t("jobs.copyPublicLink")}
            </AppButton>
            {canViewSourcing && (
              <AppButton
                href={`/jobs/${jobId}/source-tracking`}
                variant="outline"
                icon={BarChart2}
              >
                {t("jobs.tabs.sourceTracking")}
              </AppButton>
            )}
          </div>
        }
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

      <ConfirmDestructiveModal
        isOpen={isBatchConfirmOpen}
        onClose={() => setIsBatchConfirmOpen(false)}
        onConfirm={handleBatchAiScore}
        title={t("applications.aiEvaluation.batchConfirmTitle")}
        description={t("applications.aiEvaluation.batchConfirmDesc", {
          count: batchEligibleCount,
        })}
        confirmButtonLabel={t("applications.aiEvaluation.batchConfirmAction", {
          count: batchEligibleCount,
        })}
        cancelButtonLabel={t("common.cancel")}
        isLoading={batchAiMutation.isPending}
        variant="warning"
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
