const MILLION_AND_THOUSAND_PATTERN = /(?<![.,\d])\d{4,}(?![,\d])/g;

/**
 * Formats raw numeric user input with `,` thousand separators while stripping
 * non-numeric noise so typing `"25000000"` displays `"25,000,000"`.
 */
export function formatNumericInputWithSeparators(
  raw: string,
  options?: { allowDecimal?: boolean },
): string {
  const allowDecimal = options?.allowDecimal ?? false;
  if (!raw) return "";

  if (!allowDecimal) {
    const digitsOnly = raw.replace(/[^0-9]/g, "");
    if (!digitsOnly) return "";
    const normalized = digitsOnly.replace(/^0+(?=\d)/, "");
    return normalized.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  }

  let cleaned = "";
  let seenDot = false;
  for (const ch of raw) {
    if (ch >= "0" && ch <= "9") {
      cleaned += ch;
    } else if (ch === "." && !seenDot) {
      seenDot = true;
      cleaned += ".";
    }
  }
  if (!cleaned) return "";

  const hasTrailingDot = cleaned.endsWith(".");
  const dotIndex = cleaned.indexOf(".");
  const intPartRaw = dotIndex >= 0 ? cleaned.slice(0, dotIndex) : cleaned;
  const decPart = dotIndex >= 0 ? cleaned.slice(dotIndex + 1) : "";

  const normalizedInt = (intPartRaw || (seenDot ? "0" : "")).replace(
    /^0+(?=\d)/,
    "",
  );
  const formattedInt = normalizedInt.replace(/\B(?=(\d{3})+(?!\d))/g, ",");

  if (seenDot) {
    return hasTrailingDot ? `${formattedInt}.` : `${formattedInt}.${decPart}`;
  }
  return formattedInt;
}

/**
 * Parses a numeric string (possibly containing `,` thousand separators) into a
 * finite number, or `null` when empty or invalid.
 */
export function parseFormattedNumber(
  raw: string | number | null | undefined,
): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === "number") {
    return Number.isFinite(raw) ? raw : null;
  }
  const stripped = raw.replace(/,/g, "").trim();
  if (!stripped) return null;
  const parsed = Number(stripped);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Formats a finite number with `,` thousand separators using `en-US` grouping.
 */
export function formatNumberWithSeparators(value: number): string {
  if (!Number.isFinite(value)) return "";
  return value.toLocaleString("en-US", { maximumFractionDigits: 6 });
}

/**
 * Ensures any salary range string (or structured `salaryMin`/`salaryMax` fallback)
 * renders large numbers with `,` thousand separators without double-formatting
 * strings that already contain separators or decimals.
 */
export function formatSalaryRangeDisplay(
  salaryRange?: string | null,
  fallback?: {
    salaryMin?: number | null;
    salaryMax?: number | null;
    salaryCurrency?: string | null;
  },
): string {
  const trimmed = salaryRange?.trim() ?? "";
  if (trimmed) {
    if (/negotiable/i.test(trimmed)) {
      return trimmed;
    }
    return trimmed.replace(MILLION_AND_THOUSAND_PATTERN, (digits) =>
      digits.replace(/\B(?=(\d{3})+(?!\d))/g, ","),
    );
  }

  const min = fallback?.salaryMin;
  const max = fallback?.salaryMax;
  if (min == null && max == null) {
    return "";
  }
  const curSuffix = fallback?.salaryCurrency
    ? ` ${fallback.salaryCurrency}`
    : "";
  if (min != null && max != null) {
    return `${formatNumberWithSeparators(min)} - ${formatNumberWithSeparators(max)}${curSuffix}`;
  }
  const single = min ?? max;
  return single != null
    ? `${formatNumberWithSeparators(single)}${curSuffix}`
    : "";
}

/**
 * Builds a consistently formatted salary range string from wizard form fields.
 */
export function buildFormattedSalaryRange(params: {
  negotiable: boolean;
  minSalary: string;
  maxSalary: string;
  currency?: string | null;
  salaryPer?: string | null;
}): string {
  if (params.negotiable) {
    return "Negotiable";
  }
  const minFormatted = formatNumericInputWithSeparators(params.minSalary);
  const maxFormatted = formatNumericInputWithSeparators(params.maxSalary);
  if (!minFormatted && !maxFormatted) {
    return "";
  }
  const cur = params.currency ? `${params.currency} ` : "";
  const per = params.salaryPer ? ` / ${params.salaryPer.toLowerCase()}` : "";
  const rangePart =
    minFormatted && maxFormatted
      ? `${minFormatted} - ${maxFormatted}`
      : minFormatted || maxFormatted;
  return `${cur}${rangePart}${per}`.trim();
}
