import { z } from "zod";
import type { AiProvider } from "./ai-providers";
import { screeningQuestionSchema } from "./application-form";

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
  id: z.string().trim().min(1).max(60),
  title: z.string().trim().min(1).max(160),
  category: z.enum(JOB_SCORING_CATEGORIES),
  description: z.string().trim().min(1).max(600),
  weight: z.number().int().min(0).max(100),
  maxScore: z.number().int().min(1).max(100).default(10),
  key: z
    .string()
    .trim()
    .min(1)
    .max(60)
    .regex(/^[a-z0-9_]+$/),
});

export type JobScoringCriterion = z.infer<typeof jobScoringCriterionSchema>;

export const jobScoringConfigSchema = z.object({
  criteria: z.array(jobScoringCriterionSchema).max(12).default([]),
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
  title: z.string().trim().min(1, "Job title is required").max(200),
  description: z
    .string()
    .trim()
    .min(1, "Job description is required")
    .max(15000),
  department: z.string().trim().max(120).optional(),
  experienceLevel: z.string().trim().max(60).optional(),
  workplace: z.string().trim().max(60).optional(),
  language: z.enum(["vi", "en"]).default("vi"),
  count: z.number().int().min(3).max(8).default(5),
  existingTitles: z.array(z.string().trim().max(200)).max(20).default([]),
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
  limit: z.number().int().min(1).max(20).default(20),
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
  displayName: z.string().trim().max(160).nullable().default(null),
  email: z.string().trim().email().max(254).nullable().default(null),
  phone: z.string().trim().max(40).nullable().default(null),
  gender: z.enum(["MALE", "FEMALE", "OTHER"]).nullable().default(null),
  dateOfBirth: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .default(null),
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
