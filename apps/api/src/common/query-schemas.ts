import { z } from "zod";
import { SOURCING_TIME_RANGES, emptyToUndefined } from "@haihire/shared";

export const optionalQueryString = z.preprocess(
  emptyToUndefined,
  z.string().trim().max(500).optional(),
);

export const optionalNonBlankQueryString = z
  .string()
  .trim()
  .min(1, "Value must not be blank")
  .max(500)
  .optional();

export const optionalDocumentUrlQuery = z.preprocess(
  emptyToUndefined,
  z.string().trim().max(2048).optional(),
);

export const optionalNonBlankDocumentUrlQuery = z
  .string()
  .trim()
  .min(1, "url must not be blank")
  .max(2048)
  .optional();

export const requiredDocumentUrlQuery = z
  .string()
  .trim()
  .min(1, "url is required")
  .max(2048);

export const requiredDocumentNameQuery = z
  .string()
  .trim()
  .min(1, "name is required")
  .max(500);

export const optionalUuidQuery = z.preprocess(
  emptyToUndefined,
  z.string().uuid("Identifier must be a valid UUID").optional(),
);

export const optionalPositiveIntQuery = z.preprocess(
  emptyToUndefined,
  z.coerce.number().int().min(1).max(1000).optional(),
);

export const optionalNonNegativeIntQuery = z.preprocess(
  emptyToUndefined,
  z.coerce.number().int().min(0).max(100_000).optional(),
);

export const optionalDocumentDispositionQuery = z.preprocess(
  emptyToUndefined,
  z.enum(["inline", "attachment"]).optional(),
);

export const optionalSourcingTimeRangeQuery = z.preprocess(
  emptyToUndefined,
  z.enum(SOURCING_TIME_RANGES).optional(),
);

export const activitiesQuerySchema = z.strictObject({
  organizationId: optionalUuidQuery,
  page: optionalPositiveIntQuery,
  limit: optionalPositiveIntQuery,
});
export type ActivitiesQuerySchema = z.infer<typeof activitiesQuerySchema>;

export const emailLogsQuerySchema = z.strictObject({
  organizationId: optionalUuidQuery,
  candidateId: optionalUuidQuery,
  page: optionalPositiveIntQuery,
  limit: optionalPositiveIntQuery,
  search: optionalQueryString,
  status: optionalQueryString,
});
export type EmailLogsQuerySchema = z.infer<typeof emailLogsQuerySchema>;

export const interviewsListQuerySchema = z.strictObject({
  organizationId: optionalUuidQuery,
  jobId: optionalUuidQuery,
  applicationId: optionalUuidQuery,
  startDate: optionalQueryString,
  endDate: optionalQueryString,
  page: optionalPositiveIntQuery,
  limit: optionalPositiveIntQuery,
  search: optionalQueryString,
  tab: optionalQueryString,
  sortBy: optionalQueryString,
  mine: z.preprocess((v) => v === "true" || v === true, z.boolean()).optional(),
});
export type InterviewsListQuerySchema = z.infer<
  typeof interviewsListQuerySchema
>;

export const jobsListQuerySchema = z.strictObject({
  status: optionalQueryString,
  department: optionalQueryString,
  search: optionalQueryString,
  type: optionalQueryString,
  experienceLevel: optionalQueryString,
  workplace: optionalQueryString,
  sortBy: optionalQueryString,
  sortOrder: z.preprocess(emptyToUndefined, z.enum(["asc", "desc"]).optional()),
  organizationId: optionalUuidQuery,
  organizationSlug: optionalQueryString,
  page: optionalPositiveIntQuery,
  limit: optionalPositiveIntQuery,
});
export type JobsListQuerySchema = z.infer<typeof jobsListQuerySchema>;

export const jobsPublicQuerySchema = z.strictObject({
  page: optionalPositiveIntQuery,
  limit: optionalPositiveIntQuery,
});
export type JobsPublicQuerySchema = z.infer<typeof jobsPublicQuerySchema>;
