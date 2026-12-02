import {
  CANDIDATE_IMPORT_MAX_COLUMNS,
  CANDIDATE_IMPORT_MAX_FILE_BYTES,
  CANDIDATE_IMPORT_MAX_ROWS,
  CANDIDATE_IMPORT_TEMPLATE_HEADERS,
  CANDIDATE_IMPORT_TEMPLATE_SAMPLE_ROWS,
  parseCsvText,
} from "@haihire/shared";
import type { SheetOptions, SheetData } from "write-excel-file/browser";

export type CandidateImportFileFormat = "csv" | "xlsx";

export type CandidateImportUploadErrorCode =
  | "invalidType"
  | "tooLarge"
  | "invalidXlsx"
  | "unclosedQuote"
  | "tooManyColumns"
  | "tooManyRows"
  | "emptyFile";

export interface ParsedImportSheet {
  name: string;
  headers: string[];
  rows: string[][];
  exceededRowLimit: boolean;
  exceededColumnLimit: boolean;
}

export type ParsedCandidateImportFile =
  | {
      ok: true;
      format: CandidateImportFileFormat;
      sheets: ParsedImportSheet[];
      defaultSheetIndex: number;
      hasEncodingWarning: boolean;
    }
  | {
      ok: false;
      errorCode: CandidateImportUploadErrorCode;
      unclosedQuoteLine?: number;
    };

const XLSX_MIME_TYPE =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const CSV_MIME_TYPES = new Set(["text/csv", "application/csv", "text/plain"]);

const TEMPLATE_COLUMN_WIDTHS: SheetOptions<never>["columns"] = [
  { width: 16 },
  { width: 18 },
  { width: 18 },
  { width: 28 },
  { width: 18 },
  { width: 12 },
  { width: 16 },
  { width: 34 },
];

/**
 * Detects whether an uploaded file is a supported `.csv` or `.xlsx` file.
 * Rejects legacy `.xls` files even when the browser assigns `application/vnd.ms-excel`.
 */
export function detectCandidateImportFileFormat(
  file: Pick<File, "name" | "type">,
): CandidateImportFileFormat | null {
  const lowerName = file.name.trim().toLowerCase();
  if (lowerName.endsWith(".xlsx")) return "xlsx";
  if (lowerName.endsWith(".csv")) return "csv";

  // Reject any explicit non-CSV/XLSX extension (such as .xls, .pdf, .docx)
  if (/\.[a-z0-9]+$/i.test(lowerName)) {
    return null;
  }

  const lowerType = file.type.trim().toLowerCase();
  if (lowerType === XLSX_MIME_TYPE) return "xlsx";
  if (CSV_MIME_TYPES.has(lowerType)) return "csv";
  return null;
}

/**
 * Formats a spreadsheet cell into a trimmed string matching CSV import inputs.
 * Excel serial dates arrive as UTC `Date` instances and are formatted as `YYYY-MM-DD`.
 */
export function formatSpreadsheetCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return "";
    const year = String(value.getUTCFullYear()).padStart(4, "0");
    const month = String(value.getUTCMonth() + 1).padStart(2, "0");
    const day = String(value.getUTCDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }
  if (typeof value === "string") return value.trim();
  if (typeof value === "number")
    return Number.isFinite(value) ? String(value) : "";
  if (typeof value === "boolean") return value ? "true" : "false";
  return String(value).trim();
}

/**
 * Normalizes raw 2D worksheet cells into trimmed `headers` and `rows`, stripping
 * completely blank rows and trailing empty columns while enforcing row/column caps.
 */
export function normalizeSpreadsheetSheet(
  rawData: ReadonlyArray<ReadonlyArray<unknown>>,
  options?: { maxRows?: number; maxColumns?: number },
): Omit<ParsedImportSheet, "name"> {
  const maxRows = options?.maxRows ?? CANDIDATE_IMPORT_MAX_ROWS;
  const maxColumns = options?.maxColumns ?? CANDIDATE_IMPORT_MAX_COLUMNS;

  const formattedRows: string[][] = [];
  let lastNonEmptyColIndex = -1;

  for (const rawRow of rawData) {
    const formatted = rawRow.map(formatSpreadsheetCell);
    let rowLastNonEmpty = -1;
    for (let col = formatted.length - 1; col >= 0; col--) {
      if (formatted[col] !== "") {
        rowLastNonEmpty = col;
        break;
      }
    }
    if (rowLastNonEmpty === -1) continue;
    if (rowLastNonEmpty > lastNonEmptyColIndex) {
      lastNonEmptyColIndex = rowLastNonEmpty;
    }
    formattedRows.push(formatted);
  }

  if (formattedRows.length === 0 || lastNonEmptyColIndex < 0) {
    return {
      headers: [],
      rows: [],
      exceededRowLimit: false,
      exceededColumnLimit: false,
    };
  }

  const effectiveColumns = lastNonEmptyColIndex + 1;
  if (effectiveColumns > maxColumns) {
    return {
      headers: [],
      rows: [],
      exceededRowLimit: false,
      exceededColumnLimit: true,
    };
  }

  if (formattedRows.length - 1 > maxRows) {
    return {
      headers: [],
      rows: [],
      exceededRowLimit: true,
      exceededColumnLimit: false,
    };
  }

  const padToWidth = (row: string[]): string[] => {
    const normalized = new Array<string>(effectiveColumns);
    for (let idx = 0; idx < effectiveColumns; idx++) {
      normalized[idx] = row[idx] ?? "";
    }
    return normalized;
  };

  const headers = padToWidth(formattedRows[0]);
  const rows = formattedRows.slice(1).map(padToWidth);

  return {
    headers,
    rows,
    exceededRowLimit: false,
    exceededColumnLimit: false,
  };
}

