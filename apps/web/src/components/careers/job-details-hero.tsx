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
import { OrganizationLogo } from "@/components/shared/organization-logo";
import { useLocalization } from "@/components/providers/localization-provider";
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
  job: Job;
  orgName: string;
  orgLogoUrl?: string | null;
  statusBadge?: JobDetailsHeroStatusBadge;
}

export function JobDetailsHero({
  job,
  orgName,
  orgLogoUrl,
  statusBadge,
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
  const displaySalary = formatLocalizedSalary(job, t);

  return (
    <section className="p-6 sm:p-8 rounded-xl bg-card text-card-foreground border border-border space-y-5">
      {/* Classification Badges */}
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
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-3 p-4 rounded-xl bg-muted/40 border border-border/60 text-xs sm:text-sm text-muted-foreground">
        <div className="flex items-start gap-2 min-w-0">
          <MapPin
            className="h-4 w-4 text-muted-foreground stroke-[1.5] shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <span className="break-words">{job.location}</span>
        </div>

        <div className="flex items-start gap-2 min-w-0">
          <Clock
            className="h-4 w-4 text-muted-foreground stroke-[1.5] shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <span className="break-words">{getJobTypeLabel(job.type, t)}</span>
        </div>

        {displaySalary && (
          <div className="flex items-start gap-2 min-w-0 font-medium font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
            <DollarSign
              className="h-4 w-4 stroke-[1.5] shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <span className="break-words">{displaySalary}</span>
          </div>
        )}

        {job.openings !== undefined && job.openings > 0 && (
          <div className="flex items-start gap-2 min-w-0">
            <Users
              className="h-4 w-4 text-muted-foreground stroke-[1.5] shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <span>{t("careers.openingsCount", { count: job.openings })}</span>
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
