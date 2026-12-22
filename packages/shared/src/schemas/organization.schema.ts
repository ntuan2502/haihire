import { z } from "zod";
import {
  ORG_NAME_MAX_LENGTH,
  ORG_NAME_MIN_LENGTH,
  ORG_SLUG_MAX_LENGTH,
  ORG_SLUG_MIN_LENGTH,
  ORG_SLUG_REGEX,
  REJECTED_APPLICATION_RETENTION_MAX_DAYS,
  REJECTED_APPLICATION_RETENTION_MIN_DAYS,
} from "../constants";
import {
  isValidIanaTimezone,
  SUPPORTED_CURRENCIES,
  SUPPORTED_DATE_FORMATS,
  SUPPORTED_NAME_DISPLAY_ORDERS,
  SUPPORTED_ORG_LANGUAGES,
  SUPPORTED_TIME_FORMATS,
} from "../organizations";
import { ROLE_LIST } from "../permissions";
import { emailSchema } from "./auth.schema";

export const organizationSlugSchema = z
  .string()
  .trim()
  .min(
    ORG_SLUG_MIN_LENGTH,
    `Slug must be at least ${ORG_SLUG_MIN_LENGTH} characters`,
  )
  .max(
    ORG_SLUG_MAX_LENGTH,
    `Slug must be at most ${ORG_SLUG_MAX_LENGTH} characters`,
  )
  .regex(
    ORG_SLUG_REGEX,
    "Slug must contain only lowercase letters, numbers, and single hyphens",
  );

export function isValidOrganizationSlug(value: string): boolean {
  return organizationSlugSchema.safeParse(value).success;
}

export const createOrganizationSchema = z.object({
  name: z
    .string()
    .trim()
    .min(
      ORG_NAME_MIN_LENGTH,
      `Organization name must be at least ${ORG_NAME_MIN_LENGTH} characters`,
    )
    .max(ORG_NAME_MAX_LENGTH),
  slug: organizationSlugSchema,
});

export const updateOrganizationSchema = z.object({
  name: z
    .string()
    .trim()
    .min(
      ORG_NAME_MIN_LENGTH,
      `Organization name must be at least ${ORG_NAME_MIN_LENGTH} characters`,
    )
    .max(ORG_NAME_MAX_LENGTH)
    .optional(),
  slug: organizationSlugSchema.optional(),
  defaultLanguage: z.enum(SUPPORTED_ORG_LANGUAGES).optional(),
  timezone: z
    .string()
    .refine((tz) => isValidIanaTimezone(tz), {
      message:
        "Timezone must be a valid IANA timezone identifier (e.g. Asia/Ho_Chi_Minh)",
    })
    .optional(),
  dateFormat: z.enum(SUPPORTED_DATE_FORMATS).optional(),
  timeFormat: z.enum(SUPPORTED_TIME_FORMATS).optional(),
  nameDisplayOrder: z.enum(SUPPORTED_NAME_DISPLAY_ORDERS).optional(),
  defaultCurrency: z.enum(SUPPORTED_CURRENCIES).optional(),
  rejectedApplicationRetentionDays: z.coerce
    .number()
    .int()
    .min(REJECTED_APPLICATION_RETENTION_MIN_DAYS)
    .max(REJECTED_APPLICATION_RETENTION_MAX_DAYS)
    .optional(),
});

export const updateMemberRoleSchema = z.object({
  role: z.enum(ROLE_LIST),
});

export const createInviteLinkSchema = z.strictObject({
  role: z
    .preprocess(
      (v) => (typeof v === "string" ? v.trim().toUpperCase() : v),
      z.enum(ROLE_LIST),
    )
    .optional(),
  email: z
    .preprocess(
      (v) => (typeof v === "string" ? v.trim().toLowerCase() : v),
      emailSchema,
    )
    .optional(),
  expiresIn: z.string().trim().optional(),
  maxUses: z.string().trim().optional(),
});

export type CreateOrganizationSchema = z.infer<typeof createOrganizationSchema>;
export type UpdateOrganizationSchema = z.infer<typeof updateOrganizationSchema>;
export type UpdateMemberRoleSchema = z.infer<typeof updateMemberRoleSchema>;
export type CreateInviteLinkSchema = z.infer<typeof createInviteLinkSchema>;