/**
 * Checks whether an ArrayBuffer begins with a valid ZIP (`PK`) signature required by `.xlsx`.
 */
export function hasZipMagicBytes(buffer: ArrayBuffer): boolean {
  if (buffer.byteLength < 4) return false;
  const bytes = new Uint8Array(buffer, 0, 4);
  if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) return false;
  return (
    (bytes[2] === 0x03 && bytes[3] === 0x04) ||
    (bytes[2] === 0x05 && bytes[3] === 0x06) ||
    (bytes[2] === 0x07 && bytes[3] === 0x08)
  );
}

async function readFileAsText(file: File): Promise<string> {
  return typeof file.text === "function"
    ? file.text()
    : new Response(file).text();
}

async function readFileAsArrayBuffer(file: File): Promise<ArrayBuffer> {
  return typeof file.arrayBuffer === "function"
    ? file.arrayBuffer()
    : new Response(file).arrayBuffer();
}

/**
 * Validates and parses a candidate import file (`.csv` or `.xlsx`) into normalized sheet data.
 */
export async function parseCandidateImportFile(
  file: File,
): Promise<ParsedCandidateImportFile> {
  const format = detectCandidateImportFileFormat(file);
  if (!format) {
    return { ok: false, errorCode: "invalidType" };
  }

  if (file.size > CANDIDATE_IMPORT_MAX_FILE_BYTES) {
    return { ok: false, errorCode: "tooLarge" };
  }

  if (format === "csv") {
    const text = await readFileAsText(file);
    const parsed = parseCsvText(text);

    if (parsed.unclosedQuoteLine !== null) {
      return {
        ok: false,
        errorCode: "unclosedQuote",
        unclosedQuoteLine: parsed.unclosedQuoteLine,
      };
    }
    if (parsed.exceededColumnLimit) {
      return { ok: false, errorCode: "tooManyColumns" };
    }
    if (
      parsed.exceededRowLimit ||
      parsed.rows.length > CANDIDATE_IMPORT_MAX_ROWS
    ) {
      return { ok: false, errorCode: "tooManyRows" };
    }
    if (parsed.headers.length === 0 || parsed.rows.length === 0) {
      return { ok: false, errorCode: "emptyFile" };
    }

    return {
      ok: true,
      format: "csv",
      sheets: [
        {
          name: "CSV",
          headers: parsed.headers,
          rows: parsed.rows,
          exceededRowLimit: false,
          exceededColumnLimit: false,
        },
      ],
      defaultSheetIndex: 0,
      hasEncodingWarning: parsed.hasEncodingWarning,
    };
  }

  const buffer = await readFileAsArrayBuffer(file);
  if (!hasZipMagicBytes(buffer)) {
    return { ok: false, errorCode: "invalidXlsx" };
  }

  let rawSheets;
  try {
    const { default: readXlsxFile } = await import("read-excel-file/browser");
    rawSheets = await readXlsxFile(buffer);
  } catch {
    return { ok: false, errorCode: "invalidXlsx" };
  }

  if (!rawSheets || rawSheets.length === 0) {
    return { ok: false, errorCode: "emptyFile" };
  }

  const sheets: ParsedImportSheet[] = rawSheets.map((sheet) => ({
    name: sheet.sheet,
    ...normalizeSpreadsheetSheet(sheet.data),
  }));

  if (sheets.length === 1) {
    const only = sheets[0];
    if (only.exceededColumnLimit) {
      return { ok: false, errorCode: "tooManyColumns" };
    }
    if (only.exceededRowLimit) {
      return { ok: false, errorCode: "tooManyRows" };
    }
    if (only.headers.length === 0 || only.rows.length === 0) {
      return { ok: false, errorCode: "emptyFile" };
    }
  }

  const firstValidIndex = sheets.findIndex(
    (s) =>
      s.headers.length > 0 &&
      s.rows.length > 0 &&
      !s.exceededRowLimit &&
      !s.exceededColumnLimit,
  );

  return {
    ok: true,
    format: "xlsx",
    sheets,
    defaultSheetIndex: firstValidIndex >= 0 ? firstValidIndex : 0,
    hasEncodingWarning: false,
  };
}

/**
 * Builds typed `write-excel-file` sheet data for the downloadable `.xlsx` candidate template.
 * All values use explicit `String` cell type to preserve leading zeros in phone numbers and ISO dates.
 */
export function buildCandidateImportTemplateXlsxData(): SheetData {
  const headerRow = CANDIDATE_IMPORT_TEMPLATE_HEADERS.map((header) => ({
    value: header,
    type: String,
    fontWeight: "bold" as const,
  }));

  const sampleRows = CANDIDATE_IMPORT_TEMPLATE_SAMPLE_ROWS.map((row) =>
    row.map((cell) => ({
      value: cell,
      type: String,
    })),
  );

  return [headerRow, ...sampleRows];
}

/**
 * Generates and downloads the sample `.xlsx` workbook for candidate import.
 */
export async function downloadCandidateImportTemplateXlsx(): Promise<void> {
  const { default: writeXlsxFile } = await import("write-excel-file/browser");
  const data = buildCandidateImportTemplateXlsxData();
  await writeXlsxFile(data, {
    columns: TEMPLATE_COLUMN_WIDTHS,
    sheet: "Candidates",
  }).toFile("haihire-candidates-template.xlsx");
}
