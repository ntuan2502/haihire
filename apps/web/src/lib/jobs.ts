import {
  EXPERIENCE_LEVEL_ORDER,
  JOB_TYPE_ORDER,
  SALARY_PERIOD_ORDER,
  WORKPLACE_TYPE_ORDER,
  buildCareerJobPath,
  buildCareerJobSlug,
  extractPlainTextFromHtml,
  formatSalaryDescriptor,
  parseSalaryDescriptor,
  toDateOnlyString,
  type OrgLanguage,
  type OrganizationLocalizationSettings,
  type SalaryInput,
  type SalaryPeriod,
} from "@haihire/shared";
import { formatDate } from "@/lib/utils";
import type { JobType, WorkplaceType, ExperienceLevel } from "@/types";

const JOB_TYPE_KEYS: Record<JobType, string> = {
  FULL_TIME: "jobs.fullTime",
  PART_TIME: "jobs.partTime",
  CONTRACT: "jobs.contract",
  TEMPORARY: "jobs.temporary",
  SEASONAL: "jobs.seasonal",
  FREELANCE: "jobs.freelance",
  INTERNSHIP: "jobs.internship",
  APPRENTICESHIP: "jobs.apprenticeship",
  PER_DIEM: "jobs.perDiem",
  VOLUNTEER: "jobs.volunteer",
};

const WORKPLACE_KEYS: Record<WorkplaceType, string> = {
  ON_SITE: "jobs.workplace.onsite",
  HYBRID: "jobs.workplace.hybrid",
  REMOTE: "jobs.workplace.remote",
  FIELD: "jobs.workplace.field",
};

const EXPERIENCE_LEVEL_KEYS: Record<ExperienceLevel, string> = {
  INTERN: "jobs.experience.intern",
  ENTRY_LEVEL: "jobs.experience.entry",
  JUNIOR: "jobs.experience.junior",
  MID_LEVEL: "jobs.experience.mid",
  SENIOR_LEVEL: "jobs.experience.senior",
  LEAD: "jobs.experience.lead",
  MANAGER: "jobs.experience.manager",
  DIRECTOR: "jobs.experience.director",
  EXECUTIVE: "jobs.experience.executive",
};

const SALARY_PERIOD_KEYS: Record<SalaryPeriod, string> = {
  YEAR: "jobs.salary.perYear",
  MONTH: "jobs.salary.perMonth",
  HOUR: "jobs.salary.perHour",
};

const SALARY_PERIOD_OPTION_KEYS: Record<SalaryPeriod, string> = {
  YEAR: "jobs.wizard.periods.year",
  MONTH: "jobs.wizard.periods.month",
  HOUR: "jobs.wizard.periods.hour",
};

/**
 * Returns translated display label for a Job Type / Employment Type.
 */
export function getJobTypeLabel(
  type: JobType | string | null | undefined,
  t: (key: string) => string,
): string {
  if (!type) return "";
  const key = JOB_TYPE_KEYS[type as JobType];
  return key ? t(key) : String(type);
}

/**
 * Returns translated display label for a Workplace / Work Arrangement.
 */
export function getWorkplaceLabel(
  workplace: WorkplaceType | string | null | undefined,
  t: (key: string) => string,
): string {
  if (!workplace) return "";
  const key = WORKPLACE_KEYS[workplace as WorkplaceType];
  return key ? t(key) : String(workplace);
}

/**
 * Returns translated display label for an Experience Level.
 */
export function getExperienceLevelLabel(
  level: ExperienceLevel | string | null | undefined,
  t: (key: string) => string,
): string {
  if (!level) return "";
  const key = EXPERIENCE_LEVEL_KEYS[level as ExperienceLevel];
  return key ? t(key) : String(level);
}

export function getJobTypeOptions(t: (key: string) => string) {
  return JOB_TYPE_ORDER.map((value) => ({
    value,
    label: getJobTypeLabel(value, t),
  }));
}

