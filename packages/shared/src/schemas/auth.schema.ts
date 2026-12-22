import { z } from "zod";
import {
  ALLOWED_IMAGE_EXTENSIONS,
  ALLOWED_IMAGE_MIME_TYPES,
  EMAIL_MAX_LENGTH,
  MAX_IMAGE_FILE_SIZE_BYTES,
  PASSWORD_MIN_LENGTH,
  USER_NAME_MAX_LENGTH,
} from "../constants";

export const emailSchema = z
  .string()
  .trim()
  .max(EMAIL_MAX_LENGTH, `Email must be at most ${EMAIL_MAX_LENGTH} characters`)
  .email("Invalid email address");

export function isValidEmail(value: string): boolean {
  return emailSchema.safeParse(value).success;
}

export const updateUserProfileSchema = z.object({
  firstName: z
    .string()
    .trim()
    .min(1, "First name is required")
    .max(USER_NAME_MAX_LENGTH),
  lastName: z
    .string()
    .trim()
    .min(1, "Last name is required")
    .max(USER_NAME_MAX_LENGTH),
});

export type UpdateUserProfileSchema = z.infer<typeof updateUserProfileSchema>;

export const captchaTokenSchema = z.preprocess(
  (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
  z.string().trim().min(1).max(4096).optional(),
);

export const registerSchema = updateUserProfileSchema.extend({
  email: emailSchema,
  password: z
    .string()
    .min(
      PASSWORD_MIN_LENGTH,
      `Password must be at least ${PASSWORD_MIN_LENGTH} characters`,
    ),
  acceptLegalTerms: z.boolean().refine((val) => val === true, {
    message: "You must accept the Terms of Service and Privacy Policy",
  }),
  captchaToken: captchaTokenSchema,
});

export type RegisterSchema = z.infer<typeof registerSchema>;

export const forgotPasswordSchema = z.object({
  email: emailSchema,
  captchaToken: captchaTokenSchema,
});

export type ForgotPasswordSchema = z.infer<typeof forgotPasswordSchema>;

export const resetPasswordSchema = z.object({
  token: z
    .string()
    .trim()
    .min(16, "Invalid or expired password reset link")
    .max(256, "Invalid or expired password reset link"),
  newPassword: z
    .string()
    .min(
      PASSWORD_MIN_LENGTH,
      `Password must be at least ${PASSWORD_MIN_LENGTH} characters`,
    ),
});

export type ResetPasswordSchema = z.infer<typeof resetPasswordSchema>;

export const verifyEmailSchema = z.object({
  token: z
    .string()
    .trim()
    .min(16, "Invalid or expired verification link")
    .max(256, "Invalid or expired verification link"),
});

export type VerifyEmailSchema = z.infer<typeof verifyEmailSchema>;

export interface PublicAuthConfig {
  turnstileEnabled: boolean;
  turnstileSiteKey: string | null;
  emailVerificationRequired: boolean;
}

export const USER_AVATAR_SOURCES = ["NONE", "UPLOAD", "GRAVATAR"] as const;
export type UserAvatarSource = (typeof USER_AVATAR_SOURCES)[number];

export const MAX_USER_AVATAR_SIZE_BYTES = MAX_IMAGE_FILE_SIZE_BYTES;

export const ALLOWED_USER_AVATAR_MIME_TYPES = ALLOWED_IMAGE_MIME_TYPES;

export const ALLOWED_USER_AVATAR_EXTENSIONS = ALLOWED_IMAGE_EXTENSIONS;

export const updateUserAvatarSourceSchema = z.object({
  source: z.enum(["NONE", "GRAVATAR"]),
});

export type UpdateUserAvatarSourceSchema = z.infer<
  typeof updateUserAvatarSourceSchema
>;
