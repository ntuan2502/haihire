"use client";

import { useI18n } from "@/i18n";
import { JobDetailsShell } from "@/components/careers/job-details-shell";
import { JobDetailsHero } from "@/components/careers/job-details-hero";
import { JobStatusNoticeCard } from "@/components/careers/job-status-notice-card";
import type { Job, Organization } from "@/types";

export interface JobClosedProps {
  job: Job;
  org?: Organization | null;
  orgSlug: string;
}

export function JobClosed({ job, org, orgSlug }: JobClosedProps) {
  const { t } = useI18n();
  const orgName = org?.name || orgSlug;

  return (
    <JobDetailsShell
      orgName={orgName}
      orgSlug={orgSlug}
      orgLogoUrl={org?.logoUrl}
      backHref={`/careers/${orgSlug}`}
      backLabel={t("careers.allJobsAt", { org: orgName })}
    >
      <JobDetailsHero
        job={job}
        orgName={orgName}
        orgLogoUrl={org?.logoUrl}
        statusBadge={{
          label: t("careers.jobClosed.title"),
          tone: "amber",
        }}
      />

      <JobStatusNoticeCard
        variant="closed"
        testId="job-closed-notice"
        title={t("careers.jobClosed.title")}
        description={t("careers.jobClosed.description")}
        primaryAction={{
          label: t("careers.jobClosed.viewOtherJobs"),
          href: `/careers/${orgSlug}`,
        }}
      />
    </JobDetailsShell>
  );
}
