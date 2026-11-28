"use client";

import {
  Briefcase,
  Calendar,
  Clock,
  DollarSign,
  Globe2,
  MapPin,
  Users,
} from "lucide-react";
import { formatSalaryRangeDisplay } from "@haihire/shared";
import { OrganizationLogo } from "@/components/shared/organization-logo";
import { useLocalization } from "@/components/providers/localization-provider";
import { useI18n } from "@/i18n";
import {
  formatDateOnlyDisplay,
  getExperienceLevelLabel,
  getJobTypeLabel,
  getWorkplaceLabel,
} from "@/lib/jobs";
import type { Job } from "@/types";

interface JobDetailsHeroProps {
  job: Job;
  orgName: string;
  orgLogoUrl?: string | null;
}

export function JobDetailsHero({
  job,
  orgName,
  orgLogoUrl,
}: JobDetailsHeroProps) {
  const { t, locale } = useI18n();
  const { localization } = useLocalization();
  const formattedDeadline = formatDateOnlyDisplay(
    job.applicationDeadline,
    localization,
    locale,
  );
  const formattedStartDate = formatDateOnlyDisplay(
    job.startDate,
    localization,
    locale,
  );
  const displaySalary = formatSalaryRangeDisplay(job.salaryRange, {
    salaryMin: job.salaryMin,
    salaryMax: job.salaryMax,
    salaryCurrency: job.salaryCurrency,
  });

  return (
    <section className="p-6 sm:p-8 rounded-xl bg-card text-card-foreground border border-border space-y-5">
      {/* Classification Badges */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-medium bg-secondary text-foreground border border-border">
          {job.department}
        </span>
        {job.workplace && (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-secondary text-secondary-foreground">
            <Globe2
              className="h-3.5 w-3.5 text-muted-foreground stroke-[1.5] shrink-0"
              aria-hidden="true"
            />
            <span>{getWorkplaceLabel(job.workplace, t)}</span>
          </span>
        )}
        {job.experienceLevel && (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-secondary text-secondary-foreground">
            <Briefcase
              className="h-3.5 w-3.5 text-muted-foreground stroke-[1.5] shrink-0"
              aria-hidden="true"
            />
            <span>{getExperienceLevelLabel(job.experienceLevel, t)}</span>
          </span>
        )}
      </div>

      {/* Full-Width Job Title & Organization */}
      <div className="space-y-2.5">
        <h1 className="text-2xl sm:text-3xl font-semibold text-foreground tracking-tight leading-snug break-words">
          {job.title}
        </h1>
        <div className="flex items-center gap-2 text-sm text-muted-foreground font-medium">
          <OrganizationLogo
            name={orgName}
            logoUrl={orgLogoUrl}
            size="xs"
            decorative
          />
          <span>{orgName}</span>
        </div>
      </div>

      {/* Structured Overview Metadata Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-3 p-4 rounded-xl bg-muted/40 border border-border/60 text-xs sm:text-sm text-muted-foreground">
        <div className="flex items-center gap-2 min-w-0">
          <MapPin
            className="h-4 w-4 text-muted-foreground stroke-[1.5] shrink-0"
            aria-hidden="true"
          />
          <span className="truncate">{job.location}</span>
        </div>

        <div className="flex items-center gap-2 min-w-0">
          <Clock
            className="h-4 w-4 text-muted-foreground stroke-[1.5] shrink-0"
            aria-hidden="true"
          />
          <span className="truncate">{getJobTypeLabel(job.type, t)}</span>
        </div>

        {displaySalary && (
          <div className="flex items-center gap-2 min-w-0 font-medium font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
            <DollarSign
              className="h-4 w-4 stroke-[1.5] shrink-0"
              aria-hidden="true"
            />
            <span className="truncate">{displaySalary}</span>
          </div>
        )}

        {job.openings !== undefined && job.openings > 0 && (
          <div className="flex items-center gap-2 min-w-0">
            <Users
              className="h-4 w-4 text-muted-foreground stroke-[1.5] shrink-0"
              aria-hidden="true"
            />
            <span>{t("careers.openingsCount", { count: job.openings })}</span>
          </div>
        )}

        {formattedDeadline && (
          <div className="flex items-center gap-2 min-w-0">
            <Calendar
              className="h-4 w-4 text-muted-foreground stroke-[1.5] shrink-0"
              aria-hidden="true"
            />
            <span>
              {t("careers.applicationDeadline", {
                date: formattedDeadline,
              })}
            </span>
          </div>
        )}

        {formattedStartDate && (
          <div className="flex items-center gap-2 min-w-0">
            <Calendar
              className="h-4 w-4 text-muted-foreground stroke-[1.5] shrink-0"
              aria-hidden="true"
            />
            <span>
              {t("careers.startDate", {
                date: formattedStartDate,
              })}
            </span>
          </div>
        )}
      </div>
    </section>
  );
}
