import { z } from "zod";
import type { AiProvider } from "./ai-providers";
import { screeningQuestionSchema } from "./application-form";
import {
  AI_GENERATE_CRITERIA_MAX,
  AI_GENERATE_CRITERIA_MIN,
  AI_GENERATE_DEFAULT_COUNT,
  AI_GENERATE_DEPARTMENT_MAX_LENGTH,
  AI_GENERATE_DESCRIPTION_MAX_LENGTH,
  AI_GENERATE_META_MAX_LENGTH,
  AI_GENERATE_TITLE_MAX_LENGTH,
  AI_SCORING_CRITERION_DEFAULT_MAX_SCORE,
  AI_SCORING_CRITERION_DESC_MAX_LENGTH,
  AI_SCORING_CRITERION_KEY_MAX_LENGTH,
  AI_SCORING_CRITERION_MAX_SCORE_MAX,
  AI_SCORING_CRITERION_MAX_SCORE_MIN,
  AI_SCORING_CRITERION_TITLE_MAX_LENGTH,
  AI_SCORING_CRITERION_WEIGHT_MAX,
  AI_SCORING_CRITERION_WEIGHT_MIN,
  CANDIDATE_DISPLAY_NAME_MAX_LENGTH,
  DATE_ONLY_REGEX,
  EMAIL_MAX_LENGTH,
  MAX_BATCH_AI_SCORE_LIMIT,
  MAX_JOB_SCORING_CRITERIA,
} from "./constants";

export const AI_SCORE_STATUSES = [
  "PENDING",
  "PROCESSING",
  "COMPLETED",
  "FAILED",
] as const;

export type AiScoreStatus = (typeof AI_SCORE_STATUSES)[number];

export const AI_SCORE_WARNING_CODES = [
  "NO_CV",
  "CV_UNREADABLE_SCANNED",
  "CV_TRUNCATED",
] as const;

export type AiScoreWarningCode = (typeof AI_SCORE_WARNING_CODES)[number];

export const JOB_SCORING_CATEGORIES = [
  "Experience",
  "Technical",
  "Soft Skills",
  "Custom",
] as const;

export type JobScoringCategory = (typeof JOB_SCORING_CATEGORIES)[number];

export const jobScoringCriterionSchema = z.object({
  id: z.string().trim().min(1).max(AI_SCORING_CRITERION_KEY_MAX_LENGTH),
  title: z.string().trim().min(1).max(AI_SCORING_CRITERION_TITLE_MAX_LENGTH),
  category: z.enum(JOB_SCORING_CATEGORIES),
  description: z
    .string()
    .trim()
    .min(1)
    .max(AI_SCORING_CRITERION_DESC_MAX_LENGTH),
  weight: z
    .number()
    .int()
    .min(AI_SCORING_CRITERION_WEIGHT_MIN)
    .max(AI_SCORING_CRITERION_WEIGHT_MAX),
  maxScore: z
    .number()
    .int()
    .min(AI_SCORING_CRITERION_MAX_SCORE_MIN)
    .max(AI_SCORING_CRITERION_MAX_SCORE_MAX)
    .default(AI_SCORING_CRITERION_DEFAULT_MAX_SCORE),
  key: z
    .string()
    .trim()
    .min(1)
    .max(AI_SCORING_CRITERION_KEY_MAX_LENGTH)
    .regex(/^[a-z0-9_]+$/),
});

export type JobScoringCriterion = z.infer<typeof jobScoringCriterionSchema>;

export const jobScoringConfigSchema = z.object({
  criteria: z
    .array(jobScoringCriterionSchema)
    .max(MAX_JOB_SCORING_CRITERIA)
    .default([]),
  autoScore: z.boolean().default(false),
});

export type JobScoringConfig = z.infer<typeof jobScoringConfigSchema>;

export const DEFAULT_JOB_SCORING_CONFIG: JobScoringConfig = {
  criteria: [],
  autoScore: false,
};

export function normalizeJobScoringConfig(raw: unknown): JobScoringConfig {
  const parsed = jobScoringConfigSchema.safeParse(raw);
  if (parsed.success) {
    return parsed.data;
  }
  return { ...DEFAULT_JOB_SCORING_CONFIG, criteria: [] };
}

