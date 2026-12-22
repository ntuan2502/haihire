import crypto from "node:crypto";
import { env } from "../config/env";
import bcrypt from "bcryptjs";
import { PrismaClient, Prisma } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from "../auth/constants.ts";
import { toInstant } from "../common/date.util.ts";
import {
  formatUserDisplayName,
  parseSalaryDescriptor,
  SourcingChannel,
  type CurrencyCode,
  type DateFormat,
  type NameDisplayOrder,
  type NotificationKind,
  type OrgLanguage,
  type Role,
  type SalaryPeriod,
  type TimeFormat,
} from "@haihire/shared";
import {
  BASE_JOB_CONFIGS_BY_LOCALE,
  LOCATIONS_BY_LOCALE,
  SEED_COPY_BY_LOCALE,
  SEED_PIPELINE_STAGES_BY_LOCALE,
  SEED_TRACKING_LINKS_BY_LOCALE,
  buildCandidatePoolForLocale,
  type SeedCandidateTemplate,
  type SeedLocaleCopy,
  type SeedStageName,
} from "./seed-locale-data.util.ts";
import {
  SeedCvStorage,
  type CandidateCvTemplateInput,
} from "./seed-cv-pdf.util.ts";
import {
  buildApplicationFormSubmissionSeed,
  buildJobBlueprintTemplates,
  buildTailoredCvTemplateInput,
  resolveAiTestScenarioForCandidate,
  type AiTestScenarioKind,
  type SeedJobBlueprintTemplates,
} from "./seed-ai-profiles.util.ts";
import {
  createSeedClock,
  DAY_MS,
  HOUR_MS,
  MINUTE_MS,
} from "./seed/seed-time.util.ts";
import { buildSeedJobSpecs, resolveJobDates } from "./seed/seed-jobs.util.ts";
import {
  buildApplicationAiEvaluation,
  buildDemo1DisabledSampleAiConfig,
  type SeedAiEvalDisposition,
} from "./seed/seed-ai-evaluations.util.ts";
import {
  buildEmailFlowConfigsSeed,
  buildEmailLogsSeed,
  buildLocalizedEmailTemplates,
  type EmailLogSeedRef,
} from "./seed/seed-engagement.util.ts";
import {
  buildDeletedOrganizationsSeed,
  buildInviteLinksSeed,
  buildOrgAuditLogsSeed,
  buildPlatformAuditLogsSeed,
  buildRolePermissionOverridesSeed,
  buildUserSessionsAndLogsSeed,
  buildWebhookSettingsSeed,
} from "./seed/seed-governance.util.ts";

const adapter = new PrismaPg({ connectionString: env.DATABASE_URL });
export const prisma = new PrismaClient({ adapter });

const defaultPasswordHash = bcrypt.hashSync(DEMO_PASSWORD, 10);
const seedClock = createSeedClock();

/**
 * Generates a deterministic RFC 4122 v4 UUID from structural numeric indices
 * so every seed run produces identical IDs and relations across all 4 orgs.
 */
function detUuid(
  prefixHex4: string,
  orgIdx: number,
  itemIdx: number,
  subIdx = 0,
): string {
  const orgHex = orgIdx.toString(16).padStart(3, "0");
  const subHex = subIdx.toString(16).padStart(3, "0");
  const itemHex = itemIdx.toString(16).padStart(12, "0");
  return `00000000-${prefixHex4}-4${orgHex}-8${subHex}-${itemHex}`;
}

const UUID_NS = {
  MEMBER: "1001",
  EMAIL_SETTING: "1002",
  AUDIT_LOG: "1003",
  EMAIL_TEMPLATE: "1004",
  EMAIL_FLOW: "1005",
  JOB: "2001",
  PIPELINE_STAGE: "2002",
  TRACKING_LINK: "3001",
  TRACKING_CLICK: "3002",
  CANDIDATE: "4001",
  STORED_FILE: "4002",
  CANDIDATE_NOTE: "4003",
  CANDIDATE_DOC: "4004",
  APPLICATION: "5001",
  APPLICATION_NOTE: "5002",
  AI_EVAL: "5003",
  INTERVIEW: "6001",
  NOTIFICATION: "7001",
  ACTIVITY_LOG: "8001",
  TRASH: "9001",
} as const;

function parseSalaryRangeSeed(salaryRange: string): {
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: string | null;
  salaryPeriod: SalaryPeriod | null;
  salaryNegotiable: boolean;
} {
  const descriptor = parseSalaryDescriptor(salaryRange);
  if (descriptor?.kind === "negotiable") {
    return {
      salaryMin: null,
      salaryMax: null,
      salaryCurrency: null,
      salaryPeriod: null,
      salaryNegotiable: true,
    };
  }
  if (descriptor?.kind === "range") {
    return {
      salaryMin: descriptor.min,
      salaryMax: descriptor.max,
      salaryCurrency: descriptor.currency,
      salaryPeriod: descriptor.period,
      salaryNegotiable: false,
    };
  }
  return {
    salaryMin: null,
    salaryMax: null,
    salaryCurrency: null,
    salaryPeriod: null,
    salaryNegotiable: false,
  };
}

// Fixed UUIDs preserved for E2E & cross-test consistency in Demo 1
const GLOBAL_ADMIN_ID = "00000000-0000-4000-8000-000000000001";
const DEMO1_BACKEND_JOB_ID = "00000000-0000-4000-8000-000000000101";
const DEMO1_RECRUITER_JOB_ID = "00000000-0000-4000-8000-000000000108";
const DEMO1_TEST_CANDIDATE_ID = "00000000-0000-4000-8000-000000000201";
const DEMO1_KANBAN_CANDIDATE_ID = "00000000-0000-4000-8000-000000000202";
const DEMO1_TEST_STORED_FILE_ID = "00000000-0000-4000-8000-000000000211";
const DEMO1_KANBAN_STORED_FILE_ID = "00000000-0000-4000-8000-000000000212";
const DEMO1_KANBAN_APP_ID = "00000000-0000-4000-8000-000000000301";
const DEMO1_TEST_APP_ID = "00000000-0000-4000-8000-000000000302";

type StageName = SeedStageName;
type JobStatusName = "PUBLISHED" | "DRAFT" | "CLOSED";

interface SeedUserSpec {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  title: string;
  rolesByOrg: Partial<Record<1 | 2, Role>>;
}

// 23 users across 2 organizations: 3 shared admins + 10 Vietnamese members (Demo 1) + 10 English members (Demo 2)
const ALL_SEED_USERS: readonly SeedUserSpec[] = [
  {
    id: GLOBAL_ADMIN_ID,
    email: DEMO_ACCOUNTS.ADMIN.email,
    firstName: DEMO_ACCOUNTS.ADMIN.firstName,
    lastName: DEMO_ACCOUNTS.ADMIN.lastName,
    title: "Platform Super Admin",
    rolesByOrg: { 1: "ADMIN", 2: "ADMIN" },
  },
  {
    id: "00000000-0000-4000-8000-000000000002",
    email: "admin1@tun.io.vn",
    firstName: "Admin 1",
    lastName: "Demo",
    title: "Demo 1 Owner",
    rolesByOrg: { 1: "ADMIN", 2: "RECRUITER" },
  },
  {
    id: "00000000-0000-4000-8000-000000000003",
    email: "admin2@tun.io.vn",
    firstName: "Admin 2",
    lastName: "Demo",
    title: "Demo 2 Owner",
    rolesByOrg: { 1: "HIRING_MANAGER", 2: "ADMIN" },
  },
  // 10 Vietnamese Team Members (Demo 1 only)
  {
    id: "00000000-0000-4000-8000-000000001001",
    email: "an.nguyen@tun.io.vn",
    firstName: "An",
    lastName: "Nguyễn Văn",
    title: "Trưởng nhóm Kỹ thuật",
    rolesByOrg: { 1: "HIRING_MANAGER" },
  },
  {
    id: "00000000-0000-4000-8000-000000001002",
    email: "bich.tran@tun.io.vn",
    firstName: "Bích",
    lastName: "Trần Thị",
    title: "Giám đốc Nhân sự",
    rolesByOrg: { 1: "RECRUITER" },
  },
  {
    id: "00000000-0000-4000-8000-000000001003",
    email: "cuong.le@tun.io.vn",
    firstName: "Cường",
    lastName: "Lê Hoàng",
    title: "Giám đốc Công nghệ (CTO)",
    rolesByOrg: { 1: "HIRING_MANAGER" },
  },
  {
    id: "00000000-0000-4000-8000-000000001004",
    email: "dung.pham@tun.io.vn",
    firstName: "Dung",
    lastName: "Phạm Minh",
    title: "Trưởng nhóm Thu hút Nhân tài",
    rolesByOrg: { 1: "RECRUITER" },
  },
  {
    id: "00000000-0000-4000-8000-000000001005",
    email: "bao.hoang@tun.io.vn",
    firstName: "Bảo",
    lastName: "Hoàng Quốc",
    title: "Kiến trúc sư Hệ thống",
    rolesByOrg: { 1: "INTERVIEWER" },
  },
  {
    id: "00000000-0000-4000-8000-000000001006",
    email: "huong.vu@tun.io.vn",
    firstName: "Hương",
    lastName: "Vũ Thu",
    title: "Phó Giám đốc Sản phẩm",
    rolesByOrg: { 1: "HIRING_MANAGER" },
  },
  {
    id: "00000000-0000-4000-8000-000000001007",
    email: "kiet.dang@tun.io.vn",
    firstName: "Kiệt",
    lastName: "Đặng Tuấn",
    title: "Kỹ sư Backend Cấp cao",
    rolesByOrg: { 1: "INTERVIEWER" },
  },
  {
    id: "00000000-0000-4000-8000-000000001008",
    email: "lan.bui@tun.io.vn",
    firstName: "Lan",
    lastName: "Bùi Ngọc",
    title: "Trưởng bộ phận Vận hành Nhân sự",
    rolesByOrg: { 1: "ADMIN" },
  },
  {
    id: "00000000-0000-4000-8000-000000001009",
    email: "minh.do@tun.io.vn",
    firstName: "Minh",
    lastName: "Đỗ Đức",
    title: "Quản lý Kỹ thuật",
    rolesByOrg: { 1: "INTERVIEWER" },
  },
  {
    id: "00000000-0000-4000-8000-000000001010",
    email: "thao.ngo@tun.io.vn",
    firstName: "Thảo",
    lastName: "Ngô Phương",
    title: "Điều phối viên Nhân sự",
    rolesByOrg: { 1: "MEMBER" },
  },
  // 10 English Team Members (Demo 2 only)
  {
    id: "00000000-0000-4000-8000-000000002001",
    email: "david.miller@tun.io.vn",
    firstName: "David",
    lastName: "Miller",
    title: "VP of Engineering",
    rolesByOrg: { 2: "HIRING_MANAGER" },
  },
  {
    id: "00000000-0000-4000-8000-000000002002",
    email: "sarah.johnson@tun.io.vn",
    firstName: "Sarah",
    lastName: "Johnson",
    title: "Head of Talent Acquisition",
    rolesByOrg: { 2: "RECRUITER" },
  },
  {
    id: "00000000-0000-4000-8000-000000002003",
    email: "michael.chen@tun.io.vn",
    firstName: "Michael",
    lastName: "Chen",
    title: "Principal Software Architect",
    rolesByOrg: { 2: "INTERVIEWER" },
  },
  {
    id: "00000000-0000-4000-8000-000000002004",
    email: "emily.carter@tun.io.vn",
    firstName: "Emily",
    lastName: "Carter",
    title: "People Operations Director",
    rolesByOrg: { 2: "ADMIN" },
  },
  {
    id: "00000000-0000-4000-8000-000000002005",
    email: "daniel.brooks@tun.io.vn",
    firstName: "Daniel",
    lastName: "Brooks",
    title: "Director of Product",
    rolesByOrg: { 2: "HIRING_MANAGER" },
  },
  {
    id: "00000000-0000-4000-8000-000000002006",
    email: "rachel.adams@tun.io.vn",
    firstName: "Rachel",
    lastName: "Adams",
    title: "Senior Technical Recruiter",
    rolesByOrg: { 2: "RECRUITER" },
  },
  {
    id: "00000000-0000-4000-8000-000000002007",
    email: "kevin.patel@tun.io.vn",
    firstName: "Kevin",
    lastName: "Patel",
    title: "Staff Platform Engineer",
    rolesByOrg: { 2: "INTERVIEWER" },
  },
  {
    id: "00000000-0000-4000-8000-000000002008",
    email: "hannah.wilson@tun.io.vn",
    firstName: "Hannah",
    lastName: "Wilson",
    title: "Senior Frontend Engineer",
    rolesByOrg: { 2: "INTERVIEWER" },
  },
  {
    id: "00000000-0000-4000-8000-000000002009",
    email: "nathan.lee@tun.io.vn",
    firstName: "Nathan",
    lastName: "Lee",
    title: "Engineering Manager",
    rolesByOrg: { 2: "HIRING_MANAGER" },
  },
  {
    id: "00000000-0000-4000-8000-000000002010",
    email: "olivia.bennett@tun.io.vn",
    firstName: "Olivia",
    lastName: "Bennett",
    title: "Recruiting Coordinator",
    rolesByOrg: { 2: "MEMBER" },
  },
];

interface OrgBlueprint {
  orgIndex: 1 | 2;
  id: string;
  name: string;
  slug: string;
  ownerId: string;
  defaultLanguage: OrgLanguage;
  timezone: string;
  dateFormat: DateFormat;
  timeFormat: TimeFormat;
  nameDisplayOrder: NameDisplayOrder;
  defaultCurrency: CurrencyCode;
  fromName: string;
  fromEmail: string;
  jobStatusCounts: Record<JobStatusName, number>;
  trackingLinkCount: number;
  totalTrackingClickRows: number;
  candidateJobCountDist: Record<0 | 1 | 2 | 3 | 4 | 5 | 6, number>;
  stageCounts: Record<StageName, number>;
  totalInterviews: number;
  adminNotifications: { total: number; unread: number };
  otherMemberNotifications: number;
}

