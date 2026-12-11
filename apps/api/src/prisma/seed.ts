import crypto from "node:crypto";
import { env } from "../config/env";
import bcrypt from "bcryptjs";
import {
  EmailFlowKey as PrismaEmailFlowKey,
  EmailTemplateType as PrismaEmailTemplateType,
  PrismaClient,
  Prisma,
} from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from "../auth/constants.ts";
import { toInstant } from "../common/date.util.ts";
import {
  EMAIL_FLOW_DEFINITIONS,
  EMAIL_FLOW_KEYS,
  DEFAULT_TEMPLATES,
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
  SALARY_RANGES_BY_LOCALE,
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

const adapter = new PrismaPg({ connectionString: env.DATABASE_URL });
export const prisma = new PrismaClient({ adapter });

const defaultPasswordHash = bcrypt.hashSync(DEMO_PASSWORD, 10);
const FIXED_SEED_EPOCH_MS = Date.parse("2026-11-19T06:00:00.000Z");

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
  APPLICATION: "5001",
  APPLICATION_NOTE: "5002",
  INTERVIEW: "6001",
  NOTIFICATION: "7001",
  ACTIVITY_LOG: "8001",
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
    id: "00000000-0000-4000-8000-000000000101",
    email: "admin1@tun.io.vn",
    firstName: "Admin 1",
    lastName: "Demo",
    title: "Demo 1 Owner",
    rolesByOrg: { 1: "ADMIN", 2: "RECRUITER" },
  },
  {
    id: "00000000-0000-4000-8000-000000000102",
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
    ownerId: "00000000-0000-4000-8000-000000000101",
    defaultLanguage: "vi",
    timezone: "Asia/Ho_Chi_Minh",
    dateFormat: "DD/MM/YYYY",
    timeFormat: "24H",
    nameDisplayOrder: "LAST_FIRST",
    defaultCurrency: "VND",
    fromName: "Đội ngũ Tuyển dụng Demo 1",
    fromEmail: "careers-demo1@tun.io.vn",
    jobStatusCounts: { PUBLISHED: 8, DRAFT: 6, CLOSED: 6 },
    trackingLinkCount: 24,
    totalTrackingClickRows: 780,
    candidateJobCountDist: { 0: 14, 1: 46, 2: 24, 3: 18, 4: 10, 5: 5, 6: 3 },
    stageCounts: {
      APPLIED: 45,
      SCREENING: 39,
      INTERVIEW: 42,
      OFFER: 34,
      HIRED: 35,
      REJECTED: 36,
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
    ownerId: "00000000-0000-4000-8000-000000000102",
    defaultLanguage: "en",
    timezone: "UTC",
    dateFormat: "MM/DD/YYYY",
    timeFormat: "12H",
    nameDisplayOrder: "FIRST_LAST",
    defaultCurrency: "USD",
    fromName: "Demo 2 Recruitment Team",
    fromEmail: "careers-demo2@tun.io.vn",
    jobStatusCounts: { PUBLISHED: 7, DRAFT: 5, CLOSED: 4 },
    trackingLinkCount: 20,
    totalTrackingClickRows: 610,
    candidateJobCountDist: { 0: 10, 1: 35, 2: 18, 3: 13, 4: 8, 5: 4, 6: 2 },
    stageCounts: {
      APPLIED: 34,
      SCREENING: 29,
      INTERVIEW: 31,
      OFFER: 26,
      HIRED: 27,
      REJECTED: 27,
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
  private upcomingSlots: Array<{ date: string; time: string }> = [];
  private pastTier1Slots: Array<{ date: string; time: string }> = [];
  private pastTier2Slots: Array<{ date: string; time: string }> = [];
  private pastTier3Slots: Array<{ date: string; time: string }> = [];
  private fallbackCounter = 180;

  constructor() {
    this.initQueues();
  }

  private initQueues() {
    const now = new Date();

    // Upcoming slots: Day +1 onward (1200+ weekday slots)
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
    const slot = this.allocateSlot(round, totalRounds, isCompleted);

    const roundTypes = [
      "HR_SCREENING",
      "TECHNICAL",
      "CULTURE_FIT",
      "FINAL_ROUND",
    ] as const;
    const type = roundTypes[Math.min(round - 1, roundTypes.length - 1)];

    const formats = ["MEET", "ZOOM", "TEAMS", "OFFICE"] as const;
    const format = formats[(seedIndex + round) % formats.length];

    const assigned =
      interviewers[(seedIndex * 2 + round) % interviewers.length];

    const linkOrLocation =
      format === "OFFICE"
        ? copy.officeLocation
        : `https://meet.google.com/haihire-demo-${seedIndex}-${round}`;
    const locationMapUrl =
      format === "OFFICE" && (seedIndex + round) % 2 === 0
        ? copy.officeMapUrl
        : null;

    const tzSuffix = locale === "vi" ? "+07:00" : "Z";
    const scheduledAt = toInstant(
      new Date(`${slot.date}T${slot.time}:00${tzSuffix}`),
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
 * Deterministically assigns fixed statuses to N jobs matching exact statusCounts,
 * preserving critical E2E statuses at indices 1, 8, 13, 14.
 */
function buildDeterministicJobStatuses(
  counts: Record<JobStatusName, number>,
): JobStatusName[] {
  const total = counts.PUBLISHED + counts.DRAFT + counts.CLOSED;
  const result = new Array<JobStatusName>(total);
  const remaining = { ...counts };

  const pinStatus = (idx: number, status: JobStatusName) => {
    if (idx < total && remaining[status] > 0) {
      result[idx] = status;
      remaining[status]--;
    }
  };

  pinStatus(1, "PUBLISHED");
  pinStatus(8, "PUBLISHED");
  pinStatus(13, "CLOSED");
  pinStatus(14, "DRAFT");

  const rotation: JobStatusName[] = ["PUBLISHED", "DRAFT", "CLOSED"];
  let rotIdx = 0;
  for (let i = 0; i < total; i++) {
    if (result[i]) continue;
    for (let attempt = 0; attempt < 3; attempt++) {
      const candidateStatus = rotation[(rotIdx + attempt) % 3];
      if (remaining[candidateStatus] > 0) {
        result[i] = candidateStatus;
        remaining[candidateStatus]--;
        rotIdx = (rotIdx + attempt + 1) % 3;
        break;
      }
    }
  }
  return result;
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
 * Splits an exact integer total across weighted buckets deterministically.
 */
function allocateExactIntegers(
  total: number,
  weights: readonly number[],
): number[] {
  const weightSum = weights.reduce((a, b) => a + b, 0);
  if (weightSum === 0) return weights.map(() => 0);

  const exacts = weights.map((w) => (w * total) / weightSum);
  const alloc = exacts.map((v) => Math.floor(v));
  let remainder = total - alloc.reduce((a, b) => a + b, 0);

  const rankedIndices = exacts
    .map((v, idx) => ({ idx, frac: v - Math.floor(v) }))
    .sort((a, b) => b.frac - a.frac || a.idx - b.idx);

  let ptr = 0;
  while (remainder > 0 && rankedIndices.length > 0) {
    const target = rankedIndices[ptr % rankedIndices.length];
    if (weights[target.idx] > 0) {
      alloc[target.idx]++;
      remainder--;
    }
    ptr++;
  }
  return alloc;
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
  for (const u of ALL_SEED_USERS) {
    await prisma.user.upsert({
      where: { id: u.id },
      create: {
        id: u.id,
        email: u.email,
        firstName: u.firstName,
        lastName: u.lastName,
        password: defaultPasswordHash,
        createdAt: toInstant(new Date(FIXED_SEED_EPOCH_MS - 30 * 86400000)),
        updatedAt: toInstant(new Date(FIXED_SEED_EPOCH_MS)),
      },
      update: {
        email: u.email,
        firstName: u.firstName,
        lastName: u.lastName,
        password: defaultPasswordHash,
      },
    });
  }

  // 2.2 Seed the 2 organizations (demo-1 [vi] & demo-2 [en]) with synced localization settings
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
        createdAt: toInstant(new Date(FIXED_SEED_EPOCH_MS - 25 * 86400000)),
        updatedAt: toInstant(new Date(FIXED_SEED_EPOCH_MS)),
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
      },
    });
  }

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

  // 2.3 Seed 26 deterministic memberships (13 users per org) & NotificationPreferences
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
        createdAt: toInstant(new Date(FIXED_SEED_EPOCH_MS - 20 * 86400000)),
        updatedAt: toInstant(new Date(FIXED_SEED_EPOCH_MS)),
      });
      notifPrefsData.push({
        organizationId: bp.id,
        userId: u.id,
        applicationWebsite: true,
        interviewWebsite: true,
        applicationEmail: false,
        interviewEmail: false,
      });
    });
  }

  await prisma.organizationMember.createMany({ data: membershipsData });
  await prisma.notificationPreference.createMany({ data: notifPrefsData });

  const sharedSlotManager = new InterviewSlotManager();

  const WORKPLACES = ["ON_SITE", "HYBRID", "REMOTE", "FIELD"] as const;
  const JOB_TYPES = [
    "FULL_TIME",
    "PART_TIME",
    "CONTRACT",
    "TEMPORARY",
    "SEASONAL",
    "FREELANCE",
    "INTERNSHIP",
    "APPRENTICESHIP",
    "PER_DIEM",
    "VOLUNTEER",
  ] as const;
  const EXP_LEVELS = [
    "INTERN",
    "ENTRY_LEVEL",
    "JUNIOR",
    "MID_LEVEL",
    "SENIOR_LEVEL",
    "LEAD",
    "MANAGER",
    "DIRECTOR",
    "EXECUTIVE",
  ] as const;
  const OPENINGS_POOL = [1, 2, 3, 1, 5, 2, 1, 4] as const;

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
    const orgLocale = bp.defaultLanguage;
    const copy = SEED_COPY_BY_LOCALE[orgLocale];
    const baseJobConfigs = BASE_JOB_CONFIGS_BY_LOCALE[orgLocale];
    const locations = LOCATIONS_BY_LOCALE[orgLocale];
    const salaryRanges = SALARY_RANGES_BY_LOCALE[orgLocale];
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
        updatedAt: toInstant(new Date(FIXED_SEED_EPOCH_MS)),
      },
    });

    // Email templates (5 English system templates + 4 EmailFlowConfigs)
    const emailTemplatesToInsert: Prisma.EmailTemplateCreateManyInput[] =
      DEFAULT_TEMPLATES.map((def, idx) => ({
        id: detUuid(UUID_NS.EMAIL_TEMPLATE, bp.orgIndex, idx + 1),
        organizationId: bp.id,
        type: def.type as PrismaEmailTemplateType,
        name: def.name,
        subject: def.subject,
        body: def.body,
        enabled: true,
        isSystem: true,
        variables: def.variables as unknown as Prisma.InputJsonValue,
        createdAt: toInstant(
          new Date(FIXED_SEED_EPOCH_MS - 20 * 86400000 + idx * 60000),
        ),
        updatedAt: toInstant(new Date(FIXED_SEED_EPOCH_MS)),
      }));

    await prisma.emailTemplate.createMany({ data: emailTemplatesToInsert });

    const emailFlowsToInsert: Prisma.EmailFlowConfigCreateManyInput[] =
      EMAIL_FLOW_KEYS.map((flowKey, idx) => {
        const defaultType = EMAIL_FLOW_DEFINITIONS[flowKey].defaultTemplateType;
        const matchedSystemTemplate = emailTemplatesToInsert.find(
          (t) => t.isSystem && t.type === defaultType,
        );
        return {
          id: detUuid(UUID_NS.EMAIL_FLOW, bp.orgIndex, idx + 1),
          organizationId: bp.id,
          flowKey: flowKey as PrismaEmailFlowKey,
          templateId: matchedSystemTemplate?.id ?? null,
          enabled: false,
          createdAt: toInstant(new Date(FIXED_SEED_EPOCH_MS - 20 * 86400000)),
          updatedAt: toInstant(new Date(FIXED_SEED_EPOCH_MS)),
        };
      });

    await prisma.emailFlowConfig.createMany({ data: emailFlowsToInsert });

    // Audit Logs (4 deterministic entries per org)
    const ownerUser = orgUsers.find((u) => u.id === bp.ownerId) ?? orgUsers[0];
    const secondaryAdmin =
      orgUsers.find(
        (u) =>
          u.role === "ADMIN" && u.id !== bp.ownerId && u.id !== GLOBAL_ADMIN_ID,
      ) ?? orgUsers[0];
    await prisma.organizationAuditLog.createMany({
      data: [
        {
          id: detUuid(UUID_NS.AUDIT_LOG, bp.orgIndex, 1),
          organizationId: bp.id,
          actorId: GLOBAL_ADMIN_ID,
          action: "ORG_LOCALIZATION_UPDATED",
          resource: "ORGANIZATION",
          targetId: bp.id,
          targetLabel: bp.name,
          changes: [
            {
              field: "defaultLanguage",
              before: bp.defaultLanguage === "vi" ? "en" : "vi",
              after: bp.defaultLanguage,
            },
            {
              field: "timezone",
              before: bp.timezone === "UTC" ? "Asia/Ho_Chi_Minh" : "UTC",
              after: bp.timezone,
            },
            {
              field: "nameDisplayOrder",
              before:
                bp.nameDisplayOrder === "FIRST_LAST"
                  ? "LAST_FIRST"
                  : "FIRST_LAST",
              after: bp.nameDisplayOrder,
            },
            {
              field: "defaultCurrency",
              before: bp.defaultCurrency === "USD" ? "VND" : "USD",
              after: bp.defaultCurrency,
            },
          ] as unknown as Prisma.InputJsonValue,
          metadata: {
            defaultLanguage: bp.defaultLanguage,
            timezone: bp.timezone,
            dateFormat: bp.dateFormat,
            timeFormat: bp.timeFormat,
            nameDisplayOrder: bp.nameDisplayOrder,
            defaultCurrency: bp.defaultCurrency,
          },
          createdAt: toInstant(new Date(FIXED_SEED_EPOCH_MS - 6 * 86400000)),
        },
        {
          id: detUuid(UUID_NS.AUDIT_LOG, bp.orgIndex, 2),
          organizationId: bp.id,
          actorId: ownerUser.id,
          action: "MEMBER_ROLE_CHANGED",
          resource: "MEMBER",
          targetId: orgUsers[5].id,
          targetLabel: orgUsers[5].displayName,
          changes: [
            {
              field: "role",
              before: "INTERVIEWER",
              after: orgUsers[5].role,
            },
          ] as unknown as Prisma.InputJsonValue,
          metadata: {
            targetEmail: orgUsers[5].email,
            oldRole: "INTERVIEWER",
            newRole: orgUsers[5].role,
          },
          createdAt: toInstant(new Date(FIXED_SEED_EPOCH_MS - 4 * 86400000)),
        },
        {
          id: detUuid(UUID_NS.AUDIT_LOG, bp.orgIndex, 3),
          organizationId: bp.id,
          actorId: secondaryAdmin.id,
          action: "MEMBER_ROLE_CHANGED",
          resource: "MEMBER",
          targetId: orgUsers[6].id,
          targetLabel: orgUsers[6].displayName,
          changes: [
            {
              field: "role",
              before: "MEMBER",
              after: orgUsers[6].role,
            },
          ] as unknown as Prisma.InputJsonValue,
          metadata: {
            targetEmail: orgUsers[6].email,
            oldRole: "MEMBER",
            newRole: orgUsers[6].role,
          },
          createdAt: toInstant(new Date(FIXED_SEED_EPOCH_MS - 2 * 86400000)),
        },
        {
          id: detUuid(UUID_NS.AUDIT_LOG, bp.orgIndex, 4),
          organizationId: bp.id,
          actorId: ownerUser.id,
          action: "ROLE_PERMISSIONS_UPDATED",
          resource: "ROLE_PERMISSIONS",
          targetId: "INTERVIEWER",
          targetLabel: "INTERVIEWER",
          changes: [
            {
              field: "interview:submit_scorecard",
              before: false,
              after: true,
            },
          ] as unknown as Prisma.InputJsonValue,
          metadata: {
            role: "INTERVIEWER",
            changesCount: 1,
          },
          createdAt: toInstant(new Date(FIXED_SEED_EPOCH_MS - 1 * 86400000)),
        },
      ],
    });

    // 1. Seed Deterministic Jobs
    const jobStatuses = buildDeterministicJobStatuses(bp.jobStatusCounts);
    const createdJobIds: string[] = [];
    const jobsToInsert: Prisma.JobCreateManyInput[] = [];
    const jobTemplatesById = new Map<
      string,
      { title: string } & SeedJobBlueprintTemplates
    >();

    for (let i = 0; i < jobStatuses.length; i++) {
      const baseConfig = baseJobConfigs[i % baseJobConfigs.length];
      const jobTemplates = buildJobBlueprintTemplates(
        i,
        baseConfig.title,
        baseConfig.department,
        orgLocale,
      );
      const status = jobStatuses[i];
      const seedIdx = bp.orgIndex * 100 + i;
      const workplace = WORKPLACES[seedIdx % WORKPLACES.length];
      const location = locations[seedIdx % locations.length];
      const type = JOB_TYPES[(seedIdx + 1) % JOB_TYPES.length];
      const experienceLevel = EXP_LEVELS[(seedIdx + 2) % EXP_LEVELS.length];
      const salaryRange = salaryRanges[(seedIdx + 3) % salaryRanges.length];
      const openings = OPENINGS_POOL[(seedIdx + 4) % OPENINGS_POOL.length];
      const applicationDeadline =
        seedIdx % 4 === 0
          ? null
          : new Date(Date.UTC(2027, (seedIdx % 6) + 1, 10 + (seedIdx % 18)));
      const startDate =
        seedIdx % 3 === 0
          ? null
          : new Date(
              Date.UTC(2027, ((seedIdx + 1) % 6) + 2, 1 + (seedIdx % 15)),
            );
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

      const jobAgeDays = 5 + ((i * 3 + bp.orgIndex * 2) % 45);
      const jobCreatedAt = toInstant(
        new Date(FIXED_SEED_EPOCH_MS - jobAgeDays * 86400000),
      );
      const creatorId =
        bp.orgIndex === 1 && (i === 1 || i === 8)
          ? GLOBAL_ADMIN_ID
          : jobCreatorPool[i % jobCreatorPool.length].id;

      const jobCreatorIdx = i;
      const salaryParsed = parseSalaryRangeSeed(salaryRange);

      jobsToInsert.push({
        id: jobId,
        title: baseConfig.title,
        department: baseConfig.department,
        location,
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
        updatedAt: jobCreatedAt,
      });
      jobTemplatesById.set(jobId, {
        title: baseConfig.title,
        ...jobTemplates,
      });
      createdJobIds.push(jobId);
      void jobCreatorIdx;
    }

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
        });
        stageIdByJobAndCategory.set(`${jobId}:${stageDef.category}`, stageId);
      });
    });

    await prisma.job.createMany({ data: jobsToInsert });
    await prisma.pipelineStage.createMany({ data: pipelineStagesToInsert });

    // 2. Seed Deterministic Tracking Links & Exact Click Counts
    const selectedLinkTemplates = trackingLinkTemplates.slice(
      0,
      bp.trackingLinkCount,
    );
    const clickWeights = selectedLinkTemplates.map((l) => l.clicksCount);
    const exactClickRowCounts = allocateExactIntegers(
      bp.totalTrackingClickRows,
      clickWeights,
    );

    const createdTrackingLinks: Array<{
      id: string;
      name: string;
      source: SourcingChannel;
      customSource: string | null;
      jobId: string | null;
      utmSource: string | null;
      utmMedium: string | null;
      utmCampaign: string | null;
      utmTerm: string | null;
      utmContent: string | null;
      isActive: boolean;
    }> = [];
    const trackingLinksToInsert: Prisma.TrackingLinkCreateManyInput[] = [];
    const clicksToInsert: Prisma.TrackingClickCreateManyInput[] = [];

    for (let li = 0; li < selectedLinkTemplates.length; li++) {
      const item = selectedLinkTemplates[li];
      const linkId = detUuid(UUID_NS.TRACKING_LINK, bp.orgIndex, li + 1);
      const assignedJobId =
        item.jobIndex !== null && createdJobIds[item.jobIndex]
          ? createdJobIds[item.jobIndex]
          : null;
      const linkCreatedAt = toInstant(
        new Date(FIXED_SEED_EPOCH_MS - item.ageDays * 86400000),
      );
      const token =
        bp.orgIndex === 1 ? item.token : `${item.token}-d${bp.orgIndex}`;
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
        clicksCount: item.clicksCount,
        isActive: item.isActive,
        createdAt: linkCreatedAt,
        updatedAt: linkCreatedAt,
      });

      createdTrackingLinks.push({
        id: linkId,
        name: item.name,
        source: item.source,
        customSource: item.customSource ?? null,
        jobId: assignedJobId,
        utmSource: item.utmSource ?? null,
        utmMedium: item.utmMedium ?? null,
        utmCampaign: item.utmCampaign ?? null,
        utmTerm: item.utmTerm ?? null,
        utmContent: item.utmContent ?? null,
        isActive: item.isActive,
      });

      const sampleCount = exactClickRowCounts[li];
      const domain = getDomainForChannel(item.source);
      for (let c = 0; c < sampleCount; c++) {
        const clickOffsetMs = Math.floor(
          (((c * 17 + li * 5) % 997) / 997) * item.ageDays * 86400000,
        );
        const clickDate = toInstant(
          new Date(FIXED_SEED_EPOCH_MS - clickOffsetMs),
        );
        clicksToInsert.push({
          id: detUuid(UUID_NS.TRACKING_CLICK, bp.orgIndex, c + 1, li + 1),
          organizationId: bp.id,
          trackingLinkId: linkId,
          referrer: `https://${domain}/jobs/feed?ref=${token}`,
          referrerDomain: domain,
          ipHash: crypto
            .createHash("sha256")
            .update(`ip-${bp.orgIndex}-${li}-${c}-${token}`)
            .digest("hex")
            .slice(0, 16),
          userAgent:
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36",
          createdAt: clickDate,
        });
      }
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
      Prisma.CandidateCreateManyInput & { id: string }
    > = [];
    const storedFilesToInsert: Prisma.StoredFileCreateManyInput[] = [];
    const applicationsToInsert: Array<
      Prisma.ApplicationCreateManyInput & { id: string }
    > = [];
    const candidateNotesToInsert: Prisma.CandidateNoteCreateManyInput[] = [];
    const applicationNotesToInsert: Prisma.ApplicationNoteCreateManyInput[] =
      [];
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
      const phone = isKanbanE2E
        ? "0908765432"
        : isTestApplicantE2E
          ? "0901234567"
          : template.phone;
      const gender =
        isKanbanE2E || isTestApplicantE2E ? "MALE" : template.gender;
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
          : `CV_${candidateId.slice(0, 8)}_${asciiBase || "Candidate"}.pdf`;

      const daysAgo = isKanbanE2E
        ? 5
        : isTestApplicantE2E
          ? 10
          : 2 + ((cIdx * 3) % 58);
      const candidateCreatedAt = toInstant(
        new Date(FIXED_SEED_EPOCH_MS - daysAgo * 86400000),
      );

      const scenario: AiTestScenarioKind | null =
        resolveAiTestScenarioForCandidate(bp.orgIndex, cIdx);
      const jobCount = jobCountsList[cIdx];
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
        for (let k = selectedJobIndices.length; k < jobCount; k++) {
          const picked =
            (cIdx * 5 + k * 3 + bp.orgIndex) % createdJobIds.length;
          if (!selectedJobIndices.includes(picked)) {
            selectedJobIndices.push(picked);
          } else {
            let alt = (picked + 1) % createdJobIds.length;
            while (selectedJobIndices.includes(alt)) {
              alt = (alt + 1) % createdJobIds.length;
            }
            selectedJobIndices.push(alt);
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
      candidateNotesToInsert.push({
        id: detUuid(UUID_NS.CANDIDATE_NOTE, bp.orgIndex, cIdx + 1),
        organizationId: bp.id,
        candidateId,
        authorId: candNoteAuthor.id,
        authorName: candNoteAuthor.displayName,
        authorRole: candNoteAuthor.role,
        content: isKanbanE2E
          ? copy.candidateNoteKanban
          : isTestApplicantE2E
            ? copy.candidateNoteTestApp
            : scenario
              ? copy.candidateNoteScenario(scenario.toUpperCase())
              : copy.candidateNoteDefault,
        isEdited: false,
        createdAt: candidateCreatedAt,
        updatedAt: candidateCreatedAt,
      });

      for (let j = 0; j < selectedJobIndices.length; j++) {
        const appIdx = plannedApps.length;
        const jobIdx = selectedJobIndices[j];
        const stage = allStagesList[appIdx];
        const appId = isKanbanE2E
          ? DEMO1_KANBAN_APP_ID
          : isTestApplicantE2E
            ? DEMO1_TEST_APP_ID
            : detUuid(UUID_NS.APPLICATION, bp.orgIndex, appIdx + 1);

        const appCreatedAt = isKanbanE2E
          ? toInstant(new Date(FIXED_SEED_EPOCH_MS - 5 * 86400000))
          : isTestApplicantE2E
            ? toInstant(new Date(FIXED_SEED_EPOCH_MS - 6 * 86400000))
            : toInstant(
                new Date(
                  Math.min(
                    FIXED_SEED_EPOCH_MS - 1800000,
                    candidateCreatedAt.getTime() +
                      (1 + ((cIdx + j * 7) % 36)) * 3600000,
                  ),
                ),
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

    // Build Applications, ApplicationNotes, & Interviews deterministically
    let interviewSeq = 0;
    const activeLinks = createdTrackingLinks.filter((l) => l.isActive);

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
        const intv = sharedSlotManager.generateInterviewObject(
          r,
          interviewCount,
          isCompleted,
          bp.orgIndex * 1000 + appIdx,
          interviewerPool,
          orgLocale,
          copy,
        );
        const scorecard =
          stage === "OFFER" || stage === "HIRED"
            ? {
                overallRating: 5,
                recommendation: "STRONG_YES",
                feedback: copy.scorecardFeedback(r),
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
          createdAt: toInstant(new Date(FIXED_SEED_EPOCH_MS - 3 * 86400000)),
          updatedAt: toInstant(new Date(FIXED_SEED_EPOCH_MS)),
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

      applicationsToInsert.push({
        id: pApp.id,
        organizationId: bp.id,
        candidateId: pApp.candidateId,
        jobId: pApp.jobId,
        stage,
        stageId: stageIdByJobAndCategory.get(`${pApp.jobId}:${stage}`) ?? null,
        matchScore: null,
        resumeUrl: fileMeta?.resumeUrl ?? null,
        resumeFileName: fileMeta?.fileName ?? null,
        resumeFileSize: fileMeta?.sizeBytes ?? null,
        resumeMimeType: fileMeta ? "application/pdf" : null,
        resumeFileId: fileMeta ? (candRow.resumeFileId ?? null) : null,
        coverLetter: formSubmission.coverLetter,
        screeningAnswers:
          formSubmission.screeningAnswers as unknown as Prisma.InputJsonValue,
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
        updatedAt: pApp.createdAt,
      });

      const appNoteAuthor = pApp.isPinnedE2E
        ? orgUsers[0]
        : noteAuthorPool[appIdx % noteAuthorPool.length];
      applicationNotesToInsert.push({
        id: detUuid(UUID_NS.APPLICATION_NOTE, bp.orgIndex, appIdx + 1),
        organizationId: bp.id,
        applicationId: pApp.id,
        authorId: appNoteAuthor.id,
        authorName: appNoteAuthor.displayName,
        authorRole: appNoteAuthor.role,
        content: noteText,
        isEdited: false,
        createdAt: pApp.createdAt,
        updatedAt: pApp.createdAt,
      });
    }

    await prisma.storedFile.createMany({ data: storedFilesToInsert });
    await prisma.candidate.createMany({ data: candidatesToInsert });
    await prisma.application.createMany({ data: applicationsToInsert });
    await prisma.applicationNote.createMany({ data: applicationNotesToInsert });
    await prisma.candidateNote.createMany({ data: candidateNotesToInsert });
    await prisma.interview.createMany({ data: interviewsToInsert });
    await prisma.trackingClick.createMany({ data: clicksToInsert });

    // 4. Seed Deterministic Notifications (all 4 kinds) for Global Admin, Org Owner & Other Members
    const minMs = 60 * 1000;
    const nowSlotAnchorMs = Date.now();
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

    const pushAdminInbox = (targetUserId: string) => {
      const { total, unread } = bp.adminNotifications;
      for (let i = 0; i < total; i++) {
        notifSeq++;
        const kind = KIND_CYCLE[i % KIND_CYCLE.length];
        const resourceId =
          kind === "applicationReceived"
            ? recentApps[(i + bp.orgIndex) % recentApps.length].id
            : orderedIvs[(i * 2 + bp.orgIndex) % orderedIvs.length].id;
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
          createdAt,
          readAt,
        });
      }
    };

    // Identical comprehensive 4-kind inbox for both Global Admin (`admin@tun.io.vn`) and Org Owner (`adminX@tun.io.vn`)
    pushAdminInbox(GLOBAL_ADMIN_ID);
    pushAdminInbox(bp.ownerId);

    // 12 deterministic notifications distributed across other members in this org (scoped to their RBAC permissions)
    const otherMembers = orgUsers.filter(
      (u) =>
        u.id !== GLOBAL_ADMIN_ID && u.id !== bp.ownerId && u.role !== "MEMBER",
    );
    for (let m = 0; m < bp.otherMemberNotifications; m++) {
      notifSeq++;
      const target = otherMembers[m % otherMembers.length];
      const allowedKinds: readonly NotificationKind[] =
        target.role === "INTERVIEWER"
          ? ["interviewScheduled", "interviewChanged", "interviewCancelled"]
          : KIND_CYCLE;
      const kind = allowedKinds[m % allowedKinds.length];
      const resourceId =
        kind === "applicationReceived"
          ? recentApps[(m + 3) % recentApps.length].id
          : orderedIvs[(m + 5) % orderedIvs.length].id;
      const createdAt = toInstant(
        new Date(nowSlotAnchorMs - (30 + m * 120) * minMs),
      );
      notificationsToInsert.push({
        id: detUuid(UUID_NS.NOTIFICATION, bp.orgIndex, notifSeq),
        organizationId: bp.id,
        userId: target.id,
        kind,
        resourceId,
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

    // 5. Seed 10 deterministic ActivityLog entries per org
    const appById = new Map(applicationsToInsert.map((a) => [a.id, a]));
    const recruiterActor =
      orgUsers.find((u) => u.role === "RECRUITER") ?? orgUsers[0];
    const activityLogsToInsert: Prisma.ActivityLogCreateManyInput[] = [];

    for (let aIdx = 0; aIdx < 5; aIdx++) {
      const app = recentApps[aIdx];
      activityLogsToInsert.push({
        id: detUuid(UUID_NS.ACTIVITY_LOG, bp.orgIndex, aIdx + 1),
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
        metadata: { sourceChannel: app.sourceChannel },
        createdAt: app.createdAt,
        updatedAt: app.createdAt,
      });
    }
    for (let ivIdx = 0; ivIdx < 5; ivIdx++) {
      const iv = orderedIvs[ivIdx];
      const app = appById.get(iv.applicationId);
      if (!app) continue;
      activityLogsToInsert.push({
        id: detUuid(UUID_NS.ACTIVITY_LOG, bp.orgIndex, 6 + ivIdx),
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
        metadata: { interviewId: iv.id, interviewerId: iv.interviewerId },
        createdAt: toInstant(
          new Date(FIXED_SEED_EPOCH_MS - (ivIdx + 1) * 3 * 3600000),
        ),
        updatedAt: toInstant(
          new Date(FIXED_SEED_EPOCH_MS - (ivIdx + 1) * 3 * 3600000),
        ),
      });
    }
    await prisma.activityLog.createMany({ data: activityLogsToInsert });

    summaryRows.push({
      slug: bp.slug,
      locale: orgLocale,
      emailTemplates: emailTemplatesToInsert.length,
      jobs: `${jobsToInsert.length} (${bp.jobStatusCounts.PUBLISHED}/${bp.jobStatusCounts.DRAFT}/${bp.jobStatusCounts.CLOSED})`,
      links: trackingLinksToInsert.length,
      clicks: clicksToInsert.length,
      candidates: candidatesToInsert.length,
      applications: applicationsToInsert.length,
      interviews: interviewsToInsert.length,
      notifications: notificationsToInsert.length,
    });

    console.log(
      `✅ ${bp.name} [${orgLocale}]: ${emailTemplatesToInsert.length} email templates, ${jobsToInsert.length} jobs, ${trackingLinksToInsert.length} links (${clicksToInsert.length} clicks), ${candidatesToInsert.length} candidates, ${applicationsToInsert.length} applications, ${interviewsToInsert.length} interviews, ${notificationsToInsert.length} notifications, 4 audit logs, ${activityLogsToInsert.length} activity logs.`,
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
