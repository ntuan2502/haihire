import type { OrgLanguage } from "@haihire/shared";
import type { SeedClock } from "./seed-time.util.ts";

export type SeedJobStatus = "PUBLISHED" | "DRAFT" | "CLOSED" | "ARCHIVED";
export type SeedJobType =
  | "FULL_TIME"
  | "PART_TIME"
  | "CONTRACT"
  | "TEMPORARY"
  | "SEASONAL"
  | "FREELANCE"
  | "INTERNSHIP"
  | "APPRENTICESHIP"
  | "PER_DIEM"
  | "VOLUNTEER";
export type SeedWorkplace = "ON_SITE" | "HYBRID" | "REMOTE" | "FIELD";
export type SeedExperienceLevel =
  | "INTERN"
  | "ENTRY_LEVEL"
  | "JUNIOR"
  | "MID_LEVEL"
  | "SENIOR_LEVEL"
  | "LEAD"
  | "MANAGER"
  | "DIRECTOR"
  | "EXECUTIVE";

export type DeadlineTier =
  | "URGENT"
  | "NORMAL"
  | "PAST_PUBLISHED"
  | "NONE"
  | "CLOSED_PAST"
  | "ARCHIVED_PAST"
  | "DRAFT_FUTURE";

export interface SeedJobMetaSpec {
  jobIndex: number;
  status: SeedJobStatus;
  type: SeedJobType;
  workplace: SeedWorkplace;
  experienceLevel: SeedExperienceLevel;
  openings: number;
  salaryRange: string;
  postalCode: string;
  deadlineTier: DeadlineTier;
  createdDaysAgo: number;
  /** Optional explicit override for deadline offset in days (negative = past) */
  deadlineOffsetDays?: number;
  /** Optional explicit override for startDate offset in days after deadline (or anchor if no deadline) */
  startAfterDays?: number;
}

const POSTAL_CODES_BY_LOCALE: Record<OrgLanguage, readonly string[]> = {
  vi: ["700000", "100000", "550000", "900000", "820000"],
  en: ["94105", "10001", "78701", "98101", "02110"],
};

const SALARY_MAP: Record<OrgLanguage, Record<string, string>> = {
  vi: {
    exec: "120,000,000 - 180,000,000 VND / tháng",
    director: "80,000,000 - 120,000,000 VND / tháng",
    lead: "55,000,000 - 85,000,000 VND / tháng",
    senior: "40,000,000 - 65,000,000 VND / tháng",
    mid: "25,000,000 - 42,000,000 VND / tháng",
    junior: "15,000,000 - 24,000,000 VND / tháng",
    intern: "6,000,000 - 10,000,000 VND / tháng",
    hourly: "250,000 - 450,000 VND / giờ",
    annual: "450,000,000 - 700,000,000 VND / năm",
    negotiable: "Thỏa thuận",
  },
  en: {
    exec: "$180,000 - $240,000 / year",
    director: "$145,000 - $185,000 / year",
    lead: "$125,000 - $160,000 / year",
    senior: "$105,000 - $140,000 / year",
    mid: "$80,000 - $110,000 / year",
    junior: "$58,000 - $78,000 / year",
    intern: "$2,500 - $3,800 / month",
    hourly: "$55 - $85 / hour",
    annual: "$90,000 - $125,000 / year",
    negotiable: "Negotiable",
  },
};

interface RawJobRoleSpec {
  status: SeedJobStatus;
  type: SeedJobType;
  workplace: SeedWorkplace;
  experienceLevel: SeedExperienceLevel;
  openings: number;
  salaryKey: keyof (typeof SALARY_MAP)["en"];
  deadlineTier: DeadlineTier;
  createdDaysAgo: number;
  deadlineOffsetDays?: number;
  startAfterDays?: number;
}

/**
 * Explicit, realistic role-to-metadata mapping for 20 jobs.
 * Pinned Demo 1 invariants preserved:
 * - idx 1 (Senior Backend Engineer): PUBLISHED (active, valid startDate >= deadline)
 * - idx 8 (Senior Technical Recruiter): PUBLISHED
 * - idx 13 (Information Security & SecOps Specialist): CLOSED
 * - idx 14 (Customer Success Lead): DRAFT (0 applications)
 *
 * Covers ALL:
 * - 4 JobStatus: PUBLISHED (9), DRAFT (5), CLOSED (4), ARCHIVED (2)
 * - 10 JobType: FULL_TIME, PART_TIME, CONTRACT, TEMPORARY, SEASONAL, FREELANCE, INTERNSHIP, APPRENTICESHIP, PER_DIEM, VOLUNTEER
 * - 4 WorkplaceType: ON_SITE, HYBRID, REMOTE, FIELD
 * - 9 ExperienceLevel: INTERN..EXECUTIVE
 * - 3 SalaryPeriod: YEAR, MONTH, HOUR (+ negotiable)
 * - 4 DeadlineUrgency tiers on PUBLISHED jobs: URGENT (<=7d), NORMAL, PAST_PUBLISHED, NONE
 */
