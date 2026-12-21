"use client";

import type { ReactNode } from "react";
import { cn } from "cn";
import {
  JobDetailsHero,
  type JobDetailsHeroJob,
  type JobDetailsHeroStatusBadge,
} from "./job-details-hero";
import { JobDetailsContent } from "./job-details-content";

export interface JobPublicDetailLayoutProps {
  job: JobDetailsHeroJob & { description?: string | null };
  orgName: string;
  orgLogoUrl?: string | null;
  statusBadge?: JobDetailsHeroStatusBadge;
  statusNotice?: ReactNode;
  descriptionEmptyFallback?: string;
  applyForm?: ReactNode;
  className?: string;
}

export function JobPublicDetailLayout({
  job,
  orgName,
  orgLogoUrl,
  statusBadge,
  statusNotice,
  descriptionEmptyFallback,
  applyForm,
  className,
}: JobPublicDetailLayoutProps) {
  return (
    <div
      className={cn("@container w-full max-w-4xl mx-auto space-y-6", className)}
    >
      <JobDetailsHero
        job={job}
        orgName={orgName}
        orgLogoUrl={orgLogoUrl}
        statusBadge={statusBadge}
        applyHref={
          applyForm && !statusNotice && !statusBadge ? "#apply-form" : undefined
        }
      />

      {statusNotice ? (
        statusNotice
      ) : (
        <div className="space-y-6">
          <JobDetailsContent
            job={job}
            emptyFallback={descriptionEmptyFallback}
          />
          {applyForm && (
            <div id="apply-form" className="scroll-mt-20">
              {applyForm}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
