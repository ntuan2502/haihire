import { z } from "zod";
import type { Gender } from "../candidates";
import {
  escapeCsvCell,
  formatTrustedCsvCell,
  parseCsvText,
  type ParsedCsvDocument,
} from "../csv";
import type { NameDisplayOrder } from "../organizations";
import {
  autoMapCsvHeaders,
  normalizeImportDate,
  normalizeImportGender,
  normalizeImportSourceChannel,
  splitFullNameByOrder,
} from "./candidate-import-normalizers";
import {
  foldVietnameseAccents,
  normalizeNameInput,
  splitFullName,
} from "../person-name";
import {
  CANDIDATE_IMPORT_CHUNK_MAX_BYTES,
  CANDIDATE_IMPORT_CHUNK_SIZE,
  CANDIDATE_IMPORT_MAX_FILE_BYTES,
  CANDIDATE_IMPORT_TRANSPORT_MAX_CELL_LENGTH,
  CSV_DEFAULT_MAX_COLUMNS,
  CSV_DEFAULT_MAX_ROWS,
  EMAIL_MAX_LENGTH,
} from "../constants";
import { SourcingChannel } from "../sourcing";

export { escapeCsvCell, parseCsvText, type ParsedCsvDocument };

export const CANDIDATE_IMPORT_MAX_ROWS = CSV_DEFAULT_MAX_ROWS;
export const CANDIDATE_IMPORT_MAX_COLUMNS = CSV_DEFAULT_MAX_COLUMNS;

export const CANDIDATE_IMPORT_FIELD_KEYS = [
  "ignore",
  "firstName",
  "lastName",
  "fullName",
  "displayName",
  "email",
  "phone",
  "gender",
  "dateOfBirth",
  "notes",
  "sourceChannel",
] as const;

export type CandidateImportFieldKey =
  (typeof CANDIDATE_IMPORT_FIELD_KEYS)[number];

export type CandidateImportDuplicateStrategy = "SKIP" | "UPDATE";

export type CandidateImportRowStatus =
  "READY" | "DUPLICATE_EXISTING" | "DUPLICATE_IN_FILE" | "ERROR";

export type CandidateImportErrorCode =
  | "MISSING_EMAIL"
  | "INVALID_EMAIL"
  | "INVALID_PHONE"
  | "MISSING_NAME"
  | "INVALID_DATE_OF_BIRTH"
  | "INVALID_GENDER"
  | "FIELD_TOO_LONG"
  | "DUPLICATE_IN_FILE"
  | "CREATE_FAILED";

export const CANDIDATE_IMPORT_TEMPLATE_HEADERS = [
  "First Name",
  "Last Name",
  "Display Name",
  "Email",
  "Phone",
  "Gender",
  "Date of Birth",
  "Notes",
] as const;

export const CANDIDATE_IMPORT_TEMPLATE_SAMPLE_ROWS: readonly (readonly string[])[] =
  [
    [
      "Tuấn",
      "Nguyễn Anh",
      "",
      "tuan.nguyen@example.com",
      "0912345678",
      "MALE",
      "1998-05-12",
      "Referred by engineering lead",
    ],
    [
      "Sarah",
      "Chen",
      "Sarah Chen",
      "sarah.chen@example.com",
      "+1-415-555-0192",
      "FEMALE",
      "1996-11-03",
      "Strong TypeScript & NestJS background",
    ],
  ];

