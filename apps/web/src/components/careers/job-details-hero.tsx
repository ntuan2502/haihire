"use client";

import {
  ArrowDown,
  Briefcase,
  Calendar,
  Clock,
  DollarSign,
  Globe2,
  MapPin,
  Users,
} from "lucide-react";
import { AppButton, OrganizationLogo } from "@/components/shared";
import { useLocalization } from "@/components/providers";
import { useI18n } from "@/i18n";
import {
  formatDateOnlyDisplay,
  formatLocalizedSalary,
  getExperienceLevelLabel,
  getJobTypeLabel,
  getWorkplaceLabel,
} from "@/lib/jobs";
import { cn } from "cn";
import type { Job } from "@/types";

export interface JobDetailsHeroStatusBadge {
  label: string;
  tone: "amber" | "rose";
}

export type JobDetailsHeroJob = {
  title?: string | null;
  department?: string | null;
  workplace?: Job["workplace"] | null;
  experienceLevel?: Job["experienceLevel"] | null;
  location?: string | null;
  postalCode?: string | null;
  type?: Job["type"] | null;
  openings?: number | null;
  applicationDeadline?: Job["applicationDeadline"] | null;
  startDate?: Job["startDate"] | null;
  salaryRange?: Job["salaryRange"] | null;
  salaryNegotiable?: Job["salaryNegotiable"] | null;
  salaryMin?: Job["salaryMin"] | null;
  salaryMax?: Job["salaryMax"] | null;
  salaryCurrency?: Job["salaryCurrency"] | null;
  salaryPeriod?: Job["salaryPeriod"] | null;
};

const STATUS_BADGE_STYLES: Record<
  JobDetailsHeroStatusBadge["tone"],
  { pill: string; dot: string }
> = {
  amber: {
    pill: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20",
    dot: "bg-amber-500",
  },
  rose: {
    pill: "bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/20",
    dot: "bg-rose-500",
  },
};

interface JobDetailsHeroProps {
  job: JobDetailsHeroJob;
  orgName: string;
  orgLogoUrl?: string | null;
  statusBadge?: JobDetailsHeroStatusBadge;
  applyHref?: string;
}

export function JobDetailsHero({
  job,
  orgName,
  orgLogoUrl,
  statusBadge,
  applyHref,
}: JobDetailsHeroProps) {
  const { t, locale } = useI18n();
  const { localization } = useLocalization();
  const formattedDeadline = formatDateOnlyDisplay(
    job.applicationDeadline ?? undefined,
    localization,
    locale,
  );
  const formattedStartDate = formatDateOnlyDisplay(
    job.startDate ?? undefined,
    localization,
    locale,
  );
  const displaySalary = formatLocalizedSalary(
    {
      salaryRange: job.salaryRange ?? undefined,
      salaryNegotiable: job.salaryNegotiable ?? undefined,
      salaryMin: job.salaryMin ?? undefined,
      salaryMax: job.salaryMax ?? undefined,
      salaryCurrency: job.salaryCurrency ?? undefined,
      salaryPeriod: job.salaryPeriod ?? undefined,
    },
    t,
  );
  const displayTitle = job.title?.trim() || t("jobs.wizard.untitledJobPreview");
  const displayLocation = job.location?.trim() || t("jobs.wizard.nationwide");
  const displayPostalCode = job.postalCode?.trim();

  return (
    <section className="p-5 @sm:p-8 rounded-xl bg-card text-card-foreground border border-border space-y-5">
      {/* Job Title, Organization & Above-the-Fold Apply CTA */}
      <div className="flex flex-col @sm:flex-row @sm:items-start justify-between gap-4">
        <div className="space-y-2.5 min-w-0 flex-1">
          <h1 className="text-xl @sm:text-3xl font-semibold text-foreground tracking-tight leading-snug break-words">
            {displayTitle}
          </h1>
          {orgName && (
            <div className="flex items-center gap-2 text-xs @sm:text-sm text-muted-foreground font-medium">
              <OrganizationLogo
                name={orgName}
                logoUrl={orgLogoUrl}
                size="xs"
                decorative
              />
              <span>{orgName}</span>
            </div>
          )}
        </div>

        {applyHref && (
          <AppButton
            href={applyHref}
            size="lg"
            icon={ArrowDown}
            iconPosition="right"
            className="w-full @sm:w-auto shrink-0 rounded-lg"
          >
            {t("careers.applyNow")}
          </AppButton>
        )}
      </div>

      {/* Classification Badges */}
      {(job.department ||
        job.workplace ||
        job.experienceLevel ||
        statusBadge) && (
        <div className="flex flex-wrap items-center gap-2">
          {job.department && (
            <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-medium bg-secondary text-foreground border border-border">
              {job.department}
            </span>
          )}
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
          {statusBadge && (
            <span
              className={cn(
                "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium",
                STATUS_BADGE_STYLES[statusBadge.tone].pill,
              )}
            >
              <span
                className={cn(
                  "w-1.5 h-1.5 rounded-full",
                  STATUS_BADGE_STYLES[statusBadge.tone].dot,
                )}
                aria-hidden="true"
              />
              <span>{statusBadge.label}</span>
            </span>
          )}
        </div>
      )}

      {/* Structured Overview Metadata Grid */}
      <div className="grid grid-cols-1 @sm:grid-cols-2 gap-x-8 gap-y-3 p-4 rounded-xl bg-muted/40 border border-border/60 text-xs @sm:text-sm text-muted-foreground">
        <div className="flex items-start gap-2 min-w-0">
          <MapPin
            className="h-4 w-4 text-muted-foreground stroke-[1.5] shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <span className="break-words">
            {displayLocation}
            {displayPostalCode ? ` (${displayPostalCode})` : ""}
          </span>
        </div>

        {job.type && (
          <div className="flex items-start gap-2 min-w-0">
            <Clock
              className="h-4 w-4 text-muted-foreground stroke-[1.5] shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <span className="break-words">{getJobTypeLabel(job.type, t)}</span>
          </div>
        )}

        {displaySalary && (
          <div className="flex items-start gap-2 min-w-0 font-medium font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
            <DollarSign
              className="h-4 w-4 stroke-[1.5] shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <span className="break-words">{displaySalary}</span>
          </div>
        )}

        {job.openings !== undefined &&
          job.openings !== null &&
          job.openings > 0 && (
            <div className="flex items-start gap-2 min-w-0">
              <Users
                className="h-4 w-4 text-muted-foreground stroke-[1.5] shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span>
                {job.openings === 1
                  ? t("careers.openingsCountOne", { count: job.openings })
                  : t("careers.openingsCount", { count: job.openings })}
              </span>
            </div>
          )}

        {formattedDeadline && (
          <div className="flex items-start gap-2 min-w-0">
            <Calendar
              className="h-4 w-4 text-muted-foreground stroke-[1.5] shrink-0 mt-0.5"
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
          <div className="flex items-start gap-2 min-w-0">
            <Calendar
              className="h-4 w-4 text-muted-foreground stroke-[1.5] shrink-0 mt-0.5"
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
