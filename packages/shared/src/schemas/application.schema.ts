import { z } from "zod";
import { ApplicationStage } from "../applications";
import {
  APPLICATION_NOTES_MAX_LENGTH,
  CANDIDATE_DISPLAY_NAME_MAX_LENGTH,
  COVER_LETTER_MAX_LENGTH,
  EMAIL_MAX_LENGTH,
  REJECTION_REASON_MAX_LENGTH,
  USER_NAME_MAX_LENGTH,
} from "../constants";
import { candidatePhoneSchema } from "./candidate.schema";
import { emptyToUndefined } from "./common.schema";

const coerceBooleanFromFormData = (val: unknown): unknown => {
  if (val === undefined || val === null) return undefined;
  if (typeof val === "boolean") return val;
  if (typeof val === "string") {
    const normalized = val.trim().toLowerCase();
    if (normalized === "true" || normalized === "1") return true;
    if (normalized === "false" || normalized === "0" || normalized === "") {
      return false;
    }
  }
  return val;
};

const optionalBooleanFromFormData = z.preprocess(
  coerceBooleanFromFormData,
  z.boolean().optional(),
);

export const createApplicationSchema = z
  .object({
    jobId: z.string().min(1, "Job ID is required"),
    candidateId: z.string().optional(),
    firstName: z.string().max(USER_NAME_MAX_LENGTH).optional(),
    lastName: z.string().max(USER_NAME_MAX_LENGTH).optional(),
    displayName: z
      .string()
      .max(CANDIDATE_DISPLAY_NAME_MAX_LENGTH)
      .nullable()
      .optional(),
    email: z
      .string()
      .max(EMAIL_MAX_LENGTH)
      .email("Invalid email address")
      .optional(),
    candidateEmail: z
      .string()
      .max(EMAIL_MAX_LENGTH)
      .email("Invalid candidate email address")
      .optional(),
    phone: candidatePhoneSchema.optional(),
    candidatePhone: candidatePhoneSchema.optional(),
    stage: z.nativeEnum(ApplicationStage).optional(),
    notes: z.string().max(APPLICATION_NOTES_MAX_LENGTH).optional(),
    coverLetter: z.string().max(COVER_LETTER_MAX_LENGTH).optional(),
    screeningAnswers: z.string().optional(),
    resumeUrl: z.string().optional(),
    resumeFileName: z.string().optional(),
    ref: z.string().optional(),
    referrer: z.string().optional(),
    sourceChannel: z.string().optional(),
    utmCampaign: z.string().optional(),
    trackingToken: z.string().optional(),
  })
  .refine(
    (data) => {
      if (data.candidateId) return true;
      const hasName = Boolean(data.firstName?.trim() && data.lastName?.trim());
      const hasEmail = Boolean(data.candidateEmail || data.email);
      return hasName && hasEmail;
    },
    {
      message:
        "Either candidateId or both firstName/lastName and candidateEmail (or email) are required",
      path: ["candidateEmail"],
    },
  );

export type CreateApplicationSchema = z.infer<typeof createApplicationSchema>;

