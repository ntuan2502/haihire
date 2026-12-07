import { z } from "zod";
import { ApplicationStage } from "../applications";
import {
  jobApplicationFormConfigBaseSchema,
  jobApplicationFormConfigSchema,
} from "../application-form";
import { jobScoringConfigSchema } from "../ai";
import {
  DATE_ONLY_REGEX,
  JOB_DEPARTMENT_MAX_LENGTH,
  JOB_LOCATION_MAX_LENGTH,
  JOB_OPENINGS_MAX,
  JOB_OPENINGS_MIN,
  JOB_POSTAL_CODE_MAX_LENGTH,
  JOB_SALARY_CURRENCY_MAX_LENGTH,
  JOB_TITLE_MAX_LENGTH,
  PIPELINE_STAGE_COLOR_MAX_LENGTH,
  PIPELINE_STAGE_NAME_MAX_LENGTH,
} from "../constants";
import { SalaryPeriod } from "../salary";
import {
  JobType,
  JobStatus,
  WorkplaceType,
  ExperienceLevel,
  extractPlainTextFromHtml,
} from "../jobs";

export const createJobSchema = z.object({
  title: z.string().min(1, "Job title is required").max(JOB_TITLE_MAX_LENGTH),
  department: z
    .string()
    .min(1, "Department is required")
    .max(JOB_DEPARTMENT_MAX_LENGTH),
  location: z
    .string()
    .min(1, "Location is required")
    .max(JOB_LOCATION_MAX_LENGTH),
  postalCode: z.string().max(JOB_POSTAL_CODE_MAX_LENGTH).nullable().optional(),
  experienceLevel: z.nativeEnum(ExperienceLevel).nullable().optional(),
  workplace: z.nativeEnum(WorkplaceType).nullable().optional(),
  type: z.nativeEnum(JobType).optional(),
  description: z
    .string()
    .refine(
      (val) => extractPlainTextFromHtml(val).length > 0,
      "Job description is required",
    ),
  applicationDeadline: z
    .string()
    .regex(DATE_ONLY_REGEX, "Application deadline must be YYYY-MM-DD")
    .nullable()
    .optional(),
  startDate: z
    .string()
    .regex(DATE_ONLY_REGEX, "Start date must be YYYY-MM-DD")
    .nullable()
    .optional(),
  openings: z
    .number()
    .int()
    .min(JOB_OPENINGS_MIN)
    .max(JOB_OPENINGS_MAX)
    .optional(),
  salaryRange: z.string().nullable().optional(),
  salaryMin: z.number().int().min(0).nullable().optional(),
  salaryMax: z.number().int().min(0).nullable().optional(),
  salaryCurrency: z
    .string()
    .trim()
    .max(JOB_SALARY_CURRENCY_MAX_LENGTH)
    .nullable()
    .optional(),
  salaryPeriod: z.nativeEnum(SalaryPeriod).nullable().optional(),
  salaryNegotiable: z.boolean().optional(),
  status: z.nativeEnum(JobStatus).optional(),
  applicationFormConfig: jobApplicationFormConfigSchema.nullable().optional(),
  scoringConfig: jobScoringConfigSchema.nullable().optional(),
  organizationId: z.string().nullable().optional(),
  createdById: z.string().nullable().optional(),
});

export type CreateJobSchema = z.infer<typeof createJobSchema>;

export const updateJobSchema = createJobSchema.partial().extend({
  applicationFormConfig: jobApplicationFormConfigBaseSchema
    .nullable()
    .optional(),
});
export type UpdateJobSchema = z.infer<typeof updateJobSchema>;

export const pipelineStageInputSchema = z.object({
  id: z.string().uuid().optional(),
  name: z
    .string()
    .trim()
    .min(1, "Stage name is required")
    .max(PIPELINE_STAGE_NAME_MAX_LENGTH),
  category: z.nativeEnum(ApplicationStage),
  orderIndex: z.number().int().min(0),
  color: z
    .string()
    .trim()
    .max(PIPELINE_STAGE_COLOR_MAX_LENGTH)
    .nullable()
    .optional(),
  isTerminal: z.boolean().optional(),
});

export const upsertPipelineStagesSchema = z.object({
  stages: z
    .array(pipelineStageInputSchema)
    .min(1, "At least one pipeline stage is required"),
});

export type PipelineStageInputSchema = z.infer<typeof pipelineStageInputSchema>;
export type UpsertPipelineStagesSchema = z.infer<
  typeof upsertPipelineStagesSchema
>;
