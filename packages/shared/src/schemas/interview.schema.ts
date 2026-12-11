import { z } from "zod";
import {
  INTERVIEW_FEEDBACK_MAX_LENGTH,
  INTERVIEW_LOCATION_MAX_LENGTH,
  INTERVIEW_NOTES_MAX_LENGTH,
  INTERVIEW_RATING_MAX,
  INTERVIEW_RATING_MIN,
  INTERVIEW_ROUND_MAX,
  INTERVIEW_ROUND_MIN,
} from "../constants";
import {
  INTERVIEW_FORMATS,
  INTERVIEW_RECOMMENDATIONS,
  INTERVIEW_TYPES,
} from "../interviews";

export const interviewScorecardSchema = z.object({
  overallRating: z.number().min(INTERVIEW_RATING_MIN).max(INTERVIEW_RATING_MAX),
  recommendation: z.enum(INTERVIEW_RECOMMENDATIONS),
  technicalScore: z
    .number()
    .min(INTERVIEW_RATING_MIN)
    .max(INTERVIEW_RATING_MAX)
    .optional(),
  communicationScore: z
    .number()
    .min(INTERVIEW_RATING_MIN)
    .max(INTERVIEW_RATING_MAX)
    .optional(),
  cultureScore: z
    .number()
    .min(INTERVIEW_RATING_MIN)
    .max(INTERVIEW_RATING_MAX)
    .optional(),
  problemSolvingScore: z
    .number()
    .min(INTERVIEW_RATING_MIN)
    .max(INTERVIEW_RATING_MAX)
    .optional(),
  feedback: z.string().max(INTERVIEW_FEEDBACK_MAX_LENGTH).optional(),
  evaluatedBy: z.string().optional(),
  evaluatedAt: z.string().optional(),
});

const interviewScheduleSchema = z.object({
  applicationId: z.string().trim().min(1, "Application ID is required"),
  scheduledAt: z.string().datetime({ offset: true }),
  type: z.enum(INTERVIEW_TYPES),
  format: z.enum(INTERVIEW_FORMATS).optional(),
  linkOrLocation: z
    .string()
    .trim()
    .max(INTERVIEW_LOCATION_MAX_LENGTH)
    .optional(),
  locationMapUrl: z
    .string()
    .trim()
    .max(INTERVIEW_LOCATION_MAX_LENGTH)
    .refine(
      (val) => val === "" || /^https?:\/\//i.test(val),
      "Google Maps link must start with http:// or https://",
    )
    .nullable()
    .optional(),
  interviewer: z.string().trim().min(1, "Interviewer is required").optional(),
  interviewerId: z.string().trim().min(1).optional(),
  round: z
    .number()
    .int()
    .min(INTERVIEW_ROUND_MIN)
    .max(INTERVIEW_ROUND_MAX)
    .optional(),
  scorecard: z.union([interviewScorecardSchema, z.string()]).optional(),
  notes: z.string().max(INTERVIEW_NOTES_MAX_LENGTH).optional(),
  sendInvitationEmail: z.boolean().optional(),
  templateId: z.string().optional(),
});

export const createInterviewSchema = interviewScheduleSchema.refine(
  (value) => Boolean(value.interviewerId || value.interviewer),
  { message: "Interviewer is required", path: ["interviewerId"] },
);

export const updateInterviewSchema = interviewScheduleSchema
  .omit({ applicationId: true })
  .partial();

const scorecardJsonStringSchema = z
  .string()
  .min(1, "Scorecard is required")
  .superRefine((raw, ctx) => {
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      ctx.addIssue({
        code: "custom",
        message: "Scorecard must be a valid JSON object",
      });
      return;
    }
    const result = interviewScorecardSchema.safeParse(parsed);
    if (!result.success) {
      for (const issue of result.error.issues) {
        ctx.addIssue({
          code: "custom",
          message: issue.message,
          path: issue.path,
        });
      }
    }
  });

export const submitScorecardSchema = z.strictObject({
  scorecard: z.union([interviewScorecardSchema, scorecardJsonStringSchema]),
});

export const resendInterviewInvitationSchema = z.strictObject({
  templateId: z.string().trim().min(1).optional(),
});

export type CreateInterviewSchema = z.infer<typeof createInterviewSchema>;
export type UpdateInterviewSchema = z.infer<typeof updateInterviewSchema>;
export type SubmitScorecardSchema = z.infer<typeof submitScorecardSchema>;
export type ResendInterviewInvitationSchema = z.infer<
  typeof resendInterviewInvitationSchema
>;