const DEMO1_ROLE_SPECS: readonly RawJobRoleSpec[] = [
  // 0: Senior Full-Stack Engineer (React / Node.js)
  {
    status: "PUBLISHED",
    type: "FULL_TIME",
    workplace: "HYBRID",
    experienceLevel: "SENIOR_LEVEL",
    openings: 2,
    salaryKey: "senior",
    deadlineTier: "URGENT",
    createdDaysAgo: 78,
    deadlineOffsetDays: 4,
    startAfterDays: 21,
  },
  // 1: Senior Backend Engineer (NestJS / PostgreSQL) — PINNED PUBLISHED
  {
    status: "PUBLISHED",
    type: "FULL_TIME",
    workplace: "HYBRID",
    experienceLevel: "SENIOR_LEVEL",
    openings: 3,
    salaryKey: "senior",
    deadlineTier: "NORMAL",
    createdDaysAgo: 82,
    deadlineOffsetDays: 25,
    startAfterDays: 30,
  },
  // 2: Engineering Manager (Platform Team)
  {
    status: "PUBLISHED",
    type: "FULL_TIME",
    workplace: "ON_SITE",
    experienceLevel: "MANAGER",
    openings: 1,
    salaryKey: "director",
    deadlineTier: "NORMAL",
    createdDaysAgo: 74,
    deadlineOffsetDays: 32,
    startAfterDays: 30,
  },
  // 3: Senior Product Manager (B2B SaaS)
  {
    status: "PUBLISHED",
    type: "FULL_TIME",
    workplace: "HYBRID",
    experienceLevel: "SENIOR_LEVEL",
    openings: 2,
    salaryKey: "lead",
    deadlineTier: "NONE",
    createdDaysAgo: 68,
    startAfterDays: 30,
  },
  // 4: Solutions Architect (Cloud Native)
  {
    status: "PUBLISHED",
    type: "CONTRACT",
    workplace: "REMOTE",
    experienceLevel: "LEAD",
    openings: 1,
    salaryKey: "annual",
    deadlineTier: "PAST_PUBLISHED",
    createdDaysAgo: 72,
    deadlineOffsetDays: -3,
    startAfterDays: 20,
  },
  // 5: Growth Marketing Lead
  {
    status: "PUBLISHED",
    type: "FULL_TIME",
    workplace: "HYBRID",
    experienceLevel: "LEAD",
    openings: 2,
    salaryKey: "lead",
    deadlineTier: "URGENT",
    createdDaysAgo: 62,
    deadlineOffsetDays: 6,
    startAfterDays: 18,
  },
  // 6: Senior UX/UI Designer (Design Systems) — empty scoringCriteria for AI fallback
  {
    status: "PUBLISHED",
    type: "FREELANCE",
    workplace: "REMOTE",
    experienceLevel: "MID_LEVEL",
    openings: 2,
    salaryKey: "hourly",
    deadlineTier: "NORMAL",
    createdDaysAgo: 58,
    deadlineOffsetDays: 21,
    startAfterDays: 14,
  },
  // 7: Data Analyst (BI & SQL) — empty scoringCriteria for AI fallback
  {
    status: "PUBLISHED",
    type: "PART_TIME",
    workplace: "REMOTE",
    experienceLevel: "JUNIOR",
    openings: 2,
    salaryKey: "hourly",
    deadlineTier: "NORMAL",
    createdDaysAgo: 54,
    deadlineOffsetDays: 28,
    startAfterDays: 21,
  },
  // 8: Senior Technical Recruiter (HR) — PINNED PUBLISHED
  {
    status: "PUBLISHED",
    type: "FULL_TIME",
    workplace: "ON_SITE",
    experienceLevel: "SENIOR_LEVEL",
    openings: 2,
    salaryKey: "mid",
    deadlineTier: "NORMAL",
    createdDaysAgo: 80,
    deadlineOffsetDays: 30,
    startAfterDays: 21,
  },
  // 9: DevOps / SRE Engineer
  {
    status: "DRAFT",
    type: "FULL_TIME",
    workplace: "REMOTE",
    experienceLevel: "SENIOR_LEVEL",
    openings: 2,
    salaryKey: "senior",
    deadlineTier: "DRAFT_FUTURE",
    createdDaysAgo: 18,
    deadlineOffsetDays: 40,
    startAfterDays: 30,
  },
  // 10: Mobile App Developer (React Native / iOS)
  {
    status: "CLOSED",
    type: "FULL_TIME",
    workplace: "HYBRID",
    experienceLevel: "MID_LEVEL",
    openings: 2,
    salaryKey: "mid",
    deadlineTier: "CLOSED_PAST",
    createdDaysAgo: 86,
    deadlineOffsetDays: -14,
    startAfterDays: 21,
  },
  // 11: QA Automation Engineer (Playwright / Vitest)
  {
    status: "CLOSED",
    type: "TEMPORARY",
    workplace: "ON_SITE",
    experienceLevel: "ENTRY_LEVEL",
    openings: 2,
    salaryKey: "junior",
    deadlineTier: "CLOSED_PAST",
    createdDaysAgo: 84,
    deadlineOffsetDays: -18,
    startAfterDays: 14,
  },
  // 12: Account Executive (B2B Enterprise Sales)
  {
    status: "DRAFT",
    type: "PER_DIEM",
    workplace: "FIELD",
    experienceLevel: "MID_LEVEL",
    openings: 3,
    salaryKey: "negotiable",
    deadlineTier: "DRAFT_FUTURE",
    createdDaysAgo: 14,
    deadlineOffsetDays: 45,
    startAfterDays: 30,
  },
  // 13: Information Security & SecOps Specialist — PINNED CLOSED
  {
    status: "CLOSED",
    type: "CONTRACT",
    workplace: "REMOTE",
    experienceLevel: "LEAD",
    openings: 1,
    salaryKey: "director",
    deadlineTier: "CLOSED_PAST",
    createdDaysAgo: 88,
    deadlineOffsetDays: -10,
    startAfterDays: 28,
  },
  // 14: Customer Success Lead (Enterprise Tier 1) — PINNED DRAFT
  {
    status: "DRAFT",
    type: "FULL_TIME",
    workplace: "HYBRID",
    experienceLevel: "MANAGER",
    openings: 2,
    salaryKey: "lead",
    deadlineTier: "DRAFT_FUTURE",
    createdDaysAgo: 12,
    deadlineOffsetDays: 35,
    startAfterDays: 21,
  },
  // 15: Finance & FP&A Manager
  {
    status: "ARCHIVED",
    type: "FULL_TIME",
    workplace: "ON_SITE",
    experienceLevel: "DIRECTOR",
    openings: 1,
    salaryKey: "director",
    deadlineTier: "ARCHIVED_PAST",
    createdDaysAgo: 95,
    deadlineOffsetDays: -28,
    startAfterDays: 30,
  },
  // 16: Technical Writer / Developer Advocate
  {
    status: "DRAFT",
    type: "APPRENTICESHIP",
    workplace: "REMOTE",
    experienceLevel: "ENTRY_LEVEL",
    openings: 2,
    salaryKey: "intern",
    deadlineTier: "DRAFT_FUTURE",
    createdDaysAgo: 10,
    deadlineOffsetDays: 50,
    startAfterDays: 14,
  },
  // 17: AI / Machine Learning Engineer (LLM & NLP)
  {
    status: "CLOSED",
    type: "FULL_TIME",
    workplace: "HYBRID",
    experienceLevel: "EXECUTIVE",
    openings: 1,
    salaryKey: "exec",
    deadlineTier: "CLOSED_PAST",
    createdDaysAgo: 90,
    deadlineOffsetDays: -21,
    startAfterDays: 30,
  },
  // 18: HR Business Partner (HRBP)
  {
    status: "DRAFT",
    type: "SEASONAL",
    workplace: "FIELD",
    experienceLevel: "ENTRY_LEVEL",
    openings: 2,
    salaryKey: "negotiable",
    deadlineTier: "DRAFT_FUTURE",
    createdDaysAgo: 9,
    deadlineOffsetDays: 42,
    startAfterDays: 21,
  },
  // 19: Talent Acquisition Specialist
  {
    status: "ARCHIVED",
    type: "INTERNSHIP",
    workplace: "ON_SITE",
    experienceLevel: "INTERN",
    openings: 2,
    salaryKey: "intern",
    deadlineTier: "ARCHIVED_PAST",
    createdDaysAgo: 98,
    deadlineOffsetDays: -32,
    startAfterDays: 14,
  },
];

