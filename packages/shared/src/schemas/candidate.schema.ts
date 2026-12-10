import { z } from "zod";
import { Gender } from "../candidates";
import {
  CANDIDATE_DISPLAY_NAME_MAX_LENGTH,
  CANDIDATE_PHONE_MAX_DIGITS,
  CANDIDATE_PHONE_MAX_INPUT_LENGTH,
  CANDIDATE_PHONE_MIN_DIGITS,
  USER_NAME_MAX_LENGTH,
} from "../constants";
import { emailSchema } from "./auth.schema";
import { emptyToUndefined } from "./common.schema";

export interface ParsedCandidatePhoneResult {
  value: string | null;
  invalid: boolean;
}

/**
 * Strips disallowed characters during live phone typing/pasting while preserving
 * ASCII digits, a single optional leading `+`, and common visual separators.
 */
export function filterCandidatePhoneInput(raw: string): string {
  let result = "";
  let seenPlus = false;
  for (let idx = 0; idx < raw.length; idx++) {
    const ch = raw[idx];
    if (ch === "+") {
      if (!seenPlus && result.trim() === "") {
        result += "+";
        seenPlus = true;
      }
      continue;
    }
    if ((ch >= "0" && ch <= "9") || /[\s().-]/.test(ch)) {
      result += ch === "\t" || ch === "\r" || ch === "\n" ? " " : ch;
    }
  }
  return result;
}

/**
 * Validates and canonicalizes a phone number into `[+]digits` (`7..15` digits,
 * optional leading `+`, strips separators ` `, `-`, `.`, `(`, `)`).
 * Blank inputs return `{ value: null, invalid: false }`.
 */
export function parseCandidatePhone(
  raw?: string | null,
): ParsedCandidatePhoneResult {
  if (!raw) return { value: null, invalid: false };
  const trimmed = raw.trim();
  if (!trimmed) return { value: null, invalid: false };

  if (!/^\+?[\d\s().-]+$/.test(trimmed)) {
    return { value: null, invalid: true };
  }

  let parenDepth = 0;
  for (let idx = 0; idx < trimmed.length; idx++) {
    const ch = trimmed[idx];
    if (ch === "(") {
      parenDepth += 1;
      if (parenDepth > 1) return { value: null, invalid: true };
    } else if (ch === ")") {
      parenDepth -= 1;
      if (parenDepth < 0) return { value: null, invalid: true };
    }
  }
  if (parenDepth !== 0 || /\(\s*\)/.test(trimmed)) {
    return { value: null, invalid: true };
  }

  const hasPlus = trimmed.startsWith("+");
  const digits = trimmed.replace(/\D/g, "");
  if (
    digits.length < CANDIDATE_PHONE_MIN_DIGITS ||
    digits.length > CANDIDATE_PHONE_MAX_DIGITS
  ) {
    return { value: null, invalid: true };
  }

  return {
    value: hasPlus ? `+${digits}` : digits,
    invalid: false,
  };
}

export function canonicalizeCandidatePhone(raw?: string | null): string | null {
  const parsed = parseCandidatePhone(raw);
  return parsed.invalid ? null : parsed.value;
}

export function isValidCandidatePhone(raw?: string | null): boolean {
  return !parseCandidatePhone(raw).invalid;
}

export const candidatePhoneSchema = z
  .string()
  .trim()
  .refine((val) => !val || !parseCandidatePhone(val).invalid, {
    message: "Invalid phone number format",
  })
  .transform((val) => (val ? (parseCandidatePhone(val).value ?? "") : ""));

export const createCandidateSchema = z.object({
  organizationId: z.string().optional(),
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
  displayName: z
    .string()
    .trim()
    .max(CANDIDATE_DISPLAY_NAME_MAX_LENGTH)
    .nullable()
    .optional(),
  gender: z.nativeEnum(Gender).optional(),
  dateOfBirth: z.string().optional(),
  email: emailSchema,
  phone: candidatePhoneSchema.optional(),
  resumeUrl: z.string().optional(),
  resumeFileName: z.string().optional(),
});

export type CreateCandidateSchema = z.infer<typeof createCandidateSchema>;

export const updateCandidateSchema = createCandidateSchema.partial().extend({
  gender: z.nativeEnum(Gender).nullable().optional(),
  dateOfBirth: z.string().nullable().optional(),
});
export type UpdateCandidateSchema = z.infer<typeof updateCandidateSchema>;

/**
 * Normalize a phone string to canonical digits for duplicate comparison.
 * Strips non-digit characters, rejects strings with fewer than 7 digits,
 * and converts Vietnamese country prefix (+84 / 84) into local leading "0".
 */
export function normalizeCandidatePhone(phone?: string | null): string | null {
  if (!phone) return null;
  const digits = phone.trim().replace(/\D/g, "");
  if (digits.length < CANDIDATE_PHONE_MIN_DIGITS) return null;
  if (
    digits.startsWith("84") &&
    (digits.length === 10 || digits.length === 11)
  ) {
    return `0${digits.slice(2)}`;
  }
  return digits;
}

export const checkCandidateDuplicateSchema = z.object({
  email: z.string().trim().optional(),
  phone: z.string().trim().optional(),
  firstName: z.string().trim().optional(),
  lastName: z.string().trim().optional(),
  dateOfBirth: z.string().trim().optional(),
  excludeId: z.string().uuid().optional(),
});
export type CheckCandidateDuplicateSchema = z.infer<
  typeof checkCandidateDuplicateSchema
>;

export type CandidateDuplicateReason = "EMAIL" | "PHONE" | "NAME_DOB";
export type CandidateDuplicateSeverity = "BLOCKING" | "WARNING";

export interface CandidateDuplicateMatch {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  dateOfBirth: string | null;
  matchReasons: CandidateDuplicateReason[];
  severity: CandidateDuplicateSeverity;
}

export interface CandidateDuplicateCheckResult {
  hasBlockingDuplicate: boolean;
  hasWarningDuplicate: boolean;
  matches: CandidateDuplicateMatch[];
}

export const CANDIDATE_SORT_FIELDS = [
  "name",
  "email",
  "phone",
  "applications",
  "added",
] as const;

export type CandidateSortBy = (typeof CANDIDATE_SORT_FIELDS)[number];

export const queryCandidatesSchema = z.object({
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
  filter: z.string().optional(),
  jobId: z.preprocess(emptyToUndefined, z.string().uuid().optional()),
  sortBy: z.enum(CANDIDATE_SORT_FIELDS).optional(),
  sortOrder: z.enum(["asc", "desc"]).optional(),
});

export type QueryCandidatesSchema = z.infer<typeof queryCandidatesSchema>;