export function getExperienceLevelOptions(t: (key: string) => string) {
  return EXPERIENCE_LEVEL_ORDER.map((value) => ({
    value,
    label: getExperienceLevelLabel(value, t),
  }));
}

export function getWorkplaceOptions(t: (key: string) => string) {
  return WORKPLACE_TYPE_ORDER.map((value) => ({
    value,
    label: getWorkplaceLabel(value, t),
  }));
}

export function getSalaryPeriodOptions(t: (key: string) => string) {
  return SALARY_PERIOD_ORDER.map((value) => ({
    value,
    label: t(SALARY_PERIOD_OPTION_KEYS[value]),
  }));
}

/**
 * Formats a job compensation descriptor into a localized display string via
 * table-driven i18n keys, scaling across locales without per-language branches.
 */
export function formatLocalizedSalary(
  input: SalaryInput | string | null | undefined,
  t: (key: string, params?: Record<string, string | number>) => string,
): string {
  const descriptor = parseSalaryDescriptor(input);
  if (!descriptor) return "";
  return formatSalaryDescriptor(descriptor, {
    negotiable: t("jobs.salary.negotiable"),
    periods: {
      YEAR: t(SALARY_PERIOD_KEYS.YEAR),
      MONTH: t(SALARY_PERIOD_KEYS.MONTH),
      HOUR: t(SALARY_PERIOD_KEYS.HOUR),
    },
    withPeriod: (amount, period) =>
      t("jobs.salary.withPeriod", { amount, period }),
  });
}

export function formatDateOnlyForInput(value?: string | Date | null): string {
  return toDateOnlyString(value) ?? "";
}

export function formatDateOnlyDisplay(
  value: string | Date | null | undefined,
  localization: OrganizationLocalizationSettings,
  locale: OrgLanguage,
): string {
  const dateStr = toDateOnlyString(value);
  if (!dateStr) return "";
  return formatDate(`${dateStr}T00:00:00.000Z`, "numeric", {
    ...localization,
    timezone: "UTC",
    defaultLanguage: locale,
  });
}

export function getJobDeadlineBadgeInfo(
  applicationDeadline: string | null | undefined,
  t: (
    key:
      | "dashboard.deadlineExpired"
      | "dashboard.deadlineToday"
      | "dashboard.deadlineSoon",
    params?: Record<string, string | number>,
  ) => string,
): { label: string; className: string } | null {
  if (!applicationDeadline) return null;
  const parsed = new Date(applicationDeadline);
  if (Number.isNaN(parsed.getTime())) return null;

  const now = new Date();
  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const deadlineUtc = Date.UTC(
    parsed.getFullYear(),
    parsed.getMonth(),
    parsed.getDate(),
  );
  const diffDays = Math.round((deadlineUtc - todayUtc) / 86_400_000);

  if (diffDays < 0) {
    return {
      label: t("dashboard.deadlineExpired"),
      className:
        "bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-900/60",
    };
  }
  if (diffDays === 0) {
    return {
      label: t("dashboard.deadlineToday"),
      className:
        "bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-900/60",
    };
  }
  if (diffDays <= 7) {
    return {
      label: t("dashboard.deadlineSoon", { days: diffDays }),
      className:
        "bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-900/60",
    };
  }
  return null;
}

/**
 * Formats rich HTML job descriptions into clean single-line card previews by
 * separating non-empty HTML headings from following body copy with a colon.
 */
export function formatJobDescriptionPreview(
  html: string | null | undefined,
): string {
  if (!html) return "";
  const withHeadingColons = html.replace(
    /<h[1-6]\b[^>]*>([\s\S]*?)<\/h[1-6]>(?=\s*\S)/gi,
    (_match, inner: string) => {
      const headingText = extractPlainTextFromHtml(inner)
        .replace(/[.:;!?]+$/, "")
        .trim();
      return headingText ? `<p>${headingText}:</p> ` : " ";
    },
  );
  return extractPlainTextFromHtml(withHeadingColons);
}

export { buildCareerJobPath, buildCareerJobSlug };