export function buildSeedJobSpecs(
  orgIndex: 1 | 2,
  locale: OrgLanguage,
  totalJobs: number,
): SeedJobMetaSpec[] {
  const postalPool = POSTAL_CODES_BY_LOCALE[locale];
  const salaryMap = SALARY_MAP[locale];

  // For org 2 (16 jobs), keep all 4 statuses and realistic types represented.
  const baseSpecs = DEMO1_ROLE_SPECS.slice(0, totalJobs);
  return baseSpecs.map((raw, jobIndex) => {
    const isDemo2Shift = orgIndex === 2;
    let status = raw.status;
    let type = raw.type;
    let experienceLevel = raw.experienceLevel;

    // Ensure VOLUNTEER is explicitly represented on job 18 (Demo 1) and job 11 (or 15 in Demo 2),
    // while keeping SEASONAL on job 12 (or job 18 in Demo 1 when split cleanly across roles).
    if (!isDemo2Shift) {
      if (jobIndex === 12) {
        type = "PER_DIEM";
      } else if (jobIndex === 18) {
        type = "VOLUNTEER";
        experienceLevel = "ENTRY_LEVEL";
      } else if (jobIndex === 15) {
        type = "SEASONAL";
        experienceLevel = "DIRECTOR";
      }
    } else {
      if (jobIndex === 15) status = "ARCHIVED";
      if (jobIndex === 14) status = "DRAFT";
      if (jobIndex === 12) status = "ARCHIVED";
      if (jobIndex === 8) status = "PUBLISHED";
      if (jobIndex === 7) status = "DRAFT";
    }

    return {
      jobIndex,
      status,
      type,
      workplace: raw.workplace,
      experienceLevel,
      openings: raw.openings,
      salaryRange: salaryMap[raw.salaryKey],
      postalCode: postalPool[(jobIndex + orgIndex) % postalPool.length],
      deadlineTier:
        status === "ARCHIVED"
          ? "ARCHIVED_PAST"
          : status === "CLOSED"
            ? "CLOSED_PAST"
            : status === "DRAFT"
              ? "DRAFT_FUTURE"
              : raw.deadlineTier,
      createdDaysAgo: raw.createdDaysAgo,
      deadlineOffsetDays:
        status === "ARCHIVED"
          ? -25 - (jobIndex % 10)
          : status === "CLOSED"
            ? -10 - (jobIndex % 12)
            : status === "DRAFT"
              ? 35 + (jobIndex % 15)
              : raw.deadlineOffsetDays,
      startAfterDays: raw.startAfterDays ?? 21,
    };
  });
}

