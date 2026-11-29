"use client";

import { useEffect, useState } from "react";
import { useParams, usePathname } from "next/navigation";
import { organizationsApi } from "@/lib/api";
import { useI18n } from "@/i18n";
import { JobDetailsShell } from "@/components/careers/job-details-shell";
import { JobStatusNoticeCard } from "@/components/careers/job-status-notice-card";
import type { Organization } from "@/types";

export default function CareerJobNotFound() {
  const { t } = useI18n();
  const params = useParams<{ orgSlug?: string }>();
  const pathname = usePathname();
  const [org, setOrg] = useState<Organization | null>(null);

  const pathMatch = pathname?.match(/^\/careers\/([^/]+)/);
  const orgSlug = (() => {
    if (params?.orgSlug) return params.orgSlug;
    if (!pathMatch?.[1]) return undefined;
    try {
      return decodeURIComponent(pathMatch[1]);
    } catch {
      return pathMatch[1];
    }
  })();

  useEffect(() => {
    if (!orgSlug) return;
    let active = true;
    organizationsApi
      .getPublicOrg(orgSlug)
      .then((res) => {
        if (active) setOrg(res);
      })
      .catch(() => {
        if (active) setOrg(null);
      });
    return () => {
      active = false;
    };
  }, [orgSlug]);

  return (
    <JobDetailsShell
      orgName={org?.name}
      orgSlug={org?.slug}
      orgLogoUrl={org?.logoUrl}
      backHref={org ? `/careers/${org.slug}` : undefined}
      backLabel={org ? t("careers.allJobsAt", { org: org.name }) : undefined}
    >
      <JobStatusNoticeCard
        variant="not_found"
        headingLevel="h1"
        codeLabel="404"
        testId="career-job-not-found"
        title={t("careers.jobNotFound")}
        description={t("careers.jobNotFoundDesc")}
        primaryAction={
          org
            ? {
                label: t("careers.jobClosed.viewOtherJobs"),
                href: `/careers/${org.slug}`,
              }
            : {
                label: t("careers.allCompanies"),
                href: "/careers",
              }
        }
        secondaryAction={
          org
            ? {
                label: t("careers.allCompanies"),
                href: "/careers",
              }
            : undefined
        }
      />
    </JobDetailsShell>
  );
}