const ORG_BLUEPRINTS: readonly OrgBlueprint[] = [
  {
    orgIndex: 1,
    id: "00000000-0000-4000-8000-000000000010",
    name: "Demo 1",
    slug: "demo-1",
    ownerId: "00000000-0000-4000-8000-000000000002",
    defaultLanguage: "vi",
    timezone: "Asia/Ho_Chi_Minh",
    dateFormat: "DD/MM/YYYY",
    timeFormat: "24H",
    nameDisplayOrder: "LAST_FIRST",
    defaultCurrency: "VND",
    fromName: "Đội ngũ Tuyển dụng Demo 1",
    fromEmail: "careers-demo1@tun.io.vn",
    jobStatusCounts: { PUBLISHED: 9, DRAFT: 5, CLOSED: 4 },
    trackingLinkCount: 24,
    totalTrackingClickRows: 780,
    candidateJobCountDist: { 0: 14, 1: 46, 2: 24, 3: 18, 4: 10, 5: 5, 6: 3 },
    stageCounts: {
      APPLIED: 45,
      SCREENING: 39,
      INTERVIEW: 42,
      OFFER: 34,
      HIRED: 18,
      REJECTED: 53,
    },
    totalInterviews: 248,
    adminNotifications: { total: 12, unread: 7 },
    otherMemberNotifications: 12,
  },
  {
    orgIndex: 2,
    id: "00000000-0000-4000-8000-000000000020",
    name: "Demo 2",
    slug: "demo-2",
    ownerId: "00000000-0000-4000-8000-000000000003",
    defaultLanguage: "en",
    timezone: "UTC",
    dateFormat: "MM/DD/YYYY",
    timeFormat: "12H",
    nameDisplayOrder: "FIRST_LAST",
    defaultCurrency: "USD",
    fromName: "Demo 2 Recruitment Team",
    fromEmail: "careers-demo2@tun.io.vn",
    jobStatusCounts: { PUBLISHED: 7, DRAFT: 4, CLOSED: 3 },
    trackingLinkCount: 20,
    totalTrackingClickRows: 610,
    candidateJobCountDist: { 0: 10, 1: 35, 2: 18, 3: 13, 4: 8, 5: 4, 6: 2 },
    stageCounts: {
      APPLIED: 34,
      SCREENING: 29,
      INTERVIEW: 31,
      OFFER: 26,
      HIRED: 14,
      REJECTED: 40,
    },
    totalInterviews: 186,
    adminNotifications: { total: 14, unread: 8 },
    otherMemberNotifications: 12,
  },
];

class InterviewSlotManager {
  private static readonly DAILY_TIMES = [
    "08:00",
    "08:45",
    "09:30",
    "10:15",
    "11:00",
    "11:30",
    "13:30",
    "14:15",
    "15:00",
    "15:45",
    "16:30",
  ] as const;

  private usedSlots = new Set<string>();
  private todayInstants: Date[] = [];
  private upcomingSlots: Array<{ date: string; time: string }> = [];
  private pastTier1Slots: Array<{ date: string; time: string }> = [];
  private pastTier2Slots: Array<{ date: string; time: string }> = [];
  private pastTier3Slots: Array<{ date: string; time: string }> = [];
  private fallbackCounter = 180;
  private readonly utcOffsetMinutes: number;

  constructor(utcOffsetMinutes = 0) {
    this.utcOffsetMinutes = utcOffsetMinutes;
    this.initQueues();
  }

  private initQueues() {
    const now = seedClock.now();
    const realNowMs = Date.now();
    const offsetMs = this.utcOffsetMinutes * MINUTE_MS;

    // Guarantee 3 upcoming "Today" instants strictly inside the org's local calendar day AND > Date.now()
    const localNow = new Date(realNowMs + offsetMs);
    const localEndOfDayMs =
      Date.UTC(
        localNow.getUTCFullYear(),
        localNow.getUTCMonth(),
        localNow.getUTCDate(),
        23,
        55,
        0,
        0,
      ) - offsetMs;
    const remainingMs = localEndOfDayMs - realNowMs;
    if (remainingMs >= 90 * MINUTE_MS) {
      this.todayInstants = [20, 50, 80].map((m) =>
        toInstant(
          new Date(Math.min(localEndOfDayMs, realNowMs + m * MINUTE_MS)),
        ),
      );
    } else if (remainingMs >= 12 * MINUTE_MS) {
      const startMs = realNowMs + 3 * MINUTE_MS;
      const stepMs = Math.floor((localEndOfDayMs - startMs) / 2);
      this.todayInstants = [0, 1, 2].map((i) =>
        toInstant(new Date(Math.min(localEndOfDayMs, startMs + i * stepMs))),
      );
    } else {
      this.todayInstants = [6, 4, 2].map((m) =>
        toInstant(new Date(localEndOfDayMs - m * MINUTE_MS)),
      );
    }

    // Upcoming slots: Day +1 onward in org local day (1200+ weekday slots)
    let upDay = 1;
    while (this.upcomingSlots.length < 1200) {
      const d = new Date(now);
      d.setDate(now.getDate() + upDay);
      upDay++;
      if (d.getDay() === 0 || d.getDay() === 6) continue;
      const dateStr = d.toISOString().split("T")[0];
      for (const time of InterviewSlotManager.DAILY_TIMES) {
        this.upcomingSlots.push({ date: dateStr, time });
      }
    }

    // Past Tier 3 (recent past)
    let pDay = 1;
    while (this.pastTier3Slots.length < 600) {
      const d = new Date(now);
      d.setDate(now.getDate() - pDay);
      pDay++;
      if (d.getDay() === 0 || d.getDay() === 6) continue;
      const dateStr = d.toISOString().split("T")[0];
      for (const time of InterviewSlotManager.DAILY_TIMES) {
        this.pastTier3Slots.push({ date: dateStr, time });
      }
    }

    // Past Tier 2 (mid past)
    while (this.pastTier2Slots.length < 600) {
      const d = new Date(now);
      d.setDate(now.getDate() - pDay);
      pDay++;
      if (d.getDay() === 0 || d.getDay() === 6) continue;
      const dateStr = d.toISOString().split("T")[0];
      for (const time of InterviewSlotManager.DAILY_TIMES) {
        this.pastTier2Slots.push({ date: dateStr, time });
      }
    }

    // Past Tier 1 (older past)
    while (this.pastTier1Slots.length < 900) {
      const d = new Date(now);
      d.setDate(now.getDate() - pDay);
      pDay++;
      if (d.getDay() === 0 || d.getDay() === 6) continue;
      const dateStr = d.toISOString().split("T")[0];
      for (const time of InterviewSlotManager.DAILY_TIMES) {
        this.pastTier1Slots.push({ date: dateStr, time });
      }
    }
  }

  public allocateSlot(
    round: number,
    totalRounds: number,
    isCompleted: boolean,
  ): { date: string; time: string } {
    let slot: { date: string; time: string } | undefined;

    if (!isCompleted) {
      slot = this.upcomingSlots.shift();
    } else if (round === totalRounds || round >= 3) {
      slot = this.pastTier3Slots.shift();
    } else if (round === 2 || (round === totalRounds - 1 && totalRounds >= 2)) {
      slot = this.pastTier2Slots.shift();
    } else {
      slot = this.pastTier1Slots.shift();
    }

    if (!slot) {
      return this.generateFallbackSlot(isCompleted);
    }

    const key = `${slot.date} ${slot.time}`;
    if (this.usedSlots.has(key)) {
      return this.generateFallbackSlot(isCompleted);
    }
    this.usedSlots.add(key);
    return slot;
  }

  private generateFallbackSlot(isCompleted: boolean): {
    date: string;
    time: string;
  } {
    while (true) {
      this.fallbackCounter++;
      const now = new Date();
      const d = new Date(now);
      d.setDate(
        now.getDate() +
          (isCompleted ? -this.fallbackCounter : this.fallbackCounter),
      );
      if (d.getDay() === 0 || d.getDay() === 6) continue;
      const dateStr = d.toISOString().split("T")[0];
      for (const time of InterviewSlotManager.DAILY_TIMES) {
        const key = `${dateStr} ${time}`;
        if (!this.usedSlots.has(key)) {
          this.usedSlots.add(key);
          return { date: dateStr, time };
        }
      }
    }
  }

  public generateInterviewObject(
    round: number,
    totalRounds: number,
    isCompleted: boolean,
    seedIndex: number,
    interviewers: ReadonlyArray<{ id: string; displayName: string }>,
    locale: OrgLanguage,
    copy: SeedLocaleCopy,
  ) {
    const explicitTodayInstant =
      !isCompleted && this.todayInstants.length > 0
        ? this.todayInstants.shift()
        : undefined;
    const slot = explicitTodayInstant
      ? null
      : this.allocateSlot(round, totalRounds, isCompleted);

    const roundTypes = [
      "HR_SCREENING",
      "TECHNICAL",
      "ASSESSMENT",
      "CULTURE_FIT",
      "FINAL_ROUND",
    ] as const;
    const type =
      round === totalRounds && totalRounds >= 2
        ? "FINAL_ROUND"
        : round === 2 && seedIndex % 3 === 0
          ? "ASSESSMENT"
          : roundTypes[Math.min(round - 1, roundTypes.length - 1)];

    const formats = ["MEET", "ZOOM", "TEAMS", "OFFICE"] as const;
    const format = formats[(seedIndex + round) % formats.length];

    const assigned =
      explicitTodayInstant && this.todayInstants.length === 0
        ? (interviewers.find((u) => u.id === GLOBAL_ADMIN_ID) ??
          interviewers[(seedIndex * 2 + round) % interviewers.length])
        : interviewers[(seedIndex * 2 + round) % interviewers.length];

    const linkOrLocation =
      format === "OFFICE"
        ? copy.officeLocation
        : `https://meet.google.com/haihire-demo-${seedIndex}-${round}`;
    const locationMapUrl =
      format === "OFFICE" && (seedIndex + round) % 2 === 0
        ? copy.officeMapUrl
        : null;

    const scheduledAt =
      explicitTodayInstant ??
      toInstant(
        new Date(
          `${slot!.date}T${slot!.time}:00${locale === "vi" ? "+07:00" : "Z"}`,
        ),
      );

    return {
      scheduledAt,
      type,
      format,
      linkOrLocation,
      locationMapUrl,
      interviewerId: assigned.id,
      interviewer: assigned.displayName,
      notes: isCompleted
        ? copy.completedInterviewNote(round)
        : copy.upcomingInterviewNote(round),
      round,
    };
  }
}

function getDomainForChannel(channel: SourcingChannel): string {
  switch (channel) {
    case SourcingChannel.LINKEDIN:
      return "linkedin.com";
    case SourcingChannel.INDEED:
      return "indeed.com";
    case SourcingChannel.GOOGLE_JOBS:
      return "google.com";
    case SourcingChannel.FACEBOOK:
      return "facebook.com";
    case SourcingChannel.TWITTER_X:
      return "t.co";
    case SourcingChannel.REDDIT:
      return "reddit.com";
    case SourcingChannel.WE_WORK_REMOTELY:
      return "weworkremotely.com";
    case SourcingChannel.STACK_OVERFLOW:
      return "stackoverflow.com";
    case SourcingChannel.GLASSDOOR:
      return "glassdoor.com";
    case SourcingChannel.HANDSHAKE:
      return "joinhandshake.com";
    case SourcingChannel.EMAIL:
      return "mail.google.com";
    case SourcingChannel.REFERRAL:
      return "internal.haihire.vn";
    case SourcingChannel.AGENCY:
      return "adecco.com.vn";
    case SourcingChannel.CAREER_SITE:
      return "careers.haihire.vn";
    case SourcingChannel.OTHER:
    default:
      return "topdev.vn";
  }
}

/**
 * Deterministically expands count distributions into an evenly interleaved array
 * of exact length = sum(counts) without Math.random().
 */
function buildInterleavedList<T extends string | number>(
  entries: ReadonlyArray<readonly [T, number]>,
  stride = 7,
): T[] {
  const total = entries.reduce((sum, [, count]) => sum + count, 0);
  const result = new Array<T>(total);
  const occupied = new Array<boolean>(total).fill(false);

  let cursor = 0;
  for (const [value, count] of entries) {
    for (let k = 0; k < count; k++) {
      cursor = (cursor + stride) % total;
      while (occupied[cursor]) {
        cursor = (cursor + 1) % total;
      }
      occupied[cursor] = true;
      result[cursor] = value;
    }
  }
  return result;
}

/**
 * Deterministically computes the exact number of interviews for every application
 * so the org hits `targetTotalInterviews` while covering 0..3 rounds per stage.
 */
function buildExactInterviewCounts(
  stages: readonly StageName[],
  targetTotalInterviews: number,
  pinnedAppIndices: Set<number>,
): number[] {
  const counts = stages.map((stage, idx) => {
    if (
      stage === "APPLIED" ||
      stage === "SCREENING" ||
      pinnedAppIndices.has(idx)
    ) {
      return 0;
    }
    if (stage === "INTERVIEW") {
      // Mix of 0 (awaiting scheduling) and 1..3 rounds
      const mod = idx % 10;
      if (mod === 0 || mod === 5) return 0;
      if (mod <= 6) return 1;
      if (mod <= 8) return 2;
      return 3;
    }
    if (stage === "OFFER" || stage === "HIRED") {
      return (idx % 3) + 1;
    }
    // REJECTED: mix of 0 (CV screen) and 1..3 rounds
    const rMod = idx % 4;
    return rMod;
  });

  let diff = targetTotalInterviews - counts.reduce((a, b) => a + b, 0);
  const eligibleIndices = stages
    .map((stage, idx) => ({ stage, idx }))
    .filter(
      ({ stage, idx }) =>
        stage !== "APPLIED" &&
        stage !== "SCREENING" &&
        !pinnedAppIndices.has(idx),
    );

  // Reserve a couple of 0-round INTERVIEW & REJECTED cases for coverage
  const reservedZeroInterview = new Set<number>();
  let reservedIv = 0;
  let reservedRej = 0;
  for (const { stage, idx } of eligibleIndices) {
    if (stage === "INTERVIEW" && counts[idx] === 0 && reservedIv < 3) {
      reservedZeroInterview.add(idx);
      reservedIv++;
    } else if (stage === "REJECTED" && counts[idx] === 0 && reservedRej < 4) {
      reservedZeroInterview.add(idx);
      reservedRej++;
    }
  }

  let pass = 0;
  while (diff !== 0 && pass < 2000) {
    pass++;
    for (const { stage, idx } of eligibleIndices) {
      if (diff === 0) break;
      if (reservedZeroInterview.has(idx)) continue;
      const min = stage === "OFFER" || stage === "HIRED" ? 1 : 0;
      const max = 3;
      if (diff > 0 && counts[idx] < max) {
        counts[idx]++;
        diff--;
      } else if (diff < 0 && counts[idx] > min) {
        counts[idx]--;
        diff++;
      }
    }
  }

  if (diff !== 0) {
    throw new Error(
      `Could not allocate exact interview total ${targetTotalInterviews} (remaining ${diff})`,
    );
  }
  return counts;
}

let pendingSeed: Promise<void> | undefined;