export function generateCandidateImportTemplateCsv(): string {
  const lines = [
    CANDIDATE_IMPORT_TEMPLATE_HEADERS.map(formatTrustedCsvCell).join(","),
    ...CANDIDATE_IMPORT_TEMPLATE_SAMPLE_ROWS.map((r) =>
      r.map(formatTrustedCsvCell).join(","),
    ),
  ];
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

export {
  autoMapCsvHeaders,
  normalizeImportDate,
  normalizeImportGender,
  normalizeImportSourceChannel,
  splitFullNameByOrder,
};

export const CANDIDATE_IMPORT_FIELD_LIMITS = {
  firstName: 120,
  lastName: 120,
  fullName: 240,
  displayName: 120,
  email: EMAIL_MAX_LENGTH,
  phone: 50,
  gender: 32,
  dateOfBirth: 32,
  notes: 2000,
  sourceChannel: 64,
} as const;

export const importCandidateRowSchema = z.object({
  rowNumber: z.number().int().min(2),
  firstName: z
    .string()
    .trim()
    .max(CANDIDATE_IMPORT_TRANSPORT_MAX_CELL_LENGTH)
    .optional()
    .default(""),
  lastName: z
    .string()
    .trim()
    .max(CANDIDATE_IMPORT_TRANSPORT_MAX_CELL_LENGTH)
    .optional()
    .default(""),
  fullName: z
    .string()
    .trim()
    .max(CANDIDATE_IMPORT_TRANSPORT_MAX_CELL_LENGTH)
    .optional(),
  displayName: z
    .string()
    .trim()
    .max(CANDIDATE_IMPORT_TRANSPORT_MAX_CELL_LENGTH)
    .optional(),
  email: z
    .string()
    .trim()
    .max(CANDIDATE_IMPORT_TRANSPORT_MAX_CELL_LENGTH)
    .optional()
    .default(""),
  phone: z
    .string()
    .trim()
    .max(CANDIDATE_IMPORT_TRANSPORT_MAX_CELL_LENGTH)
    .optional(),
  gender: z
    .string()
    .trim()
    .max(CANDIDATE_IMPORT_TRANSPORT_MAX_CELL_LENGTH)
    .optional(),
  dateOfBirth: z
    .string()
    .trim()
    .max(CANDIDATE_IMPORT_TRANSPORT_MAX_CELL_LENGTH)
    .optional(),
  notes: z
    .string()
    .trim()
    .max(CANDIDATE_IMPORT_TRANSPORT_MAX_CELL_LENGTH)
    .optional(),
  sourceChannel: z
    .string()
    .trim()
    .max(CANDIDATE_IMPORT_TRANSPORT_MAX_CELL_LENGTH)
    .optional(),
});

export type ImportCandidateRowInput = z.infer<typeof importCandidateRowSchema>;

/**
 * Checks whether any mapped field on a candidate import row exceeds
 * the domain character limit enforced per row rather than per chunk.
 */
export function hasOverlengthImportRowField(
  row: ImportCandidateRowInput,
): boolean {
  return (
    Object.keys(CANDIDATE_IMPORT_FIELD_LIMITS) as Array<
      keyof typeof CANDIDATE_IMPORT_FIELD_LIMITS
    >
  ).some((key) => {
    const val = row[key];
    return (
      typeof val === "string" &&
      val.trim().length > CANDIDATE_IMPORT_FIELD_LIMITS[key]
    );
  });
}

export const candidateImportPreviewSchema = z.object({
  jobId: z.string().uuid().nullable().optional(),
  rows: z
    .array(importCandidateRowSchema)
    .min(1)
    .max(CANDIDATE_IMPORT_CHUNK_SIZE),
});

export type CandidateImportPreviewInput = z.infer<
  typeof candidateImportPreviewSchema
>;

export const candidateImportCommitSchema = z.object({
  jobId: z.string().uuid().nullable().optional(),
  duplicateStrategy: z.enum(["SKIP", "UPDATE"]).default("SKIP"),
  attachExistingToJob: z.boolean().default(true),
  isFinalBatch: z.boolean().default(true),
  fileName: z.string().trim().max(255).optional(),
  importSource: z.enum(["CSV", "XLSX"]).optional(),
  rows: z
    .array(importCandidateRowSchema)
    .min(1)
    .max(CANDIDATE_IMPORT_CHUNK_SIZE),
});

export type CandidateImportCommitInput = z.infer<
  typeof candidateImportCommitSchema
>;

/**
 * Splits mapped import rows into chunks bounded by both row count and serialized
 * UTF-8 byte size so requests stay safely under Express's default JSON body limit.
 */
export function chunkCandidateImportRows<T>(
  rows: T[],
  maxRows = CANDIDATE_IMPORT_CHUNK_SIZE,
  maxBytes = CANDIDATE_IMPORT_CHUNK_MAX_BYTES,
): T[][] {
  if (rows.length === 0) return [];
  const encoder = new TextEncoder();
  const chunks: T[][] = [];
  let currentChunk: T[] = [];
  let currentBytes = 0;

  for (const row of rows) {
    const rowBytes = encoder.encode(JSON.stringify(row)).length + 1;
    if (
      currentChunk.length > 0 &&
      (currentChunk.length >= maxRows || currentBytes + rowBytes > maxBytes)
    ) {
      chunks.push(currentChunk);
      currentChunk = [];
      currentBytes = 0;
    }
    currentChunk.push(row);
    currentBytes += rowBytes;
  }

  if (currentChunk.length > 0) {
    chunks.push(currentChunk);
  }

  return chunks;
}

export interface CandidateImportPreviewRowResult {
  rowNumber: number;
  firstName: string;
  lastName: string;
  displayName: string | null;
  email: string;
  phone: string | null;
  gender: Gender | null;
  dateOfBirth: string | null;
  status: CandidateImportRowStatus;
  errorCode: CandidateImportErrorCode | null;
  existingCandidateId: string | null;
  alreadyAppliedToJob: boolean;
  phoneWarning: boolean;
}

export interface CandidateImportPreviewResponse {
  summary: {
    total: number;
    ready: number;
    duplicateExisting: number;
    duplicateInFile: number;
    errors: number;
    phoneWarnings: number;
  };
  rows: CandidateImportPreviewRowResult[];
}

export interface CandidateImportCommitRowResult {
  rowNumber: number;
  email: string;
  outcome: "CREATED" | "UPDATED" | "SKIPPED" | "FAILED";
  errorCode: CandidateImportErrorCode | null;
  candidateId: string | null;
  applicationCreated: boolean;
}

export interface CandidateImportCommitResponse {
  summary: {
    total: number;
    created: number;
    updated: number;
    skipped: number;
    failed: number;
    applicationsCreated: number;
  };
  rows: CandidateImportCommitRowResult[];
}
