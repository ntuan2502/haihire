"use client";

import { useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { isJobApplicationDeadlinePassed } from "@haihire/shared";
import { useCopyToClipboard } from "@/hooks/use-copy-to-clipboard";
import { sourcingApi } from "@/lib/api";
import { JobDetailsShell } from "@/components/careers/job-details-shell";
import { type JobDetailsHeroStatusBadge } from "@/components/careers/job-details-hero";
import { JobPublicDetailLayout } from "@/components/careers/job-public-detail-layout";
import { JobPublicApplyForm } from "@/components/careers/job-public-apply-form";
import { JobStatusNoticeCard } from "@/components/careers/job-status-notice-card";
import { useI18n } from "@/i18n";
import type { Job, Organization } from "@/types";

export interface JobDetailsClientProps {
  initialJob: Job;
  initialOrg?: Organization | null;
  orgSlug: string;
  jobSlug: string;
}

export function JobDetailsClient({
  initialJob: job,
  initialOrg: org,
  orgSlug,
  jobSlug: _jobSlug,
}: JobDetailsClientProps) {
  const { t } = useI18n();
  const nameDisplayOrder =
    org?.nameDisplayOrder === "LAST_FIRST" ? "LAST_FIRST" : "FIRST_LAST";
  const searchParams = useSearchParams();
  const refParam = searchParams.get("ref");
  const { copied: copiedLink, copy: copyUrl } = useCopyToClipboard({
    resetDelayMs: 2500,
  });

  // Record click on public tracking link (with session deduplication)
  useEffect(() => {
    if (refParam) {
      try {
        sessionStorage.setItem("haihire_sourcing_ref", refParam);
        const clickRecordedKey = `haihire_click_recorded_${refParam}`;
        if (!sessionStorage.getItem(clickRecordedKey)) {
          sessionStorage.setItem(clickRecordedKey, "true");
          sourcingApi
            .recordPublicClick({
              token: refParam,
              referrer:
                typeof document !== "undefined" ? document.referrer : undefined,
            })
            .catch(() => {});
        }
      } catch {
        // Ignore storage errors in private browsing
      }
    }
  }, [refParam]);

  const handleCopyLink = () => {
    if (typeof window !== "undefined") {
      void copyUrl(window.location.href);
    }
  };

  const orgName = org?.name || orgSlug;
  const isClosed = job.status !== "PUBLISHED";
  const isExpired =
    job.status === "PUBLISHED" &&
    isJobApplicationDeadlinePassed(job.applicationDeadline);
  const statusVariant = isExpired ? "expired" : isClosed ? "closed" : null;

  const statusBadge: JobDetailsHeroStatusBadge | undefined = isExpired
    ? { label: t("careers.jobExpired.title"), tone: "rose" }
    : isClosed
      ? { label: t("careers.jobClosed.title"), tone: "amber" }
      : undefined;

  return (
    <JobDetailsShell
      orgName={orgName}
      orgSlug={orgSlug}
      orgLogoUrl={org?.logoUrl}
      showShareButton={!statusVariant}
      onShare={handleCopyLink}
      copiedLink={copiedLink}
      shareLabel={t("careers.share")}
      backHref={`/careers/${orgSlug}`}
      backLabel={t("careers.allJobsAt", { org: orgName })}
    >
      <JobPublicDetailLayout
        job={job}
        orgName={orgName}
        orgLogoUrl={org?.logoUrl}
        statusBadge={statusBadge}
        statusNotice={
          statusVariant ? (
            <JobStatusNoticeCard
              variant={statusVariant}
              testId={`job-${statusVariant}-notice`}
              title={t(
                statusVariant === "expired"
                  ? "careers.jobExpired.title"
                  : "careers.jobClosed.title",
              )}
              description={t(
                statusVariant === "expired"
                  ? "careers.jobExpired.description"
                  : "careers.jobClosed.description",
              )}
              primaryAction={{
                label: t("careers.jobClosed.viewOtherJobs"),
                href: `/careers/${orgSlug}`,
              }}
            />
          ) : undefined
        }
        applyForm={
          !statusVariant ? (
            <JobPublicApplyForm
              job={job}
              orgName={orgName}
              orgSlug={orgSlug}
              nameDisplayOrder={nameDisplayOrder}
              refParam={refParam}
            />
          ) : undefined
        }
      />
    </JobDetailsShell>
  );
}
