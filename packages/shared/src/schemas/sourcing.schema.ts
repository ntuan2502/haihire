import { z } from "zod";
import {
  TRACKING_LINK_FIELD_MAX_LENGTH,
  TRACKING_REFERRER_MAX_LENGTH,
} from "../constants";
import { SOURCING_TIME_RANGES, SourcingChannel } from "../sourcing";

export const sourcingFilterSchema = z.object({
  timeRange: z.enum(SOURCING_TIME_RANGES).optional(),
  jobId: z.string().optional(),
  source: z.nativeEnum(SourcingChannel).optional(),
  page: z.string().optional(),
  limit: z.string().optional(),
  search: z.string().optional(),
  isActive: z.string().optional(),
});

export type SourcingFilterSchema = z.infer<typeof sourcingFilterSchema>;

const optionalTrackingField = z
  .string()
  .trim()
  .max(TRACKING_LINK_FIELD_MAX_LENGTH)
  .optional();
const nullableOptionalTrackingField = z
  .string()
  .trim()
  .max(TRACKING_LINK_FIELD_MAX_LENGTH)
  .nullable()
  .optional();

export const createTrackingLinkSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Tracking link name is required")
    .max(TRACKING_LINK_FIELD_MAX_LENGTH),
  source: z.nativeEnum(SourcingChannel),
  customSource: optionalTrackingField,
  jobId: z.string().uuid().optional(),
  campaign: optionalTrackingField,
  medium: optionalTrackingField,
  utmSource: optionalTrackingField,
  utmMedium: optionalTrackingField,
  utmCampaign: optionalTrackingField,
  utmTerm: optionalTrackingField,
  utmContent: optionalTrackingField,
});

export const updateTrackingLinkSchema = createTrackingLinkSchema
  .partial()
  .extend({
    customSource: nullableOptionalTrackingField,
    jobId: z.string().uuid().nullable().optional(),
    campaign: nullableOptionalTrackingField,
    medium: nullableOptionalTrackingField,
    utmSource: nullableOptionalTrackingField,
    utmMedium: nullableOptionalTrackingField,
    utmCampaign: nullableOptionalTrackingField,
    utmTerm: nullableOptionalTrackingField,
    utmContent: nullableOptionalTrackingField,
    isActive: z.boolean().optional(),
  });

export const recordClickSchema = z.object({
  token: z.string().trim().min(1, "Tracking token is required"),
  referrer: z.string().trim().max(TRACKING_REFERRER_MAX_LENGTH).optional(),
});

export type CreateTrackingLinkSchema = z.infer<typeof createTrackingLinkSchema>;
export type UpdateTrackingLinkSchema = z.infer<typeof updateTrackingLinkSchema>;
export type RecordClickSchema = z.infer<typeof recordClickSchema>;
