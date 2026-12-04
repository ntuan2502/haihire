import { z } from "zod";
import { PASSWORD_MIN_LENGTH } from "../common";
import {
  ALLOWED_IMAGE_EXTENSIONS,
  ALLOWED_IMAGE_MIME_TYPES,
  MAX_IMAGE_FILE_SIZE_BYTES,
} from "../uploads";

export const emailSchema = z.string().trim().email("Invalid email address");

export function isValidEmail(value: string): boolean {
  return emailSchema.safeParse(value).success;
}

export const updateUserProfileSchema = z.object({
  firstName: z.string().trim().min(1, "First name is required").max(100),
  lastName: z.string().trim().min(1, "Last name is required").max(100),
});

export type UpdateUserProfileSchema = z.infer<typeof updateUserProfileSchema>;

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
});

export type RegisterSchema = z.infer<typeof registerSchema>;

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
