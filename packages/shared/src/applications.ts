import type { Candidate } from "./candidates";
import type { Job } from "./jobs";
import type { Interview } from "./interviews";
import type { ScreeningAnswerItem } from "./application-form";
import type { AiScoreStatus, ApplicationAiEvaluation } from "./ai";
import type { TimeRangeFilter } from "./sourcing";

export const ApplicationStage = {
  APPLIED: "APPLIED",
  SCREENING: "SCREENING",
  INTERVIEW: "INTERVIEW",
  OFFER: "OFFER",
  HIRED: "HIRED",
  REJECTED: "REJECTED",
} as const;
export type ApplicationStage =
  (typeof ApplicationStage)[keyof typeof ApplicationStage];

export const APPLICATION_STAGES = [
  ApplicationStage.APPLIED,
  ApplicationStage.SCREENING,
  ApplicationStage.INTERVIEW,
  ApplicationStage.OFFER,
  ApplicationStage.HIRED,
  ApplicationStage.REJECTED,
] as const;

export const VALID_APPLICATION_STAGE_TRANSITIONS: Record<
  ApplicationStage,
  readonly ApplicationStage[]
> = {
  [ApplicationStage.APPLIED]: [
    ApplicationStage.SCREENING,
    ApplicationStage.INTERVIEW,
    ApplicationStage.REJECTED,
  ],
  [ApplicationStage.SCREENING]: [
    ApplicationStage.INTERVIEW,
    ApplicationStage.REJECTED,
  ],
  [ApplicationStage.INTERVIEW]: [
    ApplicationStage.OFFER,
    ApplicationStage.REJECTED,
  ],
  [ApplicationStage.OFFER]: [ApplicationStage.HIRED, ApplicationStage.REJECTED],
  [ApplicationStage.HIRED]: [],
  [ApplicationStage.REJECTED]: [
    ApplicationStage.APPLIED,
    ApplicationStage.SCREENING,
    ApplicationStage.INTERVIEW,
  ],
};

export interface Application {
  id: string;
  candidateId: string;
  jobId: string;
  candidate?: Candidate | null;
  candidateName: string;
  candidateEmail: string;
  candidatePhone?: string | null;
  stage: ApplicationStage;
  stageId?: string | null;
  rejectionReason?: string | null;
  rejectedAt?: string | null;
  resumeUrl: string;
  resumeFileName: string;
  resumeFileSize?: number | null;
  resumeMimeType?: string | null;
  coverLetter?: string | null;
  screeningAnswers?: ScreeningAnswerItem[] | null;
  applicationNotes?: ApplicationNote[];
  orderIndex: number;
  version?: number;
  matchScore?: number | null;
  aiScoreStatus?: AiScoreStatus | null;
  aiEvaluation?: ApplicationAiEvaluation | null;
  privacyConsentAcceptedAt?: string | null;
  privacyConsentVersion?: string | null;
  talentPoolConsent?: boolean;
  interviews?: Interview[];
  createdAt: string;
  updatedAt: string;
  job?: Pick<
    Job,
    "id" | "title" | "department" | "location" | "status" | "type"
  >;
}

export interface CreateApplicationInput {
  jobId: string;
  candidateId?: string;
  firstName?: string;
  lastName?: string;
  displayName?: string | null;
  candidateEmail?: string;
  candidatePhone?: string;
  notes?: string;
  resumeUrl?: string;
  resumeFileName?: string;
  resumeFile?: unknown;
}

export const NOTE_EDIT_HISTORY_MAX_ENTRIES = 20;

export interface NoteEditHistoryEntry {
  content: string;
  editedAt: string;
}

export function parseNoteEditHistory(raw: unknown): NoteEditHistoryEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (entry): entry is { content: string; editedAt: string } =>
        Boolean(entry) &&
        typeof entry === "object" &&
        typeof (entry as { content?: unknown }).content === "string" &&
        typeof (entry as { editedAt?: unknown }).editedAt === "string",
    )
    .map((entry) => ({
      content: entry.content,
      editedAt: entry.editedAt,
    }));
}

export interface ApplicationNote {
  id: string;
  organizationId: string;
  applicationId: string;
  authorId: string;
  authorName: string;
  authorRole: string;
  authorAvatarUrl?: string | null;
  content: string;
  isEdited: boolean;
  editHistory?: NoteEditHistoryEntry[] | null;
  createdAt: string;
  updatedAt: string;
}

export interface UpdateApplicationStageInput {
  stage: ApplicationStage;
  stageId?: string;
  orderIndex?: number;
  version?: number;
  rejectionReason?: string;
  sendRejectionEmail?: boolean;
  sendOfferEmail?: boolean;
  emailTemplateId?: string;
}

export interface ApplicationJobStats {
  total: number;
  byStage: Record<ApplicationStage, number>;
}

export interface ApplicationDailyTrendPoint {
  date: string;
  applications: number;
  interviews: number;
  hired: number;
}

export interface ApplicationPeriodComparison {
  timeRange: TimeRangeFilter;
  currentApplications: number;
  previousApplications: number;
  deltaPercent: number | null;
  currentHired: number;
  previousHired: number;
  avgTimeToHireDays: number | null;
}

export interface ApplicationStats {
  totalApplications: number;
  byStage: Record<ApplicationStage, number>;
  byJob: Record<string, ApplicationJobStats>;
  timeRange?: TimeRangeFilter;
  dailyTrend?: ApplicationDailyTrendPoint[];
  periodComparison?: ApplicationPeriodComparison;
}
