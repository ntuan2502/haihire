"use client";

import { Suspense, useMemo, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/context/auth-context";
import { useI18n } from "@/i18n";
import {
  useMyOrg,
  useAllJobs,
  useTrackingLinkDetailQuery,
} from "@/hooks/use-queries";
import {
  LinkHeader,
  LinkUrlBanner,
  LinkStatsCards,
  LinkPipelineCard,
  LinkTrendCard,
  LinkAttributedTable,
  LinkConfigCard,
  LinkReferrersCard,
  EditLinkModal,
  buildTrackingLinkUrl,
} from "@/components/sourcing";
import { LoadingSpinner, StatusState } from "@/components/shared";
import { ArrowLeft } from "lucide-react";
import { useCopyToClipboard } from "@/hooks/use-copy-to-clipboard";
import { toast } from "@/lib/toast";
import type { TimeRangeFilter } from "@haihire/shared";
import {
  useHasPermission,
  usePermissionState,
} from "@/hooks/use-has-permission";

function TrackingLinkDetailContent() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const { t } = useI18n();

  const { allowed: canViewSourcing, isLoading: permLoading } =
    usePermissionState("sourcing:view");
  const canViewJobs = useHasPermission("job:view");
  const canUpdateLink = useHasPermission("sourcing:update");

  const rawId = params?.id;
  const linkId = Array.isArray(rawId) ? rawId[0] : (rawId as string);

  const rawTime = searchParams.get("timeRange") || "30d";
  const timeRange: TimeRangeFilter =
    rawTime === "7d" || rawTime === "90d" || rawTime === "all"
      ? (rawTime as TimeRangeFilter)
      : "30d";

  const setTimeRange = (range: TimeRangeFilter) => {
    const sp = new URLSearchParams(searchParams.toString());
    if (range === "30d") {
      sp.delete("timeRange");
    } else {
      sp.set("timeRange", range);
    }
    const qs = sp.toString();
    router.replace(qs ? `?${qs}` : `/source-tracking/${linkId}`);
  };

  const { copied: isCopied, copy } = useCopyToClipboard({
    errorMessage: t("sourcing.links.copyError"),
  });
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);

  const { data: myOrg } = useMyOrg();
  const orgSlug =
    myOrg?.slug || user?.organization?.slug || user?.organizationId || "demo";

  const { data: rawJobs = [] } = useAllJobs(user?.organizationId, {
    enabled: canViewSourcing && canViewJobs,
  });
  const jobsList = useMemo(
    () => rawJobs.map((j) => ({ id: j.id, title: j.title })),
    [rawJobs],
  );

  const {
    data: detail,
    isLoading,
    isError,
  } = useTrackingLinkDetailQuery(
    linkId,
    { timeRange },
    { enabled: canViewSourcing },
  );

  const trackingUrl = useMemo(() => {
    if (!detail?.link?.token) return "";
    const origin =
      typeof window !== "undefined"
        ? window.location.origin
        : "http://localhost:3000";

    return buildTrackingLinkUrl(origin, orgSlug, detail.link);
  }, [detail?.link, orgSlug]);

  const handleCopy = async () => {
    if (!trackingUrl) return;
    const copied = await copy(trackingUrl);
    if (copied) {
      toast.success(t("sourcing.links.linkCopied"));
    }
  };

  if (permLoading) {
    return <LoadingSpinner />;
  }

  if (!canViewSourcing) {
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

  if (isLoading) {
    return <LoadingSpinner />;
  }

  return (
    <div className="flex-1 w-full p-4 sm:p-6 space-y-4">
      {isError || !detail ? (
        <StatusState
          status="404"
          variant="card"
          title={t("sourcing.details.notFoundTitle")}
          description={t("sourcing.details.notFoundDesc")}
          actionLabel={t("sourcing.details.backToTracking")}
          onAction={() => router.push("/source-tracking")}
          actionVariant="outline"
          actionIcon={ArrowLeft}
          className="max-w-md mx-auto my-12"
        />
      ) : (
        <>
          <LinkHeader
            link={detail.link}
            timeRange={timeRange}
            onTimeRangeChange={setTimeRange}
            onOpenEdit={
              canUpdateLink ? () => setIsEditModalOpen(true) : undefined
            }
          />

          <LinkUrlBanner
            url={trackingUrl}
            onCopy={handleCopy}
            isCopied={isCopied}
          />

          <LinkStatsCards stats={detail.stats} />

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 lg:gap-6 items-start">
            <div className="lg:col-span-2 min-w-0 space-y-4">
              <LinkPipelineCard
                breakdown={detail.pipeline.stages}
                totalApplications={detail.pipeline.total}
              />

              <LinkTrendCard data={detail.applicationsOverTime} />

              <LinkAttributedTable items={detail.attributedApplications} />
            </div>

            <div className="min-w-0 space-y-4">
              <LinkConfigCard link={detail.link} />

              <LinkReferrersCard referrers={detail.referrerDomains} />
            </div>
          </div>

          <EditLinkModal
            isOpen={isEditModalOpen}
            onClose={() => setIsEditModalOpen(false)}
            link={detail.link}
            jobs={jobsList}
          />
        </>
      )}
    </div>
  );
}

export default function SourceTrackingDetailPage() {
  return (
    <Suspense fallback={<LoadingSpinner />}>
      <TrackingLinkDetailContent />
    </Suspense>
  );
}