export async function runSeed(): Promise<void> {
  if (
    process.env.NODE_ENV === "production" &&
    process.env.ALLOW_PRODUCTION_SEED !== "true"
  ) {
    throw new Error(
      "CRITICAL SAFETY ABORT: Refusing to wipe database in PRODUCTION (NODE_ENV=production). " +
        "To override, explicitly set ALLOW_PRODUCTION_SEED=true.",
    );
  }

  try {
    await prisma.$connect();
  } catch {
    // already connected
  }

  console.log("==================================================");
  console.log("🧹 1. Cleaning old database records...");
  console.log("==================================================");

  const [
    savedAiSettings,
    savedAiConnections,
    savedAiFeatureRoutes,
    savedEmailSettings,
  ] = await Promise.all([
    prisma.organizationAiSetting.findMany({
      include: {
        organization: {
          select: { slug: true },
        },
      },
    }),
    prisma.organizationAiConnection.findMany({
      include: {
        organization: {
          select: { slug: true },
        },
      },
    }),
    prisma.organizationAiFeatureRoute.findMany({
      include: {
        organization: {
          select: { slug: true },
        },
      },
    }),
    prisma.emailSetting.findMany({
      include: {
        organization: {
          select: { slug: true },
        },
      },
    }),
  ]);

  await prisma.applicationAiEvaluation.deleteMany();
  await prisma.organizationAiFeatureRoute.deleteMany();
  await prisma.organizationAiConnection.deleteMany();
  await prisma.organizationAiSetting.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.notificationPreference.deleteMany();
  await prisma.outboxEvent.deleteMany();
  await prisma.emailLog.deleteMany();
  await prisma.emailFlowConfig.deleteMany();
  await prisma.emailSetting.deleteMany();
  await prisma.emailTemplate.deleteMany();
  await prisma.activityLog.deleteMany();
  await prisma.applicationNote.deleteMany();
  await prisma.candidateNote.deleteMany();
  await prisma.candidateDocument.deleteMany();
  await prisma.interview.deleteMany();
  await prisma.application.deleteMany();
  await prisma.trackingClick.deleteMany();
  await prisma.trackingLink.deleteMany();
  await prisma.candidate.deleteMany();
  await prisma.storedFile.deleteMany();
  await prisma.pipelineStage.deleteMany();
  await prisma.organizationRolePermission.deleteMany();
  await prisma.organizationWebhookSetting.deleteMany();
  await prisma.organizationAuditLog.deleteMany();
  await prisma.platformAuditLog.deleteMany();
  await prisma.inviteLinkUsage.deleteMany();
  await prisma.inviteLink.deleteMany();
  await prisma.organizationMember.deleteMany();
  await prisma.job.deleteMany();
  await prisma.organization.deleteMany();
  await prisma.userSecurityLog.deleteMany();
  await prisma.userSession.deleteMany();
  await prisma.user.deleteMany();

  const cvStorage = new SeedCvStorage();
  await cvStorage.init();

  console.log("==================================================");
  console.log(
    "🏢 2. Seeding 2 Organizations & 23 Users across 26 Memberships...",
  );
  console.log("==================================================");

  // 2.1 Seed all 23 users
  for (let uIdx = 0; uIdx < ALL_SEED_USERS.length; uIdx++) {
    const u = ALL_SEED_USERS[uIdx];
    const isDemo2Only =
      u.rolesByOrg[2] !== undefined && u.rolesByOrg[1] === undefined;
    await prisma.user.upsert({
      where: { id: u.id },
      create: {
        id: u.id,
        email: u.email,
        firstName: u.firstName,
        lastName: u.lastName,
        password: defaultPasswordHash,
        preferredLanguage: isDemo2Only ? "en" : "vi",
        preferredTimezone: isDemo2Only ? "UTC" : "Asia/Ho_Chi_Minh",
        avatarSource: uIdx % 3 === 1 ? "GRAVATAR" : "NONE",
        emailVerifiedAt: seedClock.daysAgo(120),
        createdAt: seedClock.daysAgo(120),
        updatedAt: seedClock.daysAgo(2),
      },
      update: {
        email: u.email,
        firstName: u.firstName,
        lastName: u.lastName,
        password: defaultPasswordHash,
        preferredLanguage: isDemo2Only ? "en" : "vi",
        preferredTimezone: isDemo2Only ? "UTC" : "Asia/Ho_Chi_Minh",
        avatarSource: uIdx % 3 === 1 ? "GRAVATAR" : "NONE",
        emailVerifiedAt: seedClock.daysAgo(120),
      },
    });
  }

  // 2.2 Seed the 2 active organizations (demo-1 [vi] & demo-2 [en]) + 2 soft-deleted orgs for /account recovery
  for (const bp of ORG_BLUEPRINTS) {
    await prisma.organization.upsert({
      where: { id: bp.id },
      create: {
        id: bp.id,
        name: bp.name,
        slug: bp.slug,
        ownerId: bp.ownerId,
        defaultLanguage: bp.defaultLanguage,
        timezone: bp.timezone,
        dateFormat: bp.dateFormat,
        timeFormat: bp.timeFormat,
        nameDisplayOrder: bp.nameDisplayOrder,
        defaultCurrency: bp.defaultCurrency,
        auditLogRetentionDays: bp.orgIndex === 1 ? 90 : 180,
        createdAt: seedClock.daysAgo(110),
        updatedAt: seedClock.daysAgo(1),
      },
      update: {
        name: bp.name,
        slug: bp.slug,
        ownerId: bp.ownerId,
        defaultLanguage: bp.defaultLanguage,
        timezone: bp.timezone,
        dateFormat: bp.dateFormat,
        timeFormat: bp.timeFormat,
        nameDisplayOrder: bp.nameDisplayOrder,
        defaultCurrency: bp.defaultCurrency,
        auditLogRetentionDays: bp.orgIndex === 1 ? 90 : 180,
      },
    });
  }

  const deletedOrgsData = buildDeletedOrganizationsSeed(
    GLOBAL_ADMIN_ID,
    seedClock,
  );
  await prisma.organization.createMany({ data: deletedOrgsData });

  const demo1HasSavedAi =
    savedAiConnections.some((c) => c.organization?.slug === "demo-1") ||
    savedAiSettings.some((s) => s.organization?.slug === "demo-1");

  for (const conn of savedAiConnections) {
    const matchedBp = ORG_BLUEPRINTS.find(
      (b) => b.slug === conn.organization?.slug,
    );
    if (!matchedBp) continue;
    await prisma.organizationAiConnection.create({
      data: {
        id: conn.id,
        organizationId: matchedBp.id,
        name: conn.name,
        provider: conn.provider,
        defaultModelId: conn.defaultModelId,
        encryptedApiKey: conn.encryptedApiKey,
        apiKeyLast4: conn.apiKeyLast4,
        baseUrl: conn.baseUrl,
        isEnabled: conn.isEnabled,
        lastStatus: conn.lastStatus,
        lastError: conn.lastError,
        lastTestedAt: conn.lastTestedAt,
        lastUsedAt: conn.lastUsedAt,
      },
    });
  }

  for (const aiSetting of savedAiSettings) {
    const matchedBp = ORG_BLUEPRINTS.find(
      (b) => b.slug === aiSetting.organization?.slug,
    );
    if (!matchedBp) continue;
    await prisma.organizationAiSetting.create({
      data: {
        id: aiSetting.id,
        organizationId: matchedBp.id,
        isEnabled: aiSetting.isEnabled,
        autoScoreApplications: aiSetting.autoScoreApplications,
        defaultRouteMode: aiSetting.defaultRouteMode,
        defaultRouteTargets: (aiSetting.defaultRouteTargets ?? []) as object,
      },
    });
  }

  for (const route of savedAiFeatureRoutes) {
    const matchedBp = ORG_BLUEPRINTS.find(
      (b) => b.slug === route.organization?.slug,
    );
    if (!matchedBp) continue;
    await prisma.organizationAiFeatureRoute.create({
      data: {
        id: route.id,
        organizationId: matchedBp.id,
        feature: route.feature,
        isEnabled: route.isEnabled,
        mode: route.mode,
        targets: (route.targets ?? []) as object,
      },
    });
  }

  // On a clean DB where Demo 1 has no saved real AI settings, seed disabled sample connections & routing
  // so /settings/integrations/ai shows UNTESTED/ERROR/FAILOVER states with zero outbound runtime calls.
  if (!demo1HasSavedAi) {
    const sampleAi = buildDemo1DisabledSampleAiConfig(
      ORG_BLUEPRINTS[0].id,
      seedClock,
    );
    await prisma.organizationAiSetting.create({ data: sampleAi.setting });
    for (const c of sampleAi.connections) {
      await prisma.organizationAiConnection.create({ data: c });
    }
    for (const r of sampleAi.routes) {
      await prisma.organizationAiFeatureRoute.create({ data: r });
    }
  }

  // Platform audit logs + User sessions & security logs
  await prisma.platformAuditLog.createMany({
    data: buildPlatformAuditLogsSeed(
      GLOBAL_ADMIN_ID,
      ORG_BLUEPRINTS[0].id,
      ORG_BLUEPRINTS[1].id,
      seedClock,
    ),
  });
  const secSeed = buildUserSessionsAndLogsSeed(
    [
      GLOBAL_ADMIN_ID,
      "00000000-0000-4000-8000-000000000002",
      "00000000-0000-4000-8000-000000000003",
    ],
    seedClock,
  );
  await prisma.userSession.createMany({ data: secSeed.sessions });
  await prisma.userSecurityLog.createMany({ data: secSeed.securityLogs });

  // 2.3 Seed 26 deterministic memberships (13 users per org) & varied NotificationPreferences
  const membershipsData: Prisma.OrganizationMemberCreateManyInput[] = [];
  const notifPrefsData: Prisma.NotificationPreferenceCreateManyInput[] = [];

  for (const bp of ORG_BLUEPRINTS) {
    const orgMemberSpecs = ALL_SEED_USERS.filter(
      (u) => u.rolesByOrg[bp.orgIndex] !== undefined,
    );
    orgMemberSpecs.forEach((u, userIdx) => {
      const role = u.rolesByOrg[bp.orgIndex]!;
      membershipsData.push({
        id: detUuid(UUID_NS.MEMBER, bp.orgIndex, userIdx + 1),
        organizationId: bp.id,
        userId: u.id,
        role,
        createdAt: seedClock.daysAgo(105),
        updatedAt: seedClock.daysAgo(2),
      });
      notifPrefsData.push({
        organizationId: bp.id,
        userId: u.id,
        applicationWebsite: role !== "INTERVIEWER",
        interviewWebsite: true,
        applicationEmail: u.id === GLOBAL_ADMIN_ID || userIdx % 4 === 1,
        interviewEmail: u.id === bp.ownerId || userIdx % 3 === 0,
      });
    });
  }

  await prisma.organizationMember.createMany({ data: membershipsData });
  await prisma.notificationPreference.createMany({ data: notifPrefsData });

  const summaryRows: Array<{
    slug: string;
    locale: OrgLanguage;
    emailTemplates: number;
    jobs: string;
    links: number;
    clicks: number;
    candidates: number;
    applications: number;
    interviews: number;
    notifications: number;
  }> = [];

  for (const bp of ORG_BLUEPRINTS) {
    const orgSlotManager = new InterviewSlotManager(
      bp.orgIndex === 1 ? 420 : 0,
    );
    const orgLocale = bp.defaultLanguage;
    const copy = SEED_COPY_BY_LOCALE[orgLocale];
    const baseJobConfigs = BASE_JOB_CONFIGS_BY_LOCALE[orgLocale];
    const locations = LOCATIONS_BY_LOCALE[orgLocale];
    const pipelineStagesDef = SEED_PIPELINE_STAGES_BY_LOCALE[orgLocale];
    const trackingLinkTemplates = SEED_TRACKING_LINKS_BY_LOCALE[orgLocale];

    console.log("\n==================================================");
    console.log(
      `🏢 Seeding Organization: ${bp.name} [${orgLocale.toUpperCase()}] (slug: ${bp.slug}, owner: ${bp.ownerId})`,
    );
    console.log("==================================================");

    // Build per-org interviewer, creator, and note author pools strictly from members belonging to this org
    const orgUsers = ALL_SEED_USERS.flatMap((u) => {
      const role = u.rolesByOrg[bp.orgIndex];
      if (!role) return [];
      return [
        {
          id: u.id,
          email: u.email,
          displayName: formatUserDisplayName(u, bp.nameDisplayOrder),
          role,
        },
      ];
    });
    const interviewerPool = orgUsers.filter((u) => u.role !== "MEMBER");
    const jobCreatorPool = orgUsers.filter(
      (u) => u.role === "ADMIN" || u.role === "RECRUITER",
    );
    const noteAuthorPool = orgUsers.filter(
      (u) =>
        u.role === "ADMIN" ||
        u.role === "RECRUITER" ||
        u.role === "HIRING_MANAGER",
    );

    // Email settings: default to local Mailpit SMTP in development while preserving
    // any custom non-SIMULATED configuration across re-seeds.
    const savedEmail = savedEmailSettings.find(
      (s) => s.organization?.slug === bp.slug,
    );
    const shouldRestoreEmail = Boolean(
      savedEmail && savedEmail.provider !== "SIMULATED",
    );
    const useDevMailpit = env.NODE_ENV === "development";
    await prisma.emailSetting.create({
      data: {
        id: detUuid(UUID_NS.EMAIL_SETTING, bp.orgIndex, 1),
        organizationId: bp.id,
        provider:
          shouldRestoreEmail && savedEmail
            ? savedEmail.provider
            : useDevMailpit
              ? "SMTP"
              : "SIMULATED",
        fromName:
          shouldRestoreEmail && savedEmail ? savedEmail.fromName : bp.fromName,
        fromEmail:
          shouldRestoreEmail && savedEmail
            ? savedEmail.fromEmail
            : bp.fromEmail,
        smtpHost:
          shouldRestoreEmail && savedEmail
            ? savedEmail.smtpHost
            : useDevMailpit
              ? "127.0.0.1"
              : null,
        smtpPort:
          shouldRestoreEmail && savedEmail
            ? savedEmail.smtpPort
            : useDevMailpit
              ? 1025
              : null,
        smtpUser: shouldRestoreEmail && savedEmail ? savedEmail.smtpUser : null,
        smtpPass: shouldRestoreEmail && savedEmail ? savedEmail.smtpPass : null,
        resendApiKey:
          shouldRestoreEmail && savedEmail ? savedEmail.resendApiKey : null,
        sendgridApiKey:
          shouldRestoreEmail && savedEmail ? savedEmail.sendgridApiKey : null,
        updatedAt: seedClock.daysAgo(2),
      },
    });

    // Email templates (localized VI/EN system + custom + disabled) & enabled EmailFlowConfigs
    const emailTemplatesToInsert = buildLocalizedEmailTemplates(
      bp.orgIndex,
      bp.id,
      orgLocale,
      seedClock,
      detUuid,
      UUID_NS.EMAIL_TEMPLATE,
    );
    await prisma.emailTemplate.createMany({ data: emailTemplatesToInsert });

    const emailFlowsToInsert = buildEmailFlowConfigsSeed(
      bp.orgIndex,
      bp.id,
      emailTemplatesToInsert,
      seedClock,
      detUuid,
      UUID_NS.EMAIL_FLOW,
    );
    await prisma.emailFlowConfig.createMany({ data: emailFlowsToInsert });

    // Team Invite Links & Usages (ACTIVE open, ACTIVE email-bound, limit-reached, EXPIRED, REVOKED)
    const ownerUser = orgUsers.find((u) => u.id === bp.ownerId) ?? orgUsers[0];
    const secondaryAdmin =
      orgUsers.find(
        (u) =>
          u.role === "ADMIN" && u.id !== bp.ownerId && u.id !== GLOBAL_ADMIN_ID,
      ) ?? orgUsers[0];

    const inviteSeed = buildInviteLinksSeed(
      bp.orgIndex,
      bp.id,
      ownerUser.id,
      orgUsers
        .filter((u) => u.role !== "ADMIN")
        .slice(0, 3)
        .map((u) => ({ id: u.id, email: u.email })),
      seedClock,
      detUuid,
    );
    await prisma.inviteLink.createMany({ data: inviteSeed.links });
    await prisma.inviteLinkUsage.createMany({ data: inviteSeed.usages });

    // Safe OrganizationRolePermission overrides (never MEMBER or ADMIN)
    await prisma.organizationRolePermission.createMany({
      data: buildRolePermissionOverridesSeed(
        bp.orgIndex,
        bp.id,
        seedClock,
        detUuid,
      ),
    });

    // Webhook Settings covering all 3 providers (TELEGRAM, DISCORD, GENERIC) × 3 events
    await prisma.organizationWebhookSetting.createMany({
      data: buildWebhookSettingsSeed(
        bp.orgIndex,
        bp.id,
        ownerUser.id,
        seedClock,
        detUuid,
      ),
    });

    // 1. Seed Deterministic, Realistic Jobs (all 4 statuses, 10 types, 4 workplaces, 9 levels, 3 salary periods)
    const totalJobsForOrg = bp.orgIndex === 1 ? 20 : 16;
    const jobSpecs = buildSeedJobSpecs(bp.orgIndex, orgLocale, totalJobsForOrg);
    const createdJobIds: string[] = [];
    const jobCreatedAtById = new Map<string, Date>();
    const jobStatusById = new Map<string, string>();
    const jobOpeningsById = new Map<string, number>();
    const jobTitleById = new Map<string, string>();
    const jobsToInsert: Prisma.JobCreateManyInput[] = [];
    const jobTemplatesById = new Map<
      string,
      {
        title: string;
        description: string;
        experienceLevel: string;
        workplace: string;
      } & SeedJobBlueprintTemplates
    >();

    for (let i = 0; i < jobSpecs.length; i++) {
      const spec = jobSpecs[i];
      const baseConfig = baseJobConfigs[i % baseJobConfigs.length];
      const jobTemplates = buildJobBlueprintTemplates(
        i,
        baseConfig.title,
        baseConfig.department,
        orgLocale,
      );
      const status = spec.status;
      const seedIdx = bp.orgIndex * 100 + i;
      const workplace = spec.workplace;
      const location = locations[seedIdx % locations.length];
      const type = spec.type;
      const experienceLevel = spec.experienceLevel;
      const salaryRange = spec.salaryRange;
      const openings = spec.openings;
      const {
        createdAt: jobCreatedAt,
        updatedAt: jobUpdatedAt,
        applicationDeadline,
        startDate,
      } = resolveJobDates(spec, seedClock);
      const overviewParagraphs = baseConfig.description
        .split(/\r?\n+/)
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => `<p>${line}</p>`)
        .join("");
      const requirementItems = baseConfig.requirements
        .split(/\r?\n+/)
        .map((line) => line.replace(/^-\s*/, "").trim())
        .filter(Boolean)
        .map((line) => `<li><p>${line}</p></li>`)
        .join("");
      const richDescription = `<h2>${copy.jobDescriptionHeading}</h2>${overviewParagraphs}<h2>${copy.jobRequirementsHeading}</h2><ul>${requirementItems}</ul>`;

      const jobId =
        bp.orgIndex === 1 && i === 1
          ? DEMO1_BACKEND_JOB_ID
          : bp.orgIndex === 1 && i === 8
            ? DEMO1_RECRUITER_JOB_ID
            : detUuid(UUID_NS.JOB, bp.orgIndex, i + 1);

      const creatorId =
        bp.orgIndex === 1 && (i === 1 || i === 8)
          ? GLOBAL_ADMIN_ID
          : jobCreatorPool[i % jobCreatorPool.length].id;

      const salaryParsed = parseSalaryRangeSeed(salaryRange);

      jobsToInsert.push({
        id: jobId,
        title: baseConfig.title,
        department: baseConfig.department,
        location,
        postalCode: spec.postalCode,
        workplace,
        type,
        experienceLevel,
        applicationDeadline,
        startDate,
        openings,
        salaryRange,
        salaryMin: salaryParsed.salaryMin,
        salaryMax: salaryParsed.salaryMax,
        salaryCurrency: salaryParsed.salaryCurrency,
        salaryPeriod: salaryParsed.salaryPeriod,
        salaryNegotiable: salaryParsed.salaryNegotiable,
        description: richDescription,
        status,
        applicationFormConfig:
          jobTemplates.applicationFormConfig as unknown as Prisma.InputJsonValue,
        scoringConfig:
          jobTemplates.scoringConfig as unknown as Prisma.InputJsonValue,
        organizationId: bp.id,
        createdById: creatorId,
        createdAt: jobCreatedAt,
        updatedAt: jobUpdatedAt,
      });
      jobTemplatesById.set(jobId, {
        title: baseConfig.title,
        description: richDescription,
        experienceLevel,
        workplace,
        ...jobTemplates,
      });
      jobCreatedAtById.set(jobId, jobCreatedAt);
      jobStatusById.set(jobId, status);
      jobOpeningsById.set(jobId, openings);
      jobTitleById.set(jobId, baseConfig.title);
      createdJobIds.push(jobId);
    }

    const eligibleAppJobIndices = createdJobIds
      .map((id, idx) => ({ id, idx, status: jobStatusById.get(id) }))
      .filter((j) => j.status === "PUBLISHED" || j.status === "CLOSED")
      .map((j) => j.idx);
    const publishedJobIds = createdJobIds.filter(
      (id) => jobStatusById.get(id) === "PUBLISHED",
    );

    const pipelineStagesToInsert: Prisma.PipelineStageCreateManyInput[] = [];
    const stageIdByJobAndCategory = new Map<string, string>();
    createdJobIds.forEach((jobId, jobIdx) => {
      pipelineStagesDef.forEach((stageDef, stageIdx) => {
        const stageId = detUuid(
          UUID_NS.PIPELINE_STAGE,
          bp.orgIndex,
          jobIdx * 10 + stageIdx + 1,
        );
        pipelineStagesToInsert.push({
          id: stageId,
          organizationId: bp.id,
          jobId,
          name: stageDef.name,
          category: stageDef.category,
          orderIndex: stageDef.orderIndex,
          color: stageDef.color,
          isTerminal: stageDef.isTerminal,
          isDefault: true,
        });
        stageIdByJobAndCategory.set(`${jobId}:${stageDef.category}`, stageId);
      });
    });

    await prisma.job.createMany({ data: jobsToInsert });
    await prisma.pipelineStage.createMany({ data: pipelineStagesToInsert });

    // 2. Seed Deterministic Tracking Links (exact clicksCount === COUNT(TrackingClick), active links on PUBLISHED jobs)
    const selectedLinkTemplates = trackingLinkTemplates.slice(
      0,
      bp.trackingLinkCount,
    );
    const createdTrackingLinks: Array<{
      id: string;
      name: string;
      token: string;
      source: SourcingChannel;
      customSource: string | null;
      jobId: string | null;
      utmSource: string | null;
      utmMedium: string | null;
      utmCampaign: string | null;
      utmTerm: string | null;
      utmContent: string | null;
      isActive: boolean;
      createdAt: Date;
    }> = [];
    const trackingLinksToInsert: Prisma.TrackingLinkCreateManyInput[] = [];
    const clicksToInsert: Prisma.TrackingClickCreateManyInput[] = [];

    for (let li = 0; li < selectedLinkTemplates.length; li++) {
      const item = selectedLinkTemplates[li];
      const linkId = detUuid(UUID_NS.TRACKING_LINK, bp.orgIndex, li + 1);
      const token =
        bp.orgIndex === 1 ? item.token : `${item.token}-d${bp.orgIndex}`;
      const isFreshZeroPinned = token === "lnk-x-fresh-zero";
      const isTechInAsiaPinned = token === "lnk-techinasia-fair";

      let assignedJobId: string | null = null;
      if (isFreshZeroPinned && bp.orgIndex === 1) {
        assignedJobId = DEMO1_BACKEND_JOB_ID;
      } else if (isTechInAsiaPinned && bp.orgIndex === 1) {
        assignedJobId = DEMO1_RECRUITER_JOB_ID;
      } else if (item.jobIndex !== null && createdJobIds[item.jobIndex]) {
        const candidateJobId = createdJobIds[item.jobIndex];
        const candidateStatus = jobStatusById.get(candidateJobId);
        // Keep active links strictly pointing to PUBLISHED jobs (or null for general careers link)
        assignedJobId =
          item.isActive && candidateStatus !== "PUBLISHED"
            ? (publishedJobIds[li % publishedJobIds.length] ?? null)
            : candidateJobId;
      }

      const jobCreated = assignedJobId
        ? (jobCreatedAtById.get(assignedJobId) ?? seedClock.daysAgo(60))
        : seedClock.daysAgo(75);
      const linkCreatedAt = seedClock.clampBetween(
        seedClock.daysAgo(Math.min(item.ageDays, 65)),
        jobCreated,
        seedClock.daysAgo(1),
      );
      const creatorId = jobCreatorPool[li % jobCreatorPool.length].id;

      trackingLinksToInsert.push({
        id: linkId,
        organizationId: bp.id,
        createdById: creatorId,
        name: item.name,
        token,
        source: item.source,
        customSource: item.customSource ?? null,
        jobId: assignedJobId,
        campaign: item.campaign ?? null,
        medium: item.medium ?? null,
        utmSource: item.utmSource ?? null,
        utmMedium: item.utmMedium ?? null,
        utmCampaign: item.utmCampaign ?? null,
        utmTerm: item.utmTerm ?? null,
        utmContent: item.utmContent ?? null,
        clicksCount: 0, // Backfilled below to EXACTLY match persisted TrackingClick rows
        isActive: isFreshZeroPinned ? true : item.isActive,
        createdAt: linkCreatedAt,
        updatedAt: linkCreatedAt,
      });

      createdTrackingLinks.push({
        id: linkId,
        name: item.name,
        token,
        source: item.source,
        customSource: item.customSource ?? null,
        jobId: assignedJobId,
        utmSource: item.utmSource ?? null,
        utmMedium: item.utmMedium ?? null,
        utmCampaign: item.utmCampaign ?? null,
        utmTerm: item.utmTerm ?? null,
        utmContent: item.utmContent ?? null,
        isActive: isFreshZeroPinned ? true : item.isActive,
        createdAt: linkCreatedAt,
      });
    }

    await prisma.trackingLink.createMany({ data: trackingLinksToInsert });

    // 3. Seed Candidates, Applications, Notes & Interviews
    // For Demo 1, reserve 2 slots of 1-job candidates for E2E deterministic candidates
    const distEntries: Array<[0 | 1 | 2 | 3 | 4 | 5 | 6, number]> =
      bp.orgIndex === 1
        ? [
            [0, bp.candidateJobCountDist[0]],
            [1, bp.candidateJobCountDist[1] - 2],
            [2, bp.candidateJobCountDist[2]],
            [3, bp.candidateJobCountDist[3]],
            [4, bp.candidateJobCountDist[4]],
            [5, bp.candidateJobCountDist[5]],
            [6, bp.candidateJobCountDist[6]],
          ]
        : [
            [0, bp.candidateJobCountDist[0]],
            [1, bp.candidateJobCountDist[1]],
            [2, bp.candidateJobCountDist[2]],
            [3, bp.candidateJobCountDist[3]],
            [4, bp.candidateJobCountDist[4]],
            [5, bp.candidateJobCountDist[5]],
            [6, bp.candidateJobCountDist[6]],
          ];

    const nonPinnedJobCounts = buildInterleavedList(distEntries, 5);
    const jobCountsList: number[] =
      bp.orgIndex === 1 ? [1, 1, ...nonPinnedJobCounts] : nonPinnedJobCounts;

    // Ensure Demo 1's AI scenario candidates (indices 2..9) and Demo 2's (indices 0..7) each have >= 1 application
    if (bp.orgIndex === 1) {
      for (let idx = 2; idx <= 9; idx++) {
        if (jobCountsList[idx] === 0) {
          const swapIdx = jobCountsList.findIndex((cnt, k) => k > 9 && cnt > 0);
          if (swapIdx > 9) {
            jobCountsList[idx] = jobCountsList[swapIdx];
            jobCountsList[swapIdx] = 0;
          }
        }
      }
    } else if (bp.orgIndex === 2) {
      for (let idx = 0; idx <= 7; idx++) {
        if (jobCountsList[idx] === 0) {
          const swapIdx = jobCountsList.findIndex((cnt, k) => k > 7 && cnt > 0);
          if (swapIdx > 7) {
            jobCountsList[idx] = jobCountsList[swapIdx];
            jobCountsList[swapIdx] = 0;
          }
        }
      }
    }

    // Reserve exact stage counts minus Demo 1's 2 pinned E2E applications (1 APPLIED + 1 SCREENING)
    const stageEntries: Array<[StageName, number]> =
      bp.orgIndex === 1
        ? [
            ["APPLIED", bp.stageCounts.APPLIED - 1],
            ["SCREENING", bp.stageCounts.SCREENING - 1],
            ["INTERVIEW", bp.stageCounts.INTERVIEW],
            ["OFFER", bp.stageCounts.OFFER],
            ["HIRED", bp.stageCounts.HIRED],
            ["REJECTED", bp.stageCounts.REJECTED],
          ]
        : [
            ["APPLIED", bp.stageCounts.APPLIED],
            ["SCREENING", bp.stageCounts.SCREENING],
            ["INTERVIEW", bp.stageCounts.INTERVIEW],
            ["OFFER", bp.stageCounts.OFFER],
            ["HIRED", bp.stageCounts.HIRED],
            ["REJECTED", bp.stageCounts.REJECTED],
          ];
    const interleavedNonPinnedStages = buildInterleavedList(stageEntries, 11);

    // Flatten applications plan first so exact stages & interview counts match blueprint 100%
    interface PlannedApp {
      id: string;
      candidateIdx: number;
      candidateId: string;
      jobIdx: number;
      jobId: string;
      stage: StageName;
      isPinnedE2E: boolean;
      createdAt: Date;
    }

    const totalAppsExpected = jobCountsList.reduce((a, b) => a + b, 0);
    const allStagesList: StageName[] = [];
    const pinnedAppIndices = new Set<number>();

    if (bp.orgIndex === 1) {
      allStagesList.push("APPLIED", "SCREENING", ...interleavedNonPinnedStages);
      pinnedAppIndices.add(0);
      pinnedAppIndices.add(1);
    } else {
      allStagesList.push(...interleavedNonPinnedStages);
    }

    if (allStagesList.length !== totalAppsExpected) {
      throw new Error(
        `[${bp.slug}] App count mismatch: ${allStagesList.length} stages vs ${totalAppsExpected} jobs`,
      );
    }

    const exactInterviewCounts = buildExactInterviewCounts(
      allStagesList,
      bp.totalInterviews,
      pinnedAppIndices,
    );

    const orgCandidateCount = jobCountsList.length;
    const orgCandidatePool: SeedCandidateTemplate[] =
      buildCandidatePoolForLocale(orgLocale, orgCandidateCount);
    const candidatesToInsert: Array<
      Prisma.CandidateCreateManyInput & {
        id: string;
        displayName: string;
        createdAt: Date;
      }
    > = [];
    const storedFilesToInsert: Prisma.StoredFileCreateManyInput[] = [];
    const applicationsToInsert: Array<
      Prisma.ApplicationCreateManyInput & { id: string; createdAt: Date }
    > = [];
    const candidateNotesToInsert: Prisma.CandidateNoteCreateManyInput[] = [];
    const candidateDocsToInsert: Prisma.CandidateDocumentCreateManyInput[] = [];
    const applicationNotesToInsert: Prisma.ApplicationNoteCreateManyInput[] =
      [];
    const aiEvalsToInsert: Prisma.ApplicationAiEvaluationCreateManyInput[] = [];
    const interviewsToInsert: Array<
      Prisma.InterviewCreateManyInput & { id: string }
    > = [];
    const cvTemplates: Array<{
      candidateId: string;
      storedFileId: string;
      fileName: string;
      cvInput: CandidateCvTemplateInput;
    }> = [];
    const aiScenarioSummaryLines: string[] = [];

    const jobStageOrderCounter: Record<string, number> = {};
    const plannedApps: PlannedApp[] = [];
    let duplicatePhoneAnchor: string | null = null;

    for (let cIdx = 0; cIdx < orgCandidateCount; cIdx++) {
      const isKanbanE2E = bp.orgIndex === 1 && cIdx === 0;
      const isTestApplicantE2E = bp.orgIndex === 1 && cIdx === 1;

      const template = orgCandidatePool[cIdx];
      const candidateId = isKanbanE2E
        ? DEMO1_KANBAN_CANDIDATE_ID
        : isTestApplicantE2E
          ? DEMO1_TEST_CANDIDATE_ID
          : detUuid(UUID_NS.CANDIDATE, bp.orgIndex, cIdx + 1);
      const storedFileId = isKanbanE2E
        ? DEMO1_KANBAN_STORED_FILE_ID
        : isTestApplicantE2E
          ? DEMO1_TEST_STORED_FILE_ID
          : detUuid(UUID_NS.STORED_FILE, bp.orgIndex, cIdx + 1);

      const fullName = isKanbanE2E
        ? "Trần Minh Khang"
        : isTestApplicantE2E
          ? "Nguyễn Hoàng Nam"
          : template.name;
      const firstName = isKanbanE2E
        ? "Minh Khang"
        : isTestApplicantE2E
          ? "Hoàng Nam"
          : template.firstName;
      const lastName = isKanbanE2E
        ? "Trần"
        : isTestApplicantE2E
          ? "Nguyễn"
          : template.lastName;
      const email = isKanbanE2E
        ? "kanban-candidate@tun.io.vn"
        : isTestApplicantE2E
          ? "test-applicant@tun.io.vn"
          : template.email;
      // Record phone of candidate #2 and intentionally reuse it on candidate #12
      // to exercise the WARNING PHONE duplicate detection banner without violating unique email.
      const basePhone = isKanbanE2E
        ? "0908765432"
        : isTestApplicantE2E
          ? "0901234567"
          : template.phone;
      if (cIdx === 2) {
        duplicatePhoneAnchor = basePhone;
      }
      const phone =
        cIdx === 12 && duplicatePhoneAnchor ? duplicatePhoneAnchor : basePhone;
      const gender =
        isKanbanE2E || isTestApplicantE2E
          ? "MALE"
          : cIdx % 11 === 4
            ? "OTHER"
            : template.gender;
      const displayName = formatUserDisplayName(
        { firstName, lastName },
        bp.nameDisplayOrder,
      );
      const dateOfBirth = isKanbanE2E
        ? new Date("1996-08-20T00:00:00Z")
        : isTestApplicantE2E
          ? new Date("1995-05-15T00:00:00Z")
          : template.dateOfBirth;

      const asciiBase = fullName
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[đĐ]/g, "d")
        .replace(/[^a-zA-Z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "");
      const fileName = isKanbanE2E
        ? "sample-resume-kanban.pdf"
        : isTestApplicantE2E
          ? "sample-resume-test-applicant.pdf"
          : `CV_${asciiBase || "Candidate"}_${(cIdx + 1).toString().padStart(2, "0")}.pdf`;

      const daysAgo = isKanbanE2E
        ? 4
        : isTestApplicantE2E
          ? 9
          : cIdx % 14 === 0
            ? 0
            : 1 + ((cIdx * 3) % 58);
      const candidateCreatedAt =
        daysAgo === 0
          ? seedClock.hoursAgo(2 + (cIdx % 5))
          : seedClock.daysAgo(daysAgo);

      const scenario: AiTestScenarioKind | null =
        resolveAiTestScenarioForCandidate(bp.orgIndex, cIdx);
      const jobCount = Math.min(
        jobCountsList[cIdx],
        eligibleAppJobIndices.length,
      );
      const selectedJobIndices: number[] = [];
      if (isKanbanE2E || isTestApplicantE2E) {
        selectedJobIndices.push(1); // Senior Backend Engineer (PUBLISHED)
      } else {
        if (
          ((bp.orgIndex === 1 && cIdx >= 2 && cIdx <= 5) ||
            (bp.orgIndex === 2 && cIdx >= 0 && cIdx <= 3)) &&
          jobCount > 0
        ) {
          selectedJobIndices.push(0); // Senior Full-Stack Engineer (PUBLISHED)
        } else if (
          ((bp.orgIndex === 1 && cIdx >= 6 && cIdx <= 9) ||
            (bp.orgIndex === 2 && cIdx >= 4 && cIdx <= 7)) &&
          jobCount > 0
        ) {
          selectedJobIndices.push(1); // Senior Backend Engineer (PUBLISHED)
        }
        // Strictly select only PUBLISHED or CLOSED jobs (0 applications on DRAFT/ARCHIVED!)
        for (let k = selectedJobIndices.length; k < jobCount; k++) {
          const pickedPos =
            (cIdx * 5 + k * 3 + bp.orgIndex) % eligibleAppJobIndices.length;
          let picked = eligibleAppJobIndices[pickedPos];
          if (!selectedJobIndices.includes(picked)) {
            selectedJobIndices.push(picked);
          } else {
            let offset = 1;
            while (offset < eligibleAppJobIndices.length) {
              const alt =
                eligibleAppJobIndices[
                  (pickedPos + offset) % eligibleAppJobIndices.length
                ];
              if (!selectedJobIndices.includes(alt)) {
                picked = alt;
                selectedJobIndices.push(alt);
                break;
              }
              offset++;
            }
          }
        }
      }

      const primaryJobIdx = selectedJobIndices[0] ?? 0;
      const targetRole =
        selectedJobIndices.length > 0
          ? baseJobConfigs[primaryJobIdx % baseJobConfigs.length].title
          : copy.defaultTargetRole;

      const hasResumeFile = scenario !== "no_cv";
      if (hasResumeFile) {
        cvTemplates.push({
          candidateId,
          storedFileId,
          fileName,
          cvInput: buildTailoredCvTemplateInput({
            fullName,
            email,
            phone,
            gender,
            targetRole,
            primaryJobIndex: primaryJobIdx,
            candidateIdx: cIdx,
            scenario,
            locale: orgLocale,
          }),
        });
      }

      if (scenario) {
        aiScenarioSummaryLines.push(
          `  • [${scenario.toUpperCase()}] ${fullName} <${email}> → ${targetRole}`,
        );
      }

      candidatesToInsert.push({
        id: candidateId,
        organizationId: bp.id,
        firstName,
        lastName,
        displayName,
        gender,
        dateOfBirth: toInstant(dateOfBirth),
        email,
        phone,
        resumeUrl: hasResumeFile
          ? `/haihire-resumes/tenants/${bp.id}/resumes/${fileName}`
          : null,
        resumeFileName: hasResumeFile ? fileName : null,
        resumeFileSize: hasResumeFile ? 2400 : null,
        resumeMimeType: hasResumeFile ? "application/pdf" : null,
        resumeFileId: hasResumeFile ? storedFileId : null,
        createdAt: candidateCreatedAt,
        updatedAt: candidateCreatedAt,
      });

      const candNoteAuthor =
        isKanbanE2E || isTestApplicantE2E
          ? orgUsers[0]
          : noteAuthorPool[cIdx % noteAuthorPool.length];
      const isCandNoteEdited =
        !isKanbanE2E && !isTestApplicantE2E && cIdx % 5 === 1;
      const candNoteContent = isKanbanE2E
        ? copy.candidateNoteKanban
        : isTestApplicantE2E
          ? copy.candidateNoteTestApp
          : scenario
            ? copy.candidateNoteScenario(scenario.toUpperCase())
            : copy.candidateNoteDefault;
      candidateNotesToInsert.push({
        id: detUuid(UUID_NS.CANDIDATE_NOTE, bp.orgIndex, cIdx + 1),
        organizationId: bp.id,
        candidateId,
        authorId: candNoteAuthor.id,
        authorName: candNoteAuthor.displayName,
        authorRole: candNoteAuthor.role,
        content: isCandNoteEdited
          ? `${candNoteContent} (${orgLocale === "vi" ? "Đã cập nhật sau khi xác minh tham chiếu." : "Updated after reference check."})`
          : candNoteContent,
        isEdited: isCandNoteEdited,
        editHistory: isCandNoteEdited
          ? ([
              {
                content: candNoteContent,
                editedAt: candidateCreatedAt.toISOString(),
              },
            ] as unknown as Prisma.InputJsonValue)
          : Prisma.DbNull,
        createdAt: candidateCreatedAt,
        updatedAt: isCandNoteEdited
          ? seedClock.clampBetween(
              new Date(candidateCreatedAt.getTime() + 6 * HOUR_MS),
              candidateCreatedAt,
              seedClock.now(),
            )
          : candidateCreatedAt,
      });

      for (let j = 0; j < selectedJobIndices.length; j++) {
        const appIdx = plannedApps.length;
        const jobIdx = selectedJobIndices[j];
        const stage = allStagesList[appIdx] ?? "APPLIED";
        const appId = isKanbanE2E
          ? DEMO1_KANBAN_APP_ID
          : isTestApplicantE2E
            ? DEMO1_TEST_APP_ID
            : detUuid(UUID_NS.APPLICATION, bp.orgIndex, appIdx + 1);
        const jobCreatedAt =
          jobCreatedAtById.get(createdJobIds[jobIdx]) ?? seedClock.daysAgo(60);

        const appCreatedAt = isKanbanE2E
          ? seedClock.clampBetween(
              seedClock.daysAgo(4),
              jobCreatedAt,
              seedClock.hoursAgo(2),
            )
          : isTestApplicantE2E
            ? seedClock.clampBetween(
                seedClock.daysAgo(6),
                jobCreatedAt,
                seedClock.hoursAgo(2),
              )
            : seedClock.clampBetween(
                new Date(
                  candidateCreatedAt.getTime() +
                    (1 + ((cIdx + j * 7) % 18)) * HOUR_MS,
                ),
                jobCreatedAt,
                seedClock.hoursAgo(1),
              );

        plannedApps.push({
          id: appId,
          candidateIdx: cIdx,
          candidateId,
          jobIdx,
          jobId: createdJobIds[jobIdx],
          stage,
          isPinnedE2E: isKanbanE2E || isTestApplicantE2E,
          createdAt: appCreatedAt,
        });
      }
    }

    // Enforce strict invariant: hiredCount <= job.openings for EVERY job across both orgs
    const hiredCountByJob = new Map<string, number>();
    for (const pApp of plannedApps) {
      if (pApp.stage !== "HIRED") continue;
      const cap = jobOpeningsById.get(pApp.jobId) ?? 1;
      const current = hiredCountByJob.get(pApp.jobId) ?? 0;
      if (current < cap) {
        hiredCountByJob.set(pApp.jobId, current + 1);
      } else {
        pApp.stage = "REJECTED";
      }
    }

    // Generate PDFs & update file sizes before creating StoredFile + Candidate + Application
    const UPLOAD_BATCH = 40;
    const uploadedByCandidateId = new Map<
      string,
      { resumeUrl: string; sizeBytes: number; fileName: string }
    >();
    for (let b = 0; b < cvTemplates.length; b += UPLOAD_BATCH) {
      const chunk = cvTemplates.slice(b, b + UPLOAD_BATCH);
      const uploadedChunk = await Promise.all(
        chunk.map(async (tpl) => {
          const uploaded = await cvStorage.uploadCandidateCv(
            bp.id,
            tpl.fileName,
            tpl.cvInput,
          );
          storedFilesToInsert.push({
            id: tpl.storedFileId,
            organizationId: bp.id,
            objectKey: uploaded.objectKey,
            originalName: uploaded.fileName,
            mimeType: "application/pdf",
            sizeBytes: uploaded.sizeBytes,
            checksum: uploaded.checksum,
          });
          return [
            tpl.candidateId,
            {
              resumeUrl: uploaded.resumeUrl,
              sizeBytes: uploaded.sizeBytes,
              fileName: uploaded.fileName,
            },
          ] as const;
        }),
      );
      for (const [candId, meta] of uploadedChunk) {
        uploadedByCandidateId.set(candId, meta);
      }
    }

    for (const cand of candidatesToInsert) {
      const meta = uploadedByCandidateId.get(cand.id);
      if (meta) {
        cand.resumeUrl = meta.resumeUrl;
        cand.resumeFileName = meta.fileName;
        cand.resumeFileSize = meta.sizeBytes;
      }
    }

    // Seed CandidateDocument rows (Portfolio / Certificate / Reference Letter) on 12 active candidates per org
    const docTypes = ["Portfolio", "Certificate", "Reference Letter"] as const;
    for (let dIdx = 0; dIdx < Math.min(12, candidatesToInsert.length); dIdx++) {
      const cand = candidatesToInsert[dIdx];
      const docType = docTypes[dIdx % docTypes.length];
      const docFileId = detUuid(
        UUID_NS.STORED_FILE,
        bp.orgIndex,
        500 + dIdx + 1,
      );
      const docFileName = `${docType.replace(/\s+/g, "_")}_${bp.orgIndex}_${dIdx + 1}.pdf`;
      const uploadedDoc = await cvStorage.uploadAuxiliaryPdf(
        bp.id,
        "documents",
        docFileName,
        `${docType} - ${cand.displayName ?? cand.firstName}`,
        [
          `Supporting ${docType} document uploaded for ${cand.displayName ?? cand.firstName}.`,
        ],
      );
      storedFilesToInsert.push({
        id: docFileId,
        organizationId: bp.id,
        objectKey: uploadedDoc.objectKey,
        originalName: uploadedDoc.fileName,
        mimeType: "application/pdf",
        sizeBytes: uploadedDoc.sizeBytes,
        checksum: uploadedDoc.checksum,
      });
      candidateDocsToInsert.push({
        id: detUuid(UUID_NS.CANDIDATE_DOC, bp.orgIndex, dIdx + 1),
        candidateId: cand.id,
        organizationId: bp.id,
        name: uploadedDoc.fileName,
        url: uploadedDoc.resumeUrl,
        size: uploadedDoc.sizeBytes,
        mimeType: "application/pdf",
        type: docType,
        storedFileId: docFileId,
        createdAt: cand.createdAt,
        updatedAt: cand.createdAt,
      });
    }

    // Upload a reusable screening sample PDF per org for `file_upload` screening questions
    const sampleScreeningPdf = await cvStorage.uploadAuxiliaryPdf(
      bp.id,
      "screening-files",
      `System_Architecture_Sample_D${bp.orgIndex}.pdf`,
      "Architecture Diagram & Case Study",
      [
        "Sample supplementary PDF attached to a file_upload screening question.",
      ],
    );
    const screeningStoredFileId = detUuid(
      UUID_NS.STORED_FILE,
      bp.orgIndex,
      999,
    );
    storedFilesToInsert.push({
      id: screeningStoredFileId,
      organizationId: bp.id,
      objectKey: sampleScreeningPdf.objectKey,
      originalName: sampleScreeningPdf.fileName,
      mimeType: "application/pdf",
      sizeBytes: sampleScreeningPdf.sizeBytes,
      checksum: sampleScreeningPdf.checksum,
    });

    // Build Applications, ApplicationNotes, AI Evaluations & Interviews deterministically
    let interviewSeq = 0;
    const activeLinks = createdTrackingLinks.filter(
      (l) => l.isActive && l.token !== "lnk-x-fresh-zero",
    );
    const attributedAppDatesByLink = new Map<string, Date[]>();
    const REJECTION_REASONS =
      orgLocale === "vi"
        ? [
            "Kinh nghiệm chưa phù hợp với yêu cầu chuyên môn",
            "Mức lương kỳ vọng vượt quá ngân sách vị trí",
            "Ứng viên nhận offer từ công ty khác",
            "Chưa đạt yêu cầu ở vòng phỏng vấn kỹ thuật",
          ]
        : [
            "Skills and seniority do not match core requirements",
            "Compensation expectations exceed approved band",
            "Candidate accepted another offer",
            "Did not meet technical bar during interviews",
          ];
    const RECOMMENDATION_CYCLE = [
      "STRONG_YES",
      "YES",
      "NEUTRAL",
      "NO",
      "STRONG_NO",
    ] as const;

    for (let appIdx = 0; appIdx < plannedApps.length; appIdx++) {
      const pApp = plannedApps[appIdx];
      const stage = pApp.stage;
      const orderKey = `${pApp.jobId}_${stage}`;
      const isKanban = pApp.id === DEMO1_KANBAN_APP_ID;
      const isTestApp = pApp.id === DEMO1_TEST_APP_ID;

      let orderIndex: number;
      if (isKanban) {
        orderIndex = 0;
      } else if (isTestApp) {
        orderIndex = 1;
      } else {
        jobStageOrderCounter[orderKey] =
          (jobStageOrderCounter[orderKey] || 1) + 1;
        orderIndex = jobStageOrderCounter[orderKey];
      }

      const interviewCount = exactInterviewCounts[appIdx];
      let noteText = "";

      if (stage === "APPLIED" || stage === "SCREENING") {
        noteText = isKanban
          ? copy.appNoteKanban
          : isTestApp
            ? copy.appNoteTestApp
            : copy.appNoteApplied;
      } else if (stage === "INTERVIEW") {
        noteText =
          interviewCount === 0
            ? copy.appNoteInterviewPending
            : copy.appNoteInterviewActive;
      } else if (stage === "OFFER" || stage === "HIRED") {
        noteText = copy.appNoteOfferOrHired(interviewCount);
      } else if (stage === "REJECTED") {
        noteText =
          interviewCount === 0
            ? copy.appNoteRejectedScreen
            : copy.appNoteRejectedAfterInterview(interviewCount);
      }

      for (let r = 1; r <= interviewCount; r++) {
        interviewSeq++;
        const isCompleted = stage === "INTERVIEW" ? r < interviewCount : true;
        const intv = orgSlotManager.generateInterviewObject(
          r,
          interviewCount,
          isCompleted,
          bp.orgIndex * 1000 + appIdx,
          interviewerPool,
          orgLocale,
          copy,
        );
        // Causal ordering: interview createdAt >= application.createdAt and <= scheduledAt
        const ivCreatedAt = seedClock.clampBetween(
          new Date(
            Math.min(
              intv.scheduledAt.getTime() - HOUR_MS,
              pApp.createdAt.getTime() + 2 * HOUR_MS,
            ),
          ),
          pApp.createdAt,
          seedClock.now(),
        );
        const shouldEvaluate =
          isCompleted &&
          (stage === "OFFER" ||
            stage === "HIRED" ||
            (stage === "REJECTED" &&
              r === interviewCount &&
              interviewSeq % 2 === 0) ||
            (stage === "INTERVIEW" && interviewSeq % 3 === 0));
        const rec =
          stage === "OFFER" || stage === "HIRED"
            ? r % 2 === 1
              ? "STRONG_YES"
              : "YES"
            : stage === "REJECTED"
              ? interviewSeq % 4 === 0
                ? "STRONG_NO"
                : "NO"
              : RECOMMENDATION_CYCLE[
                  interviewSeq % RECOMMENDATION_CYCLE.length
                ];
        const rating =
          rec === "STRONG_YES"
            ? 5
            : rec === "YES"
              ? 4
              : rec === "NEUTRAL"
                ? 3
                : rec === "NO"
                  ? 2
                  : 1;
        const evalAt = seedClock.clampBetween(
          new Date(intv.scheduledAt.getTime() + 3 * HOUR_MS),
          ivCreatedAt,
          seedClock.now(),
        );
        const isScorecardEdited = shouldEvaluate && interviewSeq % 5 === 0;
        const scorecard = shouldEvaluate
          ? {
              overallRating: rating,
              recommendation: rec,
              technicalScore: Math.max(1, Math.min(5, rating)),
              communicationScore: Math.max(
                1,
                Math.min(5, rating === 1 ? 2 : rating),
              ),
              cultureScore: Math.max(
                1,
                Math.min(5, rating === 5 ? 5 : Math.min(5, rating + 1)),
              ),
              problemSolvingScore: Math.max(1, Math.min(5, rating)),
              feedback: copy.scorecardFeedback(r),
              evaluatedBy: intv.interviewer,
              evaluatedAt: evalAt.toISOString(),
              submittedById: intv.interviewerId,
              submittedByName: intv.interviewer,
              submittedAt: evalAt.toISOString(),
              updatedAt: evalAt.toISOString(),
              ...(isScorecardEdited
                ? {
                    editHistory: [
                      {
                        editedAt: new Date(
                          evalAt.getTime() - HOUR_MS,
                        ).toISOString(),
                        editedById: intv.interviewerId,
                        editedByName: intv.interviewer,
                        overallRating: Math.max(
                          1,
                          Math.min(5, rating === 5 ? 4 : rating + 1),
                        ),
                        recommendation:
                          rec === "STRONG_YES" ? "YES" : "NEUTRAL",
                        technicalScore: Math.max(
                          1,
                          Math.min(5, rating === 5 ? 4 : rating),
                        ),
                        communicationScore: 3,
                        cultureScore: 4,
                        problemSolvingScore: 3,
                        feedback:
                          orgLocale === "vi"
                            ? "Đánh giá ban đầu ngay sau buổi phỏng vấn."
                            : "Initial draft feedback right after the interview.",
                      },
                    ],
                  }
                : {}),
            }
          : Prisma.DbNull;

        interviewsToInsert.push({
          id: detUuid(UUID_NS.INTERVIEW, bp.orgIndex, interviewSeq),
          organizationId: bp.id,
          applicationId: pApp.id,
          scheduledAt: intv.scheduledAt,
          type: intv.type,
          format: intv.format,
          linkOrLocation: intv.linkOrLocation,
          locationMapUrl: intv.locationMapUrl,
          interviewerId: intv.interviewerId,
          interviewer: intv.interviewer,
          round: intv.round,
          scorecard,
          notes: intv.notes,
          createdAt: ivCreatedAt,
          updatedAt: shouldEvaluate ? evalAt : ivCreatedAt,
        });
      }

      const isAttributed =
        !pApp.isPinnedE2E &&
        (pApp.candidateIdx * 13 + pApp.jobIdx * 7) % 10 < 8;
      let trackingLinkId: string | null = null;
      let sourceChannel: SourcingChannel = SourcingChannel.DIRECT;
      let sourceDetails: string | null = null;
      let referrerDomain: string | null = null;
      let utmSource: string | null = null;
      let utmMedium: string | null = null;
      let utmCampaign: string | null = null;
      let utmTerm: string | null = null;
      let utmContent: string | null = null;

      if (isAttributed && activeLinks.length > 0) {
        const candidateLinks = activeLinks.filter(
          (l) => l.jobId === pApp.jobId || l.jobId === null,
        );
        const chosenLink =
          candidateLinks.length > 0
            ? candidateLinks[
                (pApp.candidateIdx + appIdx) % candidateLinks.length
              ]
            : activeLinks[(pApp.candidateIdx + appIdx) % activeLinks.length];
        trackingLinkId = chosenLink.id;
        sourceChannel = chosenLink.source;
        sourceDetails = chosenLink.customSource || chosenLink.name;
        referrerDomain = getDomainForChannel(chosenLink.source);
        utmSource = chosenLink.utmSource;
        utmMedium = chosenLink.utmMedium;
        utmCampaign = chosenLink.utmCampaign;
        utmTerm = chosenLink.utmTerm;
        utmContent = chosenLink.utmContent;

        const existingDates = attributedAppDatesByLink.get(chosenLink.id) ?? [];
        existingDates.push(pApp.createdAt);
        attributedAppDatesByLink.set(chosenLink.id, existingDates);
      } else if (!pApp.isPinnedE2E) {
        sourceDetails = copy.directSourceDetails;
        referrerDomain =
          (pApp.candidateIdx + pApp.jobIdx) % 2 === 0 ? "google.com" : null;
      }

      const fileMeta = uploadedByCandidateId.get(pApp.candidateId);
      const candRow = candidatesToInsert[pApp.candidateIdx];
      const jt = jobTemplatesById.get(pApp.jobId);
      const candScenario = resolveAiTestScenarioForCandidate(
        bp.orgIndex,
        pApp.candidateIdx,
      );
      const formSubmission = jt
        ? buildApplicationFormSubmissionSeed({
            candidateName: formatUserDisplayName(
              { firstName: candRow.firstName, lastName: candRow.lastName },
              bp.nameDisplayOrder,
            ),
            jobTitle: jt.title,
            formConfig: jt.applicationFormConfig,
            scenario: candScenario,
            candidateIdx: pApp.candidateIdx,
            locale: orgLocale,
          })
        : { coverLetter: null, screeningAnswers: [] };

      // Attach real PDF payload on `file_upload` screening questions
      const enrichedScreeningAnswers = formSubmission.screeningAnswers.map(
        (ans) =>
          ans.questionType === "file_upload" && appIdx % 2 === 0
            ? {
                ...ans,
                answer: {
                  url: sampleScreeningPdf.resumeUrl,
                  fileName: sampleScreeningPdf.fileName,
                  mimeType: "application/pdf",
                  size: sampleScreeningPdf.sizeBytes,
                },
              }
            : ans,
      );

      // Compute AI evaluation & matchScore (leave jobs 6 & 7 and some fresh APPLIED apps unscored)
      let evalDisposition: SeedAiEvalDisposition = "UNSCORED";
      if (jt && jt.scoringConfig.criteria.length > 0) {
        if (candScenario === "no_cv") evalDisposition = "NO_CV";
        else if (candScenario === "scanned") evalDisposition = "SCANNED";
        else if (candScenario === "truncated") evalDisposition = "TRUNCATED";
        else if (candScenario === "strong") evalDisposition = "STRONG";
        else if (candScenario === "good") evalDisposition = "MEDIUM";
        else if (candScenario === "junior" || candScenario === "mismatch")
          evalDisposition = "LOW";
        else if (appIdx % 31 === 13) evalDisposition = "STALE";
        else if (appIdx % 29 === 11) evalDisposition = "FAILED";
        else if (appIdx % 41 === 17) evalDisposition = "PENDING";
        else if (stage === "APPLIED" && appIdx % 3 === 0)
          evalDisposition = "UNSCORED";
        else if (stage === "HIRED" || stage === "OFFER")
          evalDisposition = "STRONG";
        else if (stage === "REJECTED")
          evalDisposition = appIdx % 2 === 0 ? "LOW" : "MEDIUM";
        else
          evalDisposition =
            appIdx % 3 === 0 ? "STRONG" : appIdx % 3 === 1 ? "MEDIUM" : "LOW";
      }
      // Guarantee at least 1 STALE evaluation on DEMO1_BACKEND_JOB_ID for immediate inspection
      if (isTestApp) {
        evalDisposition = "STALE";
      }

      const builtEval = jt
        ? buildApplicationAiEvaluation({
            id: detUuid(UUID_NS.AI_EVAL, bp.orgIndex, appIdx + 1),
            organizationId: bp.id,
            applicationId: pApp.id,
            jobTitle: jt.title,
            jobDescription: jt.description,
            experienceLevel: jt.experienceLevel,
            workplace: jt.workplace,
            scoringConfig: jt.scoringConfig,
            resumeUrl: fileMeta?.resumeUrl ?? null,
            resumeFileName: fileMeta?.fileName ?? null,
            coverLetter: formSubmission.coverLetter,
            screeningAnswers: enrichedScreeningAnswers,
            locale: orgLocale,
            disposition: evalDisposition,
            scoredAt: seedClock.clampBetween(
              new Date(pApp.createdAt.getTime() + 4 * HOUR_MS),
              pApp.createdAt,
              seedClock.now(),
            ),
            seedIndex: bp.orgIndex * 1000 + appIdx,
          })
        : null;

      if (builtEval) {
        aiEvalsToInsert.push(builtEval.evaluationRow);
      }

      const isRejected = stage === "REJECTED";
      const stageUpdatedAt =
        stage === "APPLIED"
          ? null
          : seedClock.clampBetween(
              new Date(pApp.createdAt.getTime() + 2 * DAY_MS),
              pApp.createdAt,
              seedClock.now(),
            );
      const rejectedAt = isRejected ? (stageUpdatedAt ?? pApp.createdAt) : null;
      const rejectionReason = isRejected
        ? REJECTION_REASONS[appIdx % REJECTION_REASONS.length]
        : null;
      const consentGiven = isAttributed;
      const consentAt = consentGiven ? pApp.createdAt : null;

      applicationsToInsert.push({
        id: pApp.id,
        organizationId: bp.id,
        candidateId: pApp.candidateId,
        jobId: pApp.jobId,
        stage,
        stageId: stageIdByJobAndCategory.get(`${pApp.jobId}:${stage}`) ?? null,
        matchScore: builtEval?.matchScore ?? null,
        resumeUrl: fileMeta?.resumeUrl ?? null,
        resumeFileName: fileMeta?.fileName ?? null,
        resumeFileSize: fileMeta?.sizeBytes ?? null,
        resumeMimeType: fileMeta ? "application/pdf" : null,
        resumeFileId: fileMeta ? (candRow.resumeFileId ?? null) : null,
        coverLetter: formSubmission.coverLetter,
        screeningAnswers:
          enrichedScreeningAnswers as unknown as Prisma.InputJsonValue,
        privacyConsentAcceptedAt: consentAt,
        privacyConsentVersion: consentGiven ? "2026-01" : null,
        talentPoolConsent: consentGiven && appIdx % 3 !== 0,
        rejectedAt,
        rejectionReason,
        orderIndex,
        trackingLinkId,
        sourceChannel,
        sourceDetails,
        referrerDomain,
        utmSource,
        utmMedium,
        utmCampaign,
        utmTerm,
        utmContent,
        createdAt: pApp.createdAt,
        updatedAt: stageUpdatedAt ?? pApp.createdAt,
      });

      const appNoteAuthor = pApp.isPinnedE2E
        ? orgUsers[0]
        : noteAuthorPool[appIdx % noteAuthorPool.length];
      const isAppNoteEdited = !pApp.isPinnedE2E && appIdx % 6 === 2;
      applicationNotesToInsert.push({
        id: detUuid(UUID_NS.APPLICATION_NOTE, bp.orgIndex, appIdx + 1),
        organizationId: bp.id,
        applicationId: pApp.id,
        authorId: appNoteAuthor.id,
        authorName: appNoteAuthor.displayName,
        authorRole: appNoteAuthor.role,
        content: isAppNoteEdited
          ? `${noteText} (${orgLocale === "vi" ? "Cập nhật sau buổi trao đổi nội bộ." : "Updated after internal debrief."})`
          : noteText,
        isEdited: isAppNoteEdited,
        editHistory: isAppNoteEdited
          ? ([
              {
                content: noteText,
                editedAt: pApp.createdAt.toISOString(),
              },
            ] as unknown as Prisma.InputJsonValue)
          : Prisma.DbNull,
        createdAt: pApp.createdAt,
        updatedAt: isAppNoteEdited
          ? seedClock.clampBetween(
              new Date(pApp.createdAt.getTime() + 5 * HOUR_MS),
              pApp.createdAt,
              seedClock.now(),
            )
          : pApp.createdAt,
      });
    }

    // Generate exact TrackingClick rows so clicksCount === COUNT(TrackingClick) and CVR <= 100%
    const USER_AGENTS = [
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15",
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) Mobile/15E148 Safari/604.1",
      "Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/131.0.0.0 Mobile Safari/537.36",
    ] as const;

    const clickCountByLinkId = new Map<string, number>();
    for (let li = 0; li < createdTrackingLinks.length; li++) {
      const link = createdTrackingLinks[li];
      if (link.token === "lnk-x-fresh-zero") {
        clickCountByLinkId.set(link.id, 0);
        continue;
      }
      const attrDates = attributedAppDatesByLink.get(link.id) ?? [];
      const exactClicks = Math.max(
        attrDates.length * 3 + 4,
        link.isActive ? 8 : 5,
      );
      clickCountByLinkId.set(link.id, exactClicks);
      const domain = getDomainForChannel(link.source);
      const maxSpanMs = Math.max(
        HOUR_MS,
        seedClock.anchorMs - link.createdAt.getTime(),
      );

      for (let c = 0; c < exactClicks; c++) {
        // Ensure at least the first attrDates.length clicks occur strictly BEFORE each attributed app
        const rawClickDate =
          c < attrDates.length
            ? seedClock.clampBetween(
                new Date(attrDates[c].getTime() - (2 + (c % 5)) * HOUR_MS),
                link.createdAt,
                attrDates[c],
              )
            : seedClock.clampBetween(
                new Date(
                  link.createdAt.getTime() +
                    Math.floor((((c * 17 + li * 5) % 997) / 997) * maxSpanMs),
                ),
                link.createdAt,
                seedClock.now(),
              );
        const includeReferrer = c % 5 !== 0;
        clicksToInsert.push({
          id: detUuid(UUID_NS.TRACKING_CLICK, bp.orgIndex, c + 1, li + 1),
          organizationId: bp.id,
          trackingLinkId: link.id,
          referrer: includeReferrer
            ? `https://${domain}/jobs/feed?ref=${link.token}`
            : null,
          referrerDomain: includeReferrer ? domain : null,
          ipHash: crypto
            .createHash("sha256")
            .update(`ip-${bp.orgIndex}-${li}-${c}-${link.token}`)
            .digest("hex")
            .slice(0, 16),
          userAgent: USER_AGENTS[(c + li) % USER_AGENTS.length],
          createdAt: rawClickDate,
        });
      }
    }

    // Add 3 soft-deleted (cancelled) interviews per org so interviewCancelled notifications & Trash reference real rows
    const cancelledInterviews: Array<
      Prisma.InterviewCreateManyInput & { id: string }
    > = [];
    for (let ci = 0; ci < 3; ci++) {
      const sampleApp =
        applicationsToInsert[(ci * 7 + 3) % applicationsToInsert.length];
      const ivOwner = interviewerPool[ci % interviewerPool.length];
      const deletedAt =
        ci === 0 ? seedClock.daysAgo(26) : seedClock.daysAgo(4 + ci * 2);
      const cancelledId = detUuid(UUID_NS.INTERVIEW, bp.orgIndex, 900 + ci + 1);
      cancelledInterviews.push({
        id: cancelledId,
        organizationId: bp.id,
        applicationId: sampleApp.id,
        scheduledAt: seedClock.daysFromNow(2 + ci),
        type:
          ci === 0 ? "HR_SCREENING" : ci === 1 ? "TECHNICAL" : "FINAL_ROUND",
        format: ci === 1 ? "ZOOM" : "MEET",
        linkOrLocation: `https://meet.google.com/cancelled-demo-${bp.orgIndex}-${ci}`,
        interviewerId: ivOwner.id,
        interviewer: ivOwner.displayName,
        round: 1,
        scorecard: Prisma.DbNull,
        notes:
          orgLocale === "vi"
            ? "Buổi phỏng vấn đã hủy theo yêu cầu của ứng viên."
            : "Interview cancelled per candidate request.",
        createdAt: seedClock.clampBetween(
          seedClock.daysAgo(28),
          sampleApp.createdAt,
          deletedAt,
        ),
        updatedAt: deletedAt,
        deletedAt,
        deletedById: ownerUser.id,
      });
    }

    await prisma.storedFile.createMany({ data: storedFilesToInsert });
    await prisma.candidate.createMany({ data: candidatesToInsert });
    await prisma.candidateDocument.createMany({ data: candidateDocsToInsert });
    await prisma.application.createMany({ data: applicationsToInsert });
    await prisma.applicationAiEvaluation.createMany({ data: aiEvalsToInsert });
    await prisma.applicationNote.createMany({ data: applicationNotesToInsert });
    await prisma.candidateNote.createMany({ data: candidateNotesToInsert });
    await prisma.interview.createMany({
      data: [...interviewsToInsert, ...cancelledInterviews],
    });
    await prisma.trackingClick.createMany({ data: clicksToInsert });

    // Backfill exact clicksCount on every TrackingLink
    for (const [linkId, count] of clickCountByLinkId.entries()) {
      await prisma.trackingLink.update({
        where: { id: linkId },
        data: { clicksCount: count },
      });
    }

    // Seed Trash Recovery items covering ALL 5 entity types (Job, Candidate, Application, Interview, TrackingLink)
    // including 1 expiring-soon item (26d ago = 4d remaining) and 1 parent-child blocked pair (Job + Application)!
    const trashJobId = detUuid(UUID_NS.TRASH, bp.orgIndex, 1);
    const trashCandId = detUuid(UUID_NS.TRASH, bp.orgIndex, 2);
    const trashBlockedAppId = detUuid(UUID_NS.TRASH, bp.orgIndex, 3);
    const trashLinkId = detUuid(UUID_NS.TRASH, bp.orgIndex, 4);

    await prisma.job.create({
      data: {
        id: trashJobId,
        organizationId: bp.id,
        title:
          orgLocale === "vi"
            ? "[Đã xóa] Chuyên viên Phân tích Dữ liệu (Cũ)"
            : "[Deleted] Legacy Data Analyst Role",
        department: "Data",
        location: locations[0],
        postalCode: bp.orgIndex === 1 ? "700000" : "94105",
        workplace: "HYBRID",
        type: "FULL_TIME",
        experienceLevel: "MID_LEVEL",
        openings: 1,
        description: "<p>Soft-deleted job for trash recovery testing.</p>",
        status: "CLOSED",
        createdById: ownerUser.id,
        createdAt: seedClock.daysAgo(45),
        updatedAt: seedClock.daysAgo(12),
        deletedAt: seedClock.daysAgo(12),
        deletedById: ownerUser.id,
      },
    });
    await prisma.candidate.create({
      data: {
        id: trashCandId,
        organizationId: bp.id,
        firstName: orgLocale === "vi" ? "Tâm" : "Jordan",
        lastName: orgLocale === "vi" ? "Lưu trữ" : "Archive",
        displayName: orgLocale === "vi" ? "Lưu trữ Tâm" : "Jordan Archive",
        gender: "OTHER",
        email: `archived-cand-d${bp.orgIndex}@tun.io.vn`,
        phone: bp.orgIndex === 1 ? "0909998877" : "+14155559988",
        createdAt: seedClock.daysAgo(50),
        updatedAt: seedClock.daysAgo(26),
        deletedAt: seedClock.daysAgo(26), // 4 days left — triggers expiring-soon red warning badge
        deletedById: ownerUser.id,
      },
    });
    await prisma.application.create({
      data: {
        id: trashBlockedAppId,
        organizationId: bp.id,
        candidateId: trashCandId,
        jobId: trashJobId,
        stage: "SCREENING",
        sourceChannel: SourcingChannel.DIRECT,
        createdAt: seedClock.daysAgo(30),
        updatedAt: seedClock.daysAgo(12),
        deletedAt: seedClock.daysAgo(12), // Blocked by deleted parent job!
        deletedById: ownerUser.id,
      },
    });
    await prisma.trackingLink.create({
      data: {
        id: trashLinkId,
        organizationId: bp.id,
        createdById: ownerUser.id,
        name:
          orgLocale === "vi"
            ? "[Đã xóa] Chiến dịch cũ Q1"
            : "[Deleted] Legacy Q1 Campaign",
        token: `deleted-q1-d${bp.orgIndex}`,
        source: SourcingChannel.LINKEDIN,
        clicksCount: 0,
        isActive: false,
        createdAt: seedClock.daysAgo(40),
        updatedAt: seedClock.daysAgo(26),
        deletedAt: seedClock.daysAgo(26), // 4 days left
        deletedById: ownerUser.id,
      },
    });

    // Seed Email Logs (SENT, SIMULATED, FAILED + 2 SYSTEM logs)
    const candById = new Map(candidatesToInsert.map((c) => [c.id, c]));
    const emailLogRefs: EmailLogSeedRef[] = applicationsToInsert
      .slice(0, 18)
      .map((a) => {
        const c = candById.get(a.candidateId);
        return {
          applicationId: a.id,
          candidateId: a.candidateId,
          candidateName: c?.displayName ?? c?.firstName ?? "Candidate",
          candidateEmail: c?.email ?? "candidate@tun.io.vn",
          jobTitle: jobTitleById.get(a.jobId) ?? "Role",
          createdAt: a.createdAt,
        };
      });
    const emailLogsData = buildEmailLogsSeed(
      bp.orgIndex,
      bp.id,
      bp.fromName,
      bp.fromEmail,
      orgLocale,
      emailTemplatesToInsert,
      emailLogRefs,
      seedClock,
      detUuid,
    );
    await prisma.emailLog.createMany({
      data: emailLogsData,
    });

    // Seed OrganizationAuditLog covering ALL 13 AUDIT_RESOURCES
    const sampleApp = applicationsToInsert[0];
    const sampleCand =
      candById.get(sampleApp.candidateId) ?? candidatesToInsert[0];
    await prisma.organizationAuditLog.createMany({
      data: buildOrgAuditLogsSeed(
        bp.orgIndex,
        bp.id,
        orgLocale,
        {
          id: ownerUser.id,
          name: ownerUser.displayName,
          email: ownerUser.email,
        },
        {
          id: secondaryAdmin.id,
          name: secondaryAdmin.displayName,
          email: secondaryAdmin.email,
        },
        {
          jobId: createdJobIds[0],
          jobTitle: jobTitleById.get(createdJobIds[0]) ?? "Job",
          candidateId: sampleCand.id,
          candidateName: sampleCand.displayName ?? sampleCand.firstName,
          appId: sampleApp.id,
          interviewId: interviewsToInsert[0]?.id ?? cancelledInterviews[0].id,
          linkId: createdTrackingLinks[0]?.id ?? trashLinkId,
        },
        seedClock,
        detUuid,
      ),
    });

    // 4. Seed Deterministic Notifications (all 4 kinds, metadata, RBAC-accurate, cancelled pointing to soft-deleted rows)
    const minMs = MINUTE_MS;
    const nowSlotAnchorMs = seedClock.anchorMs;
    const upcomingIvs = interviewsToInsert.filter(
      (iv) => new Date(iv.scheduledAt).getTime() > nowSlotAnchorMs,
    );
    const orderedIvs = [
      ...upcomingIvs,
      ...interviewsToInsert.filter(
        (iv) => new Date(iv.scheduledAt).getTime() <= nowSlotAnchorMs,
      ),
    ];
    const recentApps = [
      ...applicationsToInsert.filter(
        (a) => a.stage === "APPLIED" || a.stage === "SCREENING",
      ),
      ...applicationsToInsert,
    ];
    const appById = new Map(applicationsToInsert.map((a) => [a.id, a]));

    const KIND_CYCLE: readonly NotificationKind[] = [
      "applicationReceived",
      "interviewScheduled",
      "interviewChanged",
      "interviewCancelled",
    ];
    const MINUTES_STEPS = [
      5, 18, 42, 95, 180, 260, 420, 900, 1500, 2200, 3100, 4500, 5200, 6100,
      7200, 8400,
    ];

    const notificationsToInsert: Prisma.NotificationCreateManyInput[] = [];
    let notifSeq = 0;

    const buildNotifMetadata = (
      kind: NotificationKind,
      appId: string,
      iv?: (typeof interviewsToInsert)[number],
    ): Prisma.InputJsonValue => {
      const app = appById.get(appId);
      const cand = app ? candById.get(app.candidateId) : undefined;
      return {
        candidateName: cand?.displayName ?? cand?.firstName ?? "Candidate",
        jobTitle: app ? (jobTitleById.get(app.jobId) ?? "Role") : "Role",
        scheduledAt: iv ? new Date(iv.scheduledAt).toISOString() : null,
        round: iv?.round ?? null,
      } as unknown as Prisma.InputJsonValue;
    };

    const pushAdminInbox = (targetUserId: string) => {
      const { total, unread } = bp.adminNotifications;
      for (let i = 0; i < total; i++) {
        notifSeq++;
        const kind = KIND_CYCLE[i % KIND_CYCLE.length];
        const targetIv =
          kind === "interviewCancelled"
            ? cancelledInterviews[i % cancelledInterviews.length]
            : orderedIvs[(i * 2 + bp.orgIndex) % orderedIvs.length];
        const targetAppId =
          kind === "applicationReceived"
            ? recentApps[(i + bp.orgIndex) % recentApps.length].id
            : targetIv.applicationId;
        const resourceId =
          kind === "applicationReceived" ? targetAppId : targetIv.id;
        const createdAt = toInstant(
          new Date(nowSlotAnchorMs - MINUTES_STEPS[i] * minMs),
        );
        const isUnread = i < unread;
        const readAt = isUnread
          ? null
          : toInstant(new Date(createdAt.getTime() + 45 * minMs));

        notificationsToInsert.push({
          id: detUuid(UUID_NS.NOTIFICATION, bp.orgIndex, notifSeq),
          organizationId: bp.id,
          userId: targetUserId,
          kind,
          resourceId,
          metadata: buildNotifMetadata(
            kind,
            targetAppId,
            kind === "applicationReceived" ? undefined : targetIv,
          ),
          createdAt,
          readAt,
        });
      }
    };

    // Identical comprehensive 4-kind inbox for both Global Admin (`admin@tun.io.vn`) and Org Owner (`adminX@tun.io.vn`)
    pushAdminInbox(GLOBAL_ADMIN_ID);
    pushAdminInbox(bp.ownerId);

    // 12 deterministic notifications distributed across other members (INTERVIEWER strictly receives own interviews!)
    const otherMembers = orgUsers.filter(
      (u) =>
        u.id !== GLOBAL_ADMIN_ID && u.id !== bp.ownerId && u.role !== "MEMBER",
    );
    for (let m = 0; m < bp.otherMemberNotifications; m++) {
      notifSeq++;
      const target = otherMembers[m % otherMembers.length];
      const ownLiveIvs = orderedIvs.filter(
        (iv) => iv.interviewerId === target.id,
      );
      const ownCancelledIvs = cancelledInterviews.filter(
        (iv) => iv.interviewerId === target.id,
      );
      const allowedKinds: readonly NotificationKind[] =
        target.role === "INTERVIEWER"
          ? ownCancelledIvs.length > 0
            ? ["interviewScheduled", "interviewChanged", "interviewCancelled"]
            : ["interviewScheduled", "interviewChanged"]
          : KIND_CYCLE;
      const kind = allowedKinds[m % allowedKinds.length];
      const targetIv =
        kind === "interviewCancelled"
          ? target.role === "INTERVIEWER" && ownCancelledIvs.length > 0
            ? ownCancelledIvs[0]
            : cancelledInterviews[m % cancelledInterviews.length]
          : target.role === "INTERVIEWER" && ownLiveIvs.length > 0
            ? ownLiveIvs[m % ownLiveIvs.length]
            : orderedIvs[(m + 5) % orderedIvs.length];
      const targetAppId =
        kind === "applicationReceived"
          ? recentApps[(m + 3) % recentApps.length].id
          : targetIv.applicationId;
      const resourceId =
        kind === "applicationReceived" ? targetAppId : targetIv.id;
      const createdAt = toInstant(
        new Date(nowSlotAnchorMs - (30 + m * 120) * minMs),
      );
      notificationsToInsert.push({
        id: detUuid(UUID_NS.NOTIFICATION, bp.orgIndex, notifSeq),
        organizationId: bp.id,
        userId: target.id,
        kind,
        resourceId,
        metadata: buildNotifMetadata(
          kind,
          targetAppId,
          kind === "applicationReceived" ? undefined : targetIv,
        ),
        createdAt,
        readAt:
          m % 3 === 2
            ? toInstant(new Date(createdAt.getTime() + 20 * minMs))
            : null,
      });
    }

    await prisma.notification.createMany({ data: notificationsToInsert });

    if (aiScenarioSummaryLines.length > 0) {
      console.log(
        `\n🧪 AI Scoring Test Scenario Candidates in ${bp.name} [${orgLocale}]:`,
      );
      for (const line of aiScenarioSummaryLines) {
        console.log(line);
      }
    }

    // 5. Seed rich causal ActivityLog timeline covering 100% of applications and all 7 ActivityTypes
    const recruiterActor =
      orgUsers.find((u) => u.role === "RECRUITER") ?? orgUsers[0];
    const activityLogsToInsert: Prisma.ActivityLogCreateManyInput[] = [];
    let actSeq = 0;
    const isVi = orgLocale === "vi";

    // 5.1 APPLIED event for every active application
    for (let aIdx = 0; aIdx < applicationsToInsert.length; aIdx++) {
      const app = applicationsToInsert[aIdx];
      const appJobTitle = jobTitleById.get(app.jobId) ?? "";
      activityLogsToInsert.push({
        id: detUuid(UUID_NS.ACTIVITY_LOG, bp.orgIndex, ++actSeq),
        organizationId: bp.id,
        candidateId: app.candidateId,
        applicationId: app.id,
        type: "APPLIED",
        title: copy.activityAppliedTitle,
        description: copy.activityAppliedDescription(
          app.sourceChannel ?? SourcingChannel.DIRECT,
        ),
        actorId: null,
        actorName: copy.activityCareerSiteActor,
        actorRole: null,
        metadata: {
          sourceChannel: app.sourceChannel,
          jobTitle: appJobTitle,
        },
        createdAt: app.createdAt,
        updatedAt: app.createdAt,
      });

      // 5.2 STAGE_CHANGED event for every application beyond APPLIED
      if (app.stage && app.stage !== "APPLIED") {
        const appUpdated =
          app.updatedAt instanceof Date ? app.updatedAt : seedClock.now();
        const stageAt = seedClock.clampBetween(
          new Date(app.createdAt.getTime() + HOUR_MS),
          app.createdAt,
          appUpdated,
        );
        activityLogsToInsert.push({
          id: detUuid(UUID_NS.ACTIVITY_LOG, bp.orgIndex, ++actSeq),
          organizationId: bp.id,
          candidateId: app.candidateId,
          applicationId: app.id,
          type: "STAGE_CHANGED",
          title: isVi ? "Chuyển giai đoạn tuyển dụng" : "Stage Updated",
          description: isVi
            ? `Đã chuyển hồ sơ sang giai đoạn ${app.stage}.`
            : `Application moved to ${app.stage}.`,
          actorId: recruiterActor.id,
          actorName: recruiterActor.displayName,
          actorRole: recruiterActor.role,
          metadata: {
            fromStage: "APPLIED",
            toStage: app.stage,
            userName: recruiterActor.displayName,
            jobTitle: appJobTitle,
          },
          createdAt: stageAt,
          updatedAt: stageAt,
        });
      }

      // 5.3 NOTE_ADDED event for the first 60 applications (includes pinned E2E & AI scenarios)
      if (aIdx < 60) {
        const noteAt = seedClock.clampBetween(
          new Date(app.createdAt.getTime() + 2 * HOUR_MS),
          app.createdAt,
          seedClock.now(),
        );
        activityLogsToInsert.push({
          id: detUuid(UUID_NS.ACTIVITY_LOG, bp.orgIndex, ++actSeq),
          organizationId: bp.id,
          candidateId: app.candidateId,
          applicationId: app.id,
          type: "NOTE_ADDED",
          title: isVi ? "Đã thêm ghi chú nội bộ" : "Internal Note Added",
          description: isVi
            ? "Ghi nhận nhận xét sơ bộ sau khi rà soát CV."
            : "Recorded initial screening summary after CV review.",
          actorId: recruiterActor.id,
          actorName: recruiterActor.displayName,
          actorRole: recruiterActor.role,
          metadata: {
            applicationId: app.id,
            userName: recruiterActor.displayName,
          },
          createdAt: noteAt,
          updatedAt: noteAt,
        });
      }
    }

    // 5.4 EMAIL_SENT event for every organization email log linked to an application
    for (const log of emailLogsData) {
      if (
        log.scope !== "ORGANIZATION" ||
        !log.applicationId ||
        !log.candidateId
      ) {
        continue;
      }
      const sentAt = log.sentAt instanceof Date ? log.sentAt : seedClock.now();
      const clampedSentAt = seedClock.clampBetween(
        sentAt,
        appById.get(log.applicationId)?.createdAt ?? sentAt,
        seedClock.now(),
      );
      activityLogsToInsert.push({
        id: detUuid(UUID_NS.ACTIVITY_LOG, bp.orgIndex, ++actSeq),
        organizationId: bp.id,
        candidateId: log.candidateId,
        applicationId: log.applicationId,
        type: "EMAIL_SENT",
        title: isVi ? "Đã gửi email cho ứng viên" : "Email Sent to Candidate",
        description: log.subject,
        actorId: recruiterActor.id,
        actorName: recruiterActor.displayName,
        actorRole: recruiterActor.role,
        metadata: {
          templateType: log.templateType,
          status: log.status,
          subject: log.subject,
          recipientName: log.recipientName,
          recipientEmail: log.recipientEmail,
          userName: recruiterActor.displayName,
        },
        createdAt: clampedSentAt,
        updatedAt: clampedSentAt,
      });
    }

    // 5.5 INTERVIEW_SCHEDULED, INTERVIEW_UPDATED (every 5th upcoming), and SCORECARD_SUBMITTED
    let upcomingCounter = 0;
    for (const iv of interviewsToInsert) {
      const app = appById.get(iv.applicationId);
      if (!app) continue;
      const ivCreatedAt =
        iv.createdAt instanceof Date ? iv.createdAt : app.createdAt;
      const schedActAt = seedClock.clampBetween(
        ivCreatedAt,
        app.createdAt,
        seedClock.now(),
      );
      const scheduledAtIso = new Date(iv.scheduledAt).toISOString();
      activityLogsToInsert.push({
        id: detUuid(UUID_NS.ACTIVITY_LOG, bp.orgIndex, ++actSeq),
        organizationId: bp.id,
        candidateId: app.candidateId,
        applicationId: app.id,
        type: "INTERVIEW_SCHEDULED",
        title: copy.activityInterviewTitle(iv.round ?? 1),
        description: copy.activityInterviewDescription(
          iv.interviewer,
          iv.type ?? "TECHNICAL",
        ),
        actorId: recruiterActor.id,
        actorName: recruiterActor.displayName,
        actorRole: recruiterActor.role,
        metadata: {
          interviewId: iv.id,
          interviewerId: iv.interviewerId,
          interviewer: iv.interviewer,
          round: iv.round ?? 1,
          scheduledAt: scheduledAtIso,
          userName: recruiterActor.displayName,
        },
        createdAt: schedActAt,
        updatedAt: schedActAt,
      });

      const isUpcoming = new Date(iv.scheduledAt).getTime() > nowSlotAnchorMs;
      if (isUpcoming) {
        upcomingCounter++;
        if (upcomingCounter % 5 === 0) {
          const updAt = seedClock.clampBetween(
            new Date(schedActAt.getTime() + HOUR_MS),
            schedActAt,
            seedClock.now(),
          );
          activityLogsToInsert.push({
            id: detUuid(UUID_NS.ACTIVITY_LOG, bp.orgIndex, ++actSeq),
            organizationId: bp.id,
            candidateId: app.candidateId,
            applicationId: app.id,
            type: "INTERVIEW_UPDATED",
            title: isVi ? "Cập nhật lịch phỏng vấn" : "Interview Updated",
            description: isVi
              ? "Đã cập nhật link họp và người phỏng vấn."
              : "Updated meeting link and interviewer assignment.",
            actorId: recruiterActor.id,
            actorName: recruiterActor.displayName,
            actorRole: recruiterActor.role,
            metadata: {
              interviewId: iv.id,
              interviewer: iv.interviewer,
              round: iv.round ?? 1,
              scheduledAt: scheduledAtIso,
              format: iv.format,
              userName: recruiterActor.displayName,
            },
            createdAt: updAt,
            updatedAt: updAt,
          });
        }
      }

      if (iv.scorecard !== Prisma.DbNull && iv.scorecard !== null) {
        const evalAt =
          iv.updatedAt instanceof Date ? iv.updatedAt : seedClock.now();
        const scAt = seedClock.clampBetween(
          evalAt,
          schedActAt,
          seedClock.now(),
        );
        activityLogsToInsert.push({
          id: detUuid(UUID_NS.ACTIVITY_LOG, bp.orgIndex, ++actSeq),
          organizationId: bp.id,
          candidateId: app.candidateId,
          applicationId: app.id,
          type: "SCORECARD_SUBMITTED",
          title: isVi
            ? "Đã nộp phiếu đánh giá phỏng vấn"
            : "Scorecard Submitted",
          description: isVi
            ? `${iv.interviewer} đã hoàn tất đánh giá vòng ${iv.round ?? 1}.`
            : `${iv.interviewer} submitted feedback for round ${iv.round ?? 1}.`,
          actorId: iv.interviewerId ?? recruiterActor.id,
          actorName: iv.interviewer,
          actorRole: "INTERVIEWER",
          metadata: {
            interviewId: iv.id,
            round: iv.round ?? 1,
            interviewer: iv.interviewer,
            userName: iv.interviewer,
          },
          createdAt: scAt,
          updatedAt: scAt,
        });
      }
    }
    await prisma.activityLog.createMany({ data: activityLogsToInsert });

    const archivedJobCount = jobSpecs.filter(
      (s) => s.status === "ARCHIVED",
    ).length;
    const publishedJobCount = jobSpecs.filter(
      (s) => s.status === "PUBLISHED",
    ).length;
    const draftJobCount = jobSpecs.filter((s) => s.status === "DRAFT").length;
    const closedJobCount = jobSpecs.filter((s) => s.status === "CLOSED").length;
    summaryRows.push({
      slug: bp.slug,
      locale: orgLocale,
      emailTemplates: emailTemplatesToInsert.length,
      jobs: `${jobsToInsert.length} (${publishedJobCount}/${draftJobCount}/${closedJobCount}/${archivedJobCount})`,
      links: trackingLinksToInsert.length,
      clicks: clicksToInsert.length,
      candidates: candidatesToInsert.length,
      applications: applicationsToInsert.length,
      interviews: interviewsToInsert.length,
      notifications: notificationsToInsert.length,
    });

    console.log(
      `✅ ${bp.name} [${orgLocale}]: ${emailTemplatesToInsert.length} email templates, ${jobsToInsert.length} jobs (${publishedJobCount} pub / ${draftJobCount} draft / ${closedJobCount} closed / ${archivedJobCount} arch), ${trackingLinksToInsert.length} links (${clicksToInsert.length} clicks), ${candidatesToInsert.length} candidates (${candidateDocsToInsert.length} docs), ${applicationsToInsert.length} applications (${aiEvalsToInsert.length} AI evals), ${interviewsToInsert.length} interviews (+${cancelledInterviews.length} cancelled), ${notificationsToInsert.length} notifications, 13 audit logs, ${activityLogsToInsert.length} activity logs.`,
    );
  }

  console.log("\n==================================================");
  console.log("📊 FINAL DETERMINISTIC MULTI-ORG SEED SUMMARY");
  console.log("==================================================");
  console.log(
    `- Users seeded: ${ALL_SEED_USERS.length} (Global Admin ${DEMO_ACCOUNTS.ADMIN.email} + 2 Org Owners admin1..2@tun.io.vn + 10 VI & 10 EN team members, Password: ${DEMO_PASSWORD})`,
  );
  console.log(`- Organizations: 2 (demo-1 [vi], demo-2 [en])`);
  console.log(
    `- Memberships: ${membershipsData.length} (13 users × 2 orgs covering all 5 RBAC roles)`,
  );
  console.log(
    `- Default Email Delivery: ${
      env.NODE_ENV === "development"
        ? "SMTP 127.0.0.1:1025 (Mailpit -> http://localhost:8025)"
        : "SIMULATED"
    }`,
  );
  for (const row of summaryRows) {
    console.log(
      `  • ${row.slug} [${row.locale}]: ${row.emailTemplates} templates | ${row.jobs} jobs | ${row.links} links / ${row.clicks} clicks | ${row.candidates} cands | ${row.applications} apps | ${row.interviews} ivs | ${row.notifications} notifs`,
    );
  }
  console.log("==================================================");
}

export function seed(): Promise<void> {
  pendingSeed ??= runSeed().catch((error: unknown) => {
    pendingSeed = undefined;
    throw error;
  });
  return pendingSeed;
}

if (process.argv[1] && process.argv[1].includes("seed")) {
  seed()
    .then(() => {
      console.log("🎉 Seed finished successfully!");
      process.exit(0);
    })
    .catch((err) => {
      console.error("❌ Seed failed:", err);
      process.exit(1);
    });
}
