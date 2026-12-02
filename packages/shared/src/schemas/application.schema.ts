import { z } from "zod";
import { COVER_LETTER_MAX_LENGTH } from "../application-form";
import { ApplicationStage } from "../applications";
import { candidatePhoneSchema } from "./candidate.schema";

export const createApplicationSchema = z
  .object({
    jobId: z.string().min(1, "Job ID is required"),
    candidateId: z.string().optional(),
    firstName: z.string().optional(),
    lastName: z.string().optional(),
    displayName: z.string().nullable().optional(),
    email: z.string().email("Invalid email address").optional(),
    candidateEmail: z
      .string()
      .email("Invalid candidate email address")
      .optional(),
    phone: candidatePhoneSchema.optional(),
    candidatePhone: candidatePhoneSchema.optional(),
    stage: z.nativeEnum(ApplicationStage).optional(),
    notes: z.string().optional(),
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
