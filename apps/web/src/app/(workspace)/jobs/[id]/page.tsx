"use client";

import { Suspense, useEffect } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { LoadingSpinner, StatusState } from "@/components/shared";
import { useAuth } from "@/context/auth-context";
import {
  useAnyPermissionState,
  usePermissionState,
} from "@/hooks/use-has-permission";
import { useI18n } from "@/i18n";

function JobDetailRedirectContent() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { loading: authLoading } = useAuth();
  const { t } = useI18n();

  const rawJobId = params?.id;
  const jobId = Array.isArray(rawJobId) ? rawJobId[0] : (rawJobId as string);

  const { allowed: canViewApplications, isLoading: appsPermLoading } =
    useAnyPermissionState(["application:view", "application:view_assigned"]);
  const { allowed: canViewSourcing, isLoading: sourcingPermLoading } =
    usePermissionState("sourcing:view");
  const { allowed: canUpdateJob, isLoading: updatePermLoading } =
    usePermissionState("job:update");

  const isLoading =
    authLoading || appsPermLoading || sourcingPermLoading || updatePermLoading;

  const targetSegment = canViewApplications
    ? "pipeline"
    : canViewSourcing
      ? "source-tracking"
      : canUpdateJob
        ? "settings"
        : null;

  useEffect(() => {
    if (isLoading || !jobId || !targetSegment) {
      return;
    }
    const query = searchParams.toString();
    router.replace(
      `/jobs/${encodeURIComponent(jobId)}/${targetSegment}${query ? `?${query}` : ""}`,
    );
  }, [isLoading, jobId, targetSegment, searchParams, router]);

  if (isLoading || targetSegment) {
    return <LoadingSpinner />;
  }

  return (
    <div className="flex-1 flex flex-col">
      <StatusState
        status="403"
        variant="page"
        actionLabel={t("jobs.allJobs")}
        actionHref="/jobs"
      />
    </div>
  );
}

export default function JobDetailPage() {
  return (
    <Suspense fallback={<LoadingSpinner />}>
      <JobDetailRedirectContent />
    </Suspense>
  );
}