export function resolveJobDates(
  spec: SeedJobMetaSpec,
  clock: SeedClock,
): {
  createdAt: Date;
  updatedAt: Date;
  applicationDeadline: Date | null;
  startDate: Date | null;
} {
  const createdAt = clock.daysAgo(spec.createdDaysAgo);

  if (spec.deadlineTier === "NONE") {
    return {
      createdAt,
      updatedAt: clock.daysAgo(
        Math.max(1, Math.min(spec.createdDaysAgo - 2, 12)),
      ),
      applicationDeadline: null,
      startDate: clock.daysFromNow(spec.startAfterDays ?? 30),
    };
  }

  const deadlineOffset = spec.deadlineOffsetDays ?? 21;
  const applicationDeadline =
    deadlineOffset >= 0
      ? clock.daysFromNow(deadlineOffset)
      : clock.daysAgo(Math.abs(deadlineOffset));

  // Strict invariant: startDate MUST always be >= applicationDeadline
  const startDateMs =
    applicationDeadline.getTime() + (spec.startAfterDays ?? 21) * 86_400_000;
  const startDate = new Date(startDateMs);

  const updatedAt =
    spec.status === "CLOSED" || spec.status === "ARCHIVED"
      ? clock.clampBetween(
          new Date(applicationDeadline.getTime() + 86_400_000),
          createdAt,
          clock.now(),
        )
      : clock.daysAgo(Math.max(1, Math.min(spec.createdDaysAgo - 2, 8)));

  return {
    createdAt,
    updatedAt,
    applicationDeadline,
    startDate,
  };
}