export const generateScoringCriteriaSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Job title is required")
    .max(AI_GENERATE_TITLE_MAX_LENGTH),
  description: z
    .string()
    .trim()
    .min(1, "Job description is required")
    .max(AI_GENERATE_DESCRIPTION_MAX_LENGTH),
  department: z
    .string()
    .trim()
    .max(AI_GENERATE_DEPARTMENT_MAX_LENGTH)
    .optional(),
  experienceLevel: z
    .string()
    .trim()
    .max(AI_GENERATE_META_MAX_LENGTH)
    .optional(),
  workplace: z.string().trim().max(AI_GENERATE_META_MAX_LENGTH).optional(),
  language: z.enum(["vi", "en"]).default("vi"),
  count: z
    .number()
    .int()
    .min(AI_GENERATE_CRITERIA_MIN)
    .max(AI_GENERATE_CRITERIA_MAX)
    .default(AI_GENERATE_DEFAULT_COUNT),
  existingTitles: z
    .array(z.string().trim().max(AI_GENERATE_TITLE_MAX_LENGTH))
    .max(20)
    .default([]),
});

export type GenerateScoringCriteriaInput = z.infer<
  typeof generateScoringCriteriaSchema
>;

export interface GenerateScoringCriteriaResponse {
  criteria: JobScoringCriterion[];
  provider: AiProvider;
  modelId: string;
}

export const aiScoreCriterionSchema = z.object({
  score: z.number().min(0).max(100),
  note: z.string().trim().min(1).max(400),
});

export const aiScoreBreakdownSchema = z.object({
  skills: aiScoreCriterionSchema,
  experience: aiScoreCriterionSchema,
  screening: aiScoreCriterionSchema,
  presentation: aiScoreCriterionSchema,
});

export const aiCriterionRawOutputSchema = z.object({
  key: z.string().trim().min(1).max(60),
  score: z.number().min(0).max(10),
  confidence: z.number().min(0).max(100),
  evidence: z.string().trim().min(1).max(1200),
  strengths: z.array(z.string().trim().min(1).max(400)).max(5).default([]),
  gaps: z.array(z.string().trim().min(1).max(400)).max(5).default([]),
});

export const aiScoreRawOutputSchema = z.object({
  criteria: z.array(aiCriterionRawOutputSchema).min(1).max(12),
  summary: z.string().trim().min(1).max(1500),
  suggestedQuestions: z
    .array(z.string().trim().min(1).max(400))
    .max(4)
    .default([]),
});

export interface AiCriterionEvaluation {
  key: string;
  title: string;
  category: JobScoringCategory;
  weight: number;
  normalizedWeight: number;
  score: number;
  maxScore: number;
  confidence: number;
  confidenceLevel: "high" | "medium" | "low";
  evidence: string;
  strengths: string[];
  gaps: string[];
}

export const batchAiScoreSchema = z.object({
  limit: z
    .number()
    .int()
    .min(1)
    .max(MAX_BATCH_AI_SCORE_LIMIT)
    .default(MAX_BATCH_AI_SCORE_LIMIT),
});

export type BatchAiScoreInput = z.infer<typeof batchAiScoreSchema>;
export type AiScoreCriterion = z.infer<typeof aiScoreCriterionSchema>;
export type AiScoreBreakdown = z.infer<typeof aiScoreBreakdownSchema>;
export type AiScoreRawOutput = z.infer<typeof aiScoreRawOutputSchema>;

export interface ApplicationAiEvaluation {
  id: string;
  applicationId: string;
  status: AiScoreStatus;
  overallScore: number | null;
  breakdown: AiScoreBreakdown | null;
  criteriaResults?: AiCriterionEvaluation[] | null;
  summary: string | null;
  strengths: string[] | null;
  gaps: string[] | null;
  suggestedQuestions: string[] | null;
  warningCode: AiScoreWarningCode | string | null;
  cvExtractedChars: number | null;
  provider: AiProvider | null;
  modelId: string | null;
  errorMessage: string | null;
  isStale?: boolean;
  scoredAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BatchAiScoreResponse {
  enqueued: number;
  skipped: number;
  applicationIds: string[];
}

export const parsedCandidateCvFieldsSchema = z.object({
  firstName: z.string().trim().max(120).nullable().default(null),
  lastName: z.string().trim().max(120).nullable().default(null),
  displayName: z
    .string()
    .trim()
    .max(CANDIDATE_DISPLAY_NAME_MAX_LENGTH)
    .nullable()
    .default(null),
  email: z
    .string()
    .trim()
    .email()
    .max(EMAIL_MAX_LENGTH)
    .nullable()
    .default(null),
  phone: z.string().trim().max(40).nullable().default(null),
  gender: z.enum(["MALE", "FEMALE", "OTHER"]).nullable().default(null),
  dateOfBirth: z.string().regex(DATE_ONLY_REGEX).nullable().default(null),
});

export type ParsedCandidateCvFields = z.infer<
  typeof parsedCandidateCvFieldsSchema
>;

export interface ParseCandidateCvResponse {
  fields: ParsedCandidateCvFields;
  extractedFieldCount: number;
  provider: AiProvider;
  modelId: string;
  usedPdfAttachment: boolean;
}

export { screeningQuestionSchema };
