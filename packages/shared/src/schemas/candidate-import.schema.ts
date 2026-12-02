import { z } from "zod";
import { Gender } from "../candidates";
import type { NameDisplayOrder } from "../organizations";
import {
  foldVietnameseAccents,
  normalizeNameInput,
  splitFullName,
} from "../person-name";
import { SourcingChannel } from "../sourcing";

export const CANDIDATE_IMPORT_MAX_ROWS = 2000;
export const CANDIDATE_IMPORT_MAX_COLUMNS = 100;
export const CANDIDATE_IMPORT_CHUNK_SIZE = 150;
export const CANDIDATE_IMPORT_CHUNK_MAX_BYTES = 64 * 1024;
export const CANDIDATE_IMPORT_MAX_FILE_BYTES = 25 * 1024 * 1024;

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

export interface ParsedCsvDocument {
  headers: string[];
  rows: string[][];
  delimiter: "," | ";";
  hasEncodingWarning: boolean;
  exceededRowLimit: boolean;
  exceededColumnLimit: boolean;
  unclosedQuoteLine: number | null;
}

function stripBom(input: string): string {
  return input.charCodeAt(0) === 0xfeff ? input.slice(1) : input;
}

function detectDelimiterFromHeaderLine(text: string): "," | ";" {
  let inQuotes = false;
  let hasNonWhitespace = false;
  let commaCount = 0;
  let semicolonCount = 0;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"') {
      if (inQuotes && text[i + 1] === '"') {
        hasNonWhitespace = true;
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }
    if (!inQuotes && (ch === "\n" || ch === "\r")) {
      if (ch === "\r" && text[i + 1] === "\n") {
        i += 1;
      }
      if (hasNonWhitespace) {
        break;
      }
      commaCount = 0;
      semicolonCount = 0;
      continue;
    }
    if (ch.trim() !== "") {
      hasNonWhitespace = true;
    }
    if (!inQuotes) {
      if (ch === ",") commaCount++;
      else if (ch === ";") semicolonCount++;
    }
  }

  return semicolonCount > commaCount ? ";" : ",";
}

/**
 * Parses an RFC-4180 CSV string with auto-detected comma/semicolon delimiter,
 * UTF-8 BOM stripping, escaped quotes, embedded newlines, and mojibake detection.
 */
export function parseCsvText(
  rawText: string,
  options?: { maxRows?: number; maxColumns?: number },
): ParsedCsvDocument {
  const maxRows = options?.maxRows ?? CANDIDATE_IMPORT_MAX_ROWS;
  const maxColumns = options?.maxColumns ?? CANDIDATE_IMPORT_MAX_COLUMNS;
  const hasEncodingWarning = rawText.includes("\uFFFD");
  const text = stripBom(rawText);
  if (!text.trim()) {
    return {
      headers: [],
      rows: [],
      delimiter: ",",
      hasEncodingWarning,
      exceededRowLimit: false,
      exceededColumnLimit: false,
      unclosedQuoteLine: null,
    };
  }

  const delimiter = detectDelimiterFromHeaderLine(text);
  const records: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;
  let currentLine = 1;
  let quoteStartLine: number | null = null;
  let exceededRowLimit = false;
  let exceededColumnLimit = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
          quoteStartLine = null;
        }
      } else {
        if (ch === "\n" || (ch === "\r" && text[i + 1] !== "\n")) {
          currentLine += 1;
        }
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
      quoteStartLine = currentLine;
      continue;
    }

    if (ch === delimiter) {
      row.push(cell);
      cell = "";
      if (row.length >= maxColumns) {
        exceededColumnLimit = true;
        break;
      }
      continue;
    }

    if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && text[i + 1] === "\n") {
        i += 1;
      }
      currentLine += 1;
      row.push(cell);
      cell = "";
      if (row.length > maxColumns) {
        exceededColumnLimit = true;
        break;
      }
      if (row.some((v) => v.trim() !== "")) {
        if (records.length >= maxRows + 1) {
          exceededRowLimit = true;
          break;
        }
        records.push(row);
      }
      row = [];
      continue;
    }

    cell += ch;
  }

  if (inQuotes) {
    return {
      headers: [],
      rows: [],
      delimiter,
      hasEncodingWarning,
      exceededRowLimit: false,
      exceededColumnLimit: false,
      unclosedQuoteLine: quoteStartLine ?? currentLine,
    };
  }

  if (
    !exceededColumnLimit &&
    !exceededRowLimit &&
    (cell.length > 0 || row.length > 0)
  ) {
    row.push(cell);
    if (row.length > maxColumns) {
      exceededColumnLimit = true;
    } else if (row.some((v) => v.trim() !== "")) {
      if (records.length >= maxRows + 1) {
        exceededRowLimit = true;
      } else {
        records.push(row);
      }
    }
  }

  if (exceededColumnLimit || exceededRowLimit) {
    return {
      headers: [],
      rows: [],
      delimiter,
      hasEncodingWarning,
      exceededRowLimit,
      exceededColumnLimit,
      unclosedQuoteLine: null,
    };
  }

  if (records.length === 0) {
    return {
      headers: [],
      rows: [],
      delimiter,
      hasEncodingWarning,
      exceededRowLimit: false,
      exceededColumnLimit: false,
      unclosedQuoteLine: null,
    };
  }

  const rawHeaders = records[0].map((h) => h.trim());
  const dataRows = records.slice(1).map((r) => {
    const normalized = new Array<string>(rawHeaders.length);
    for (let idx = 0; idx < rawHeaders.length; idx++) {
      normalized[idx] = (r[idx] ?? "").trim();
    }
    return normalized;
  });

  return {
    headers: rawHeaders,
    rows: dataRows,
    delimiter,
    hasEncodingWarning,
    exceededRowLimit: false,
    exceededColumnLimit: false,
    unclosedQuoteLine: null,
  };
}

function formatTrustedCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? "" : String(value);
  if (/[",\r\n;]/.test(raw)) {
    return `"${raw.replace(/"/g, '""')}"`;
  }
  return raw;
}

/**
 * Formats a CSV cell safely (RFC-4180 quoting + neutralizes CSV formula injection).
 */
export function escapeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? "" : String(value);
  const formulaSafe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\r\n;]/.test(formulaSafe)) {
    return `"${formulaSafe.replace(/"/g, '""')}"`;
  }
  return formulaSafe;
}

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

const HEADER_MATCHERS: Array<{
  field: Exclude<CandidateImportFieldKey, "ignore">;
  exact: string[];
}> = [
  {
    field: "email",
    exact: ["email", "e mail", "email address", "dia chi email", "thu dien tu"],
  },
  {
    field: "firstName",
    exact: ["first name", "firstname", "given name", "ten", "first"],
  },
  {
    field: "lastName",
    exact: [
      "last name",
      "lastname",
      "surname",
      "family name",
      "ho",
      "ho va ten dem",
      "ho dem",
      "last",
    ],
  },
  {
    field: "fullName",
    exact: [
      "full name",
      "fullname",
      "name",
      "candidate name",
      "ho va ten",
      "ho ten",
      "ten ung vien",
    ],
  },
  {
    field: "displayName",
    exact: [
      "display name",
      "displayname",
      "preferred name",
      "nickname",
      "ten hien thi",
    ],
  },
  {
    field: "phone",
    exact: [
      "phone",
      "phone number",
      "mobile",
      "telephone",
      "tel",
      "sdt",
      "so dien thoai",
      "dien thoai",
    ],
  },
  {
    field: "gender",
    exact: ["gender", "sex", "gioi tinh"],
  },
  {
    field: "dateOfBirth",
    exact: [
      "date of birth",
      "dateofbirth",
      "dob",
      "birth date",
      "birthdate",
      "birthday",
      "ngay sinh",
    ],
  },
  {
    field: "notes",
    exact: ["notes", "note", "comment", "comments", "ghi chu"],
  },
  {
    field: "sourceChannel",
    exact: ["source", "source channel", "channel", "nguon", "nguon ung vien"],
  },
];