export const publicApplySchema = z
  .object({
    jobId: z.string().uuid("Job ID must be a valid UUID"),
    candidateId: z
      .string()
      .uuid("Candidate ID must be a valid UUID")
      .optional(),
    firstName: z.string().max(USER_NAME_MAX_LENGTH).optional(),
    lastName: z.string().max(USER_NAME_MAX_LENGTH).optional(),
    displayName: z
      .string()
      .max(CANDIDATE_DISPLAY_NAME_MAX_LENGTH)
      .nullable()
      .optional(),
    email: z
      .string()
      .max(EMAIL_MAX_LENGTH)
      .email("Invalid email address")
      .optional(),
    candidateEmail: z
      .string()
      .max(EMAIL_MAX_LENGTH)
      .email("Invalid candidate email address")
      .optional(),
    phone: candidatePhoneSchema.optional(),
    candidatePhone: candidatePhoneSchema.optional(),
    resumeUrl: z.string().optional(),
    resumeFileName: z.string().optional(),
    trackingToken: z.string().optional(),
    ref: z.string().optional(),
    referrer: z.string().optional(),
    sourceChannel: z.string().optional(),
    utmSource: z.string().optional(),
    utmMedium: z.string().optional(),
    utmCampaign: z.string().optional(),
    utmTerm: z.string().optional(),
    utmContent: z.string().optional(),
    notes: z.string().max(APPLICATION_NOTES_MAX_LENGTH).optional(),
    coverLetter: z.string().max(COVER_LETTER_MAX_LENGTH).optional(),
    screeningAnswers: z.string().optional(),
    privacyConsent: optionalBooleanFromFormData,
    talentPoolConsent: optionalBooleanFromFormData,
    captchaToken: z.preprocess(
      emptyToUndefined,
      z.string().trim().min(1).max(4096).optional(),
    ),
  })
  .superRefine((data, ctx) => {
    if (!data.candidateId) {
      if (!data.firstName || data.firstName.length === 0) {
        ctx.addIssue({
          code: "custom",
          message: "First name is required",
          path: ["firstName"],
        });
      }
      if (!data.lastName || data.lastName.length === 0) {
        ctx.addIssue({
          code: "custom",
          message: "Last name is required",
          path: ["lastName"],
        });
      }
    }
  });

export type PublicApplySchema = z.infer<typeof publicApplySchema>;

export const APPLICATION_SCORE_FILTERS = ["80", "60", "BELOW_60"] as const;
export type ApplicationScoreFilter = (typeof APPLICATION_SCORE_FILTERS)[number];

export const APPLICATION_SORT_FIELDS = [
  "candidate",
  "email",
  "job",
  "status",
  "score",
  "applied",
] as const;
export type ApplicationSortBy = (typeof APPLICATION_SORT_FIELDS)[number];

export const queryApplicationsSchema = z.object({
  organizationId: z.preprocess(emptyToUndefined, z.string().uuid().optional()),
  page: z.preprocess(
    emptyToUndefined,
    z.coerce.number().int().min(1).optional(),
  ),
  limit: z.preprocess(
    emptyToUndefined,
    z.coerce.number().int().min(1).optional(),
  ),
  search: z.string().optional(),
  jobId: z.preprocess(emptyToUndefined, z.string().uuid().optional()),
  stage: z.string().optional(),
  score: z.enum(APPLICATION_SCORE_FILTERS).optional(),
  sortBy: z.enum(APPLICATION_SORT_FIELDS).optional(),
  sortOrder: z.enum(["asc", "desc"]).optional(),
});

export type QueryApplicationsSchema = z.infer<typeof queryApplicationsSchema>;

export const updateApplicationStageSchema = z
  .object({
    stage: z.nativeEnum(ApplicationStage).optional(),
    stageId: z.string().uuid().optional(),
    orderIndex: z.coerce.number().optional(),
    version: z.coerce.number().optional(),
    rejectionReason: z.string().max(REJECTION_REASON_MAX_LENGTH).optional(),
    sendRejectionEmail: z.boolean().optional(),
    sendOfferEmail: z.boolean().optional(),
    emailTemplateId: z.string().optional(),
  })
  .refine((data) => Boolean(data.stageId || data.stage), {
    message: "Either stage or stageId is required",
    path: ["stage"],
  });

export type UpdateApplicationStageSchema = z.infer<
  typeof updateApplicationStageSchema
>;

export const updateApplicationCandidateSchema = z.object({
  firstName: z.string().max(USER_NAME_MAX_LENGTH).optional(),
  lastName: z.string().max(USER_NAME_MAX_LENGTH).optional(),
  displayName: z
    .string()
    .max(CANDIDATE_DISPLAY_NAME_MAX_LENGTH)
    .nullable()
    .optional(),
  candidateEmail: z.string().max(EMAIL_MAX_LENGTH).email().optional(),
  candidatePhone: candidatePhoneSchema.optional(),
  resumeUrl: z.string().optional(),
  resumeFileName: z.string().optional(),
});

export type UpdateApplicationCandidateSchema = z.infer<
  typeof updateApplicationCandidateSchema
>;
