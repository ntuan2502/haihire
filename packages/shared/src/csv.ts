export const CSV_DEFAULT_MAX_ROWS = 2000;
export const CSV_DEFAULT_MAX_COLUMNS = 100;

const CSV_FORMULA_PREFIX_REGEX = /^[=+\-@\t\r]/;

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
  const maxRows = options?.maxRows ?? CSV_DEFAULT_MAX_ROWS;
  const maxColumns = options?.maxColumns ?? CSV_DEFAULT_MAX_COLUMNS;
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

  if (exceededColumnLimit || exceededRowLimit || records.length === 0) {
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

function stringifyCsvCellValue(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

/**
 * Formats an internally trusted CSV cell (no formula prefixing) with RFC-4180 quoting.
 */
export function formatTrustedCsvCell(value: unknown): string {
  const raw = stringifyCsvCellValue(value);
  if (/[",\r\n;]/.test(raw)) {
    return `"${raw.replace(/"/g, '""')}"`;
  }
  return raw;
}

/**
 * Formats a CSV cell safely (RFC-4180 quoting + neutralizes CSV formula injection).
 */
export function escapeCsvCell(
  value: unknown,
  options?: { quoteFormulaPrefixed?: boolean },
): string {
  const raw = stringifyCsvCellValue(value);
  const isFormula = CSV_FORMULA_PREFIX_REGEX.test(raw);
  const formulaSafe = isFormula ? `'${raw}` : raw;
  if (
    /[",\r\n;]/.test(formulaSafe) ||
    (options?.quoteFormulaPrefixed && isFormula)
  ) {
    return `"${formulaSafe.replace(/"/g, '""')}"`;
  }
  return formulaSafe;
}
