import { z } from "zod";
import { EMAIL_PROVIDER_TYPES } from "../email-templates";
import {
  EMAIL_FROM_NAME_MAX_LENGTH,
  EMAIL_MAX_LENGTH,
  EMAIL_SECRET_MAX_LENGTH,
  EMAIL_SMTP_HOST_MAX_LENGTH,
  EMAIL_SMTP_PORT_MAX,
  EMAIL_SMTP_PORT_MIN,
  EMAIL_SMTP_USER_MAX_LENGTH,
} from "../constants";
import { emailSchema } from "./auth.schema";

export const updateEmailSettingSchema = z.strictObject({
  provider: z.enum(EMAIL_PROVIDER_TYPES).optional(),
  fromName: z.string().max(EMAIL_FROM_NAME_MAX_LENGTH).optional(),
  fromEmail: z
    .string()
    .max(EMAIL_MAX_LENGTH)
    .refine(
      (value) =>
        value.trim().length === 0 || emailSchema.safeParse(value).success,
      "fromEmail must be an email",
    )
    .optional(),
  smtpHost: z.string().max(EMAIL_SMTP_HOST_MAX_LENGTH).nullable().optional(),
  smtpPort: z
    .number()
    .int()
    .min(EMAIL_SMTP_PORT_MIN)
    .max(EMAIL_SMTP_PORT_MAX)
    .nullable()
    .optional(),
  smtpUser: z.string().max(EMAIL_SMTP_USER_MAX_LENGTH).nullable().optional(),
  smtpPass: z.string().max(EMAIL_SECRET_MAX_LENGTH).nullable().optional(),
  resendApiKey: z.string().max(EMAIL_SECRET_MAX_LENGTH).nullable().optional(),
  sendgridApiKey: z.string().max(EMAIL_SECRET_MAX_LENGTH).nullable().optional(),
});

export type UpdateEmailSettingSchema = z.infer<typeof updateEmailSettingSchema>;