function normalizeHeaderForMatch(header: string): string {
  return foldVietnameseAccents(header)
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Automatically maps CSV column indices to HaiHire candidate fields without
 * assigning two columns to the same field.
 */
export function autoMapCsvHeaders(
  headers: string[],
): Record<number, CandidateImportFieldKey> {
  const mapping: Record<number, CandidateImportFieldKey> = {};
  const usedTargets = new Set<CandidateImportFieldKey>();

  headers.forEach((rawHeader, index) => {
    const normalized = normalizeHeaderForMatch(rawHeader);
    if (!normalized) {
      mapping[index] = "ignore";
      return;
    }

    const match = HEADER_MATCHERS.find(
      (entry) =>
        !usedTargets.has(entry.field) && entry.exact.includes(normalized),
    );
    if (match) {
      mapping[index] = match.field;
      usedTargets.add(match.field);
    } else {
      mapping[index] = "ignore";
    }
  });

  return mapping;
}

/**
 * Splits a full name respecting the organization's `nameDisplayOrder`.
 * LAST_FIRST: "Nguyễn Anh Tuấn" -> { lastName: "Nguyễn Anh", firstName: "Tuấn" }
 * FIRST_LAST: "John Michael Smith" -> { firstName: "John", lastName: "Michael Smith" }
 */
export function splitFullNameByOrder(
  rawFullName: string | null | undefined,
  order: NameDisplayOrder = "LAST_FIRST",
): { firstName: string; lastName: string } {
  const cleaned = normalizeNameInput(rawFullName);
  if (!cleaned) {
    return { firstName: "", lastName: "" };
  }
  if (order === "LAST_FIRST") {
    return splitFullName(cleaned);
  }
  const parts = cleaned.split(" ").filter(Boolean);
  if (parts.length === 1) {
    return { firstName: parts[0], lastName: "" };
  }
  return {
    firstName: parts[0],
    lastName: parts.slice(1).join(" "),
  };
}

export function normalizeImportGender(raw?: string | null): Gender | null {
  if (!raw) return null;
  const folded = foldVietnameseAccents(raw);
  if (!folded) return null;
  if (folded === "male" || folded === "m" || folded === "nam") {
    return Gender.MALE;
  }
  if (folded === "female" || folded === "f" || folded === "nu") {
    return Gender.FEMALE;
  }
  if (folded === "other" || folded === "o" || folded === "khac") {
    return Gender.OTHER;
  }
  return null;
}

function buildValidatedIsoDate(
  year: number,
  month: number,
  day: number,
): string | null {
  if (year < 1900 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  const candidate = new Date(Date.UTC(year, month - 1, day));
  if (
    candidate.getUTCFullYear() !== year ||
    candidate.getUTCMonth() + 1 !== month ||
    candidate.getUTCDate() !== day
  ) {
    return null;
  }
  if (candidate.getTime() > Date.now()) {
    return null;
  }
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function normalizeImportDate(raw?: string | null): {
  value: string | null;
  invalid: boolean;
} {
  if (!raw) return { value: null, invalid: false };
  const trimmed = raw.trim();
  if (!trimmed) return { value: null, invalid: false };

  const isoMatch = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(trimmed);
  if (isoMatch) {
    const formatted = buildValidatedIsoDate(
      Number(isoMatch[1]),
      Number(isoMatch[2]),
      Number(isoMatch[3]),
    );
    return formatted
      ? { value: formatted, invalid: false }
      : { value: null, invalid: true };
  }

  const dmyMatch = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(trimmed);
  if (dmyMatch) {
    const formatted = buildValidatedIsoDate(
      Number(dmyMatch[3]),
      Number(dmyMatch[2]),
      Number(dmyMatch[1]),
    );
    return formatted
      ? { value: formatted, invalid: false }
      : { value: null, invalid: true };
  }

  return { value: null, invalid: true };
}

export function normalizeImportSourceChannel(
  raw?: string | null,
): SourcingChannel | null {
  if (!raw) return null;
  const normalized = foldVietnameseAccents(raw)
    .toUpperCase()
    .replace(/[\s-]+/g, "_");
  if (!normalized) return null;
  const values = Object.values(SourcingChannel) as string[];
  return values.includes(normalized) ? (normalized as SourcingChannel) : null;
}

export const CANDIDATE_IMPORT_FIELD_LIMITS = {
  firstName: 120,
  lastName: 120,
  fullName: 240,
  displayName: 120,
  email: 255,
  phone: 50,
  gender: 32,
  dateOfBirth: 32,
  notes: 2000,
  sourceChannel: 64,
} as const;

export const CANDIDATE_IMPORT_TRANSPORT_MAX_CELL_LENGTH = 4000;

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
