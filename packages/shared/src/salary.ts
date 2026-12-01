const MILLION_AND_THOUSAND_PATTERN = /(?<![.,\d])\d{4,}(?![,\d])/g;

export const SalaryPeriod = {
  YEAR: "YEAR",
  MONTH: "MONTH",
  HOUR: "HOUR",
} as const;
export type SalaryPeriod = (typeof SalaryPeriod)[keyof typeof SalaryPeriod];

export const SALARY_PERIOD_ORDER: readonly SalaryPeriod[] = [
  SalaryPeriod.YEAR,
  SalaryPeriod.MONTH,
  SalaryPeriod.HOUR,
];

export interface SalaryInput {
  salaryRange?: string | null;
  salaryMin?: number | null;
  salaryMax?: number | null;
  salaryCurrency?: string | null;
  salaryPeriod?: SalaryPeriod | string | null;
  salaryNegotiable?: boolean | null;
}

export type SalaryDescriptor =
  | { kind: "negotiable" }
  | {
      kind: "range";
      min: number | null;
      max: number | null;
      currency: string | null;
      period: SalaryPeriod | null;
    }
  | { kind: "custom"; text: string }
  | null;

export interface SalaryFormatLabels {
  negotiable: string;
  periods: Record<SalaryPeriod, string>;
  /** Template string or formatter combining formatted amount and period label, e.g. "{amount} {period}". */
  withPeriod: string | ((amount: string, period: string) => string);
}

const PERIOD_TOKEN_MATCHERS: ReadonlyArray<{
  pattern: RegExp;
  period: SalaryPeriod;
}> = [
  {
    pattern: /(?<!\p{L})(year|yearly|annual|annually|yr|năm)(?!\p{L})/iu,
    period: SalaryPeriod.YEAR,
  },
  {
    pattern: /(?<!\p{L})(month|monthly|mo|tháng)(?!\p{L})/iu,
    period: SalaryPeriod.MONTH,
  },
  {
    pattern: /(?<!\p{L})(hour|hourly|hr|giờ)(?!\p{L})/iu,
    period: SalaryPeriod.HOUR,
  },
];

const CURRENCY_MATCHERS: ReadonlyArray<{
  pattern: RegExp;
  currency: string;
}> = [
  { pattern: /(?:\bVND\b|₫)/i, currency: "VND" },
  { pattern: /(?:\bEUR\b|€)/i, currency: "EUR" },
  { pattern: /\bNOK\b/i, currency: "NOK" },
  { pattern: /(?:\bGBP\b|£)/i, currency: "GBP" },
  { pattern: /\bSGD\b/i, currency: "SGD" },
  { pattern: /(?:\bJPY\b|¥|￥)/i, currency: "JPY" },
  { pattern: /(?:\bUSD\b|\$)/i, currency: "USD" },
];

const NEGOTIABLE_EXACT_PATTERN =
  /^\s*(?:negotiable|thỏa\s*thuận|thoả\s*thuận)\s*$/i;

const CURRENCY_STRIP_PATTERN =
  /(?:\b(?:VND|EUR|NOK|GBP|SGD|JPY|USD)\b|[₫€£¥￥$])/gi;

const PERIOD_SUFFIX_PATTERN =
  /\/\s*(year|yearly|annual|annually|yr|năm|month|monthly|mo|tháng|hour|hourly|hr|giờ)\s*$/iu;

const DEFAULT_SALARY_LABELS: SalaryFormatLabels = {
  negotiable: "Negotiable",
  periods: {
    YEAR: "/ year",
    MONTH: "/ month",
    HOUR: "/ hour",
  },
  withPeriod: "{amount} {period}",
};

/**
 * Normalizes any legacy or canonical period token into a `SalaryPeriod` enum value.
 */
export function normalizeSalaryPeriod(
  raw?: string | null,
): SalaryPeriod | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const upper = trimmed.toUpperCase();
  if (
    upper === SalaryPeriod.YEAR ||
    upper === SalaryPeriod.MONTH ||
    upper === SalaryPeriod.HOUR
  ) {
    return upper as SalaryPeriod;
  }
  for (const matcher of PERIOD_TOKEN_MATCHERS) {
    if (matcher.pattern.test(trimmed)) {
      return matcher.period;
    }
  }
  return null;
}

function detectCurrency(text: string): string | null {
  for (const matcher of CURRENCY_MATCHERS) {
    if (matcher.pattern.test(text)) {
      return matcher.currency;
    }
  }
  return null;
}

function formatSalaryNumbersInText(text: string): string {
  return text.replace(MILLION_AND_THOUSAND_PATTERN, (digits) =>
    digits.replace(/\B(?=(\d{3})+(?!\d))/g, ","),
  );
}

function parseRangeSegment(rawSalaryRange: string): {
  negotiable: boolean;
  min: number | null;
  max: number | null;
  currency: string | null;
  period: SalaryPeriod | null;
  isStandardRange: boolean;
} {
  const trimmed = rawSalaryRange.trim();
  if (!trimmed) {
    return {
      negotiable: false,
      min: null,
      max: null,
      currency: null,
      period: null,
      isStandardRange: false,
    };
  }
  if (NEGOTIABLE_EXACT_PATTERN.test(trimmed)) {
    return {
      negotiable: true,
      min: null,
      max: null,
      currency: null,
      period: null,
      isStandardRange: true,
    };
  }

  let period: SalaryPeriod | null = null;
  let body = trimmed;
  const slashMatch = trimmed.match(PERIOD_SUFFIX_PATTERN);
  if (slashMatch) {
    period = normalizeSalaryPeriod(slashMatch[1]);
    body = trimmed.slice(0, slashMatch.index).trim();
  }

  const currency = detectCurrency(body);
  const bodyWithoutCurrency = body.replace(CURRENCY_STRIP_PATTERN, " ").trim();
  const standardNumbersMatch = bodyWithoutCurrency.match(
    /^(\d[\d,]*(?:\.\d+)?)(?:\s*[-–]\s*(\d[\d,]*(?:\.\d+)?))?\s*$/,
  );

  if (!standardNumbersMatch) {
    return {
      negotiable: false,
      min: null,
      max: null,
      currency,
      period,
      isStandardRange: false,
    };
  }

  const min = parseFormattedNumber(standardNumbersMatch[1]);
  const max = standardNumbersMatch[2]
    ? parseFormattedNumber(standardNumbersMatch[2])
    : null;

  return {
    negotiable: false,
    min,
    max,
    currency,
    period,
    isStandardRange: min != null || max != null,
  };
}

export interface FormatNumericInputOptions {
  allowDecimal?: boolean;
  allowNegative?: boolean;
  allowExponent?: boolean;
  decimalSeparator?: "." | ",";
}

/**
 * Resolves the active decimal separator (`"."` or `","`) for a BCP-47 locale tag.
 */
export function getLocaleDecimalSeparator(locale?: string): "." | "," {
  if (!locale) return ".";
  try {
    const decimalPart = new Intl.NumberFormat(locale)
      .formatToParts(1.1)
      .find((part) => part.type === "decimal")?.value;
    return decimalPart === "," ? "," : ".";
  } catch {
    return ".";
  }
}

function sanitizeDecimalInput(input: string, decSep: "." | ","): string {
  const groupSep: "." | "," = decSep === "," ? "." : ",";
  let source = input;

  // Normalize pasted numbers formatted with the opposite convention
  // (e.g. "1,000.5" when decimalSeparator is "," -> "1000,5").
  if (source.includes(",") && source.includes(".")) {
    const lastDec = source.lastIndexOf(decSep);
    const lastGroup = source.lastIndexOf(groupSep);
    if (
      lastGroup > lastDec &&
      source.indexOf(groupSep, lastDec + 1) === lastGroup
    ) {
      source =
        source.slice(0, lastGroup).replace(/[.,]/g, "") +
        decSep +
        source.slice(lastGroup + 1);
    }
  } else if (!source.includes(groupSep)) {
    const multiGroupPattern =
      decSep === "," ? /^\d{1,3}(?:,\d{3}){2,}$/ : /^\d{1,3}(?:\.\d{3}){2,}$/;
    if (multiGroupPattern.test(source.trim())) {
      source = source.split(decSep).join("");
    }
  }

  let cleaned = "";
  let seenDec = false;
  for (const ch of source) {
    if (ch >= "0" && ch <= "9") {
      cleaned += ch;
    } else if (ch === decSep && !seenDec) {
      seenDec = true;
      cleaned += decSep;
    }
  }
  return cleaned;
}

function normalizeUnsignedIntLeadingZeros(
  intPart: string,
  forceZeroIfEmpty: boolean,
): string {
  const base = intPart || (forceZeroIfEmpty ? "0" : "");
  return base.replace(/^0+(?=\d)/, "");
}

/**
 * Formats raw numeric user input with thousand separators while preserving
 * optional signs, locale decimal separators, and scientific exponent notation.
 */
export function formatNumericInputWithSeparators(
  raw: string,
  options?: FormatNumericInputOptions,
): string {
  const allowDecimal = options?.allowDecimal ?? false;
  const allowNegative = options?.allowNegative ?? false;
  const allowExponent = options?.allowExponent ?? false;
  const decSep: "." | "," = options?.decimalSeparator ?? ".";
  const groupSep: "." | "," = decSep === "," ? "." : ",";
  if (!raw) return "";

  const isNegative = allowNegative && raw.trimStart().startsWith("-");
  const unsigned = isNegative ? raw.trimStart().slice(1) : raw;

  if (!allowDecimal) {
    const digitsOnly = unsigned.replace(/[^0-9]/g, "");
    if (!digitsOnly) return isNegative ? "-" : "";
    const normalized = digitsOnly.replace(/^0+(?=\d)/, "");
    const formatted = normalized.replace(/\B(?=(\d{3})+(?!\d))/g, groupSep);
    return isNegative ? `-${formatted}` : formatted;
  }

  if (allowExponent) {
    const expIdx = unsigned.search(/[eE]/);
    if (expIdx >= 0) {
      const mantissaRaw = unsigned.slice(0, expIdx);
      if (/\d/.test(mantissaRaw)) {
        const cleanedMantissa = sanitizeDecimalInput(mantissaRaw, decSep);
        if (cleanedMantissa) {
          const decIdx = cleanedMantissa.indexOf(decSep);
          const intRaw =
            decIdx >= 0 ? cleanedMantissa.slice(0, decIdx) : cleanedMantissa;
          const decPart = decIdx >= 0 ? cleanedMantissa.slice(decIdx + 1) : "";
          const normInt = normalizeUnsignedIntLeadingZeros(intRaw, decIdx >= 0);
          const mantissa =
            decIdx >= 0 ? `${normInt}${decSep}${decPart}` : normInt;

          const expChar = unsigned[expIdx];
          const expRest = unsigned.slice(expIdx + 1).trimStart();
          const expSign =
            expRest.startsWith("+") || expRest.startsWith("-")
              ? expRest[0]
              : "";
          const expDigits = expRest
            .slice(expSign ? 1 : 0)
            .replace(/[^0-9]/g, "");
          return `${isNegative ? "-" : ""}${mantissa}${expChar}${expSign}${expDigits}`;
        }
      }
    }
  }

  const cleaned = sanitizeDecimalInput(unsigned, decSep);
  if (!cleaned) return isNegative ? "-" : "";

  const hasTrailingDec = cleaned.endsWith(decSep);
  const decIndex = cleaned.indexOf(decSep);
  const intPartRaw = decIndex >= 0 ? cleaned.slice(0, decIndex) : cleaned;
  const decPart = decIndex >= 0 ? cleaned.slice(decIndex + 1) : "";

  const normalizedInt = normalizeUnsignedIntLeadingZeros(
    intPartRaw,
    decIndex >= 0,
  );
  const formattedInt = normalizedInt.replace(/\B(?=(\d{3})+(?!\d))/g, groupSep);

  const formatted =
    decIndex >= 0
      ? hasTrailingDec
        ? `${formattedInt}${decSep}`
        : `${formattedInt}${decSep}${decPart}`
      : formattedInt;
  return isNegative ? `-${formatted}` : formatted;
}

/**
 * Converts a formatted numeric input string between decimal-dot and
 * decimal-comma conventions without altering the represented numeric value or
 * rounding fractional digits.
 */
export function convertFormattedNumericInputSeparator(
  raw: string,
  fromDecSep: "." | ",",
  toDecSep: "." | ",",
): string {
  if (!raw || fromDecSep === toDecSep) return raw;
  const fromGroupSep: "." | "," = fromDecSep === "," ? "." : ",";
  const toGroupSep: "." | "," = toDecSep === "," ? "." : ",";

  const trimmed = raw.trimStart();
  const isNegative = trimmed.startsWith("-");
  const unsigned = isNegative ? trimmed.slice(1) : raw;
  if (!unsigned) return raw;

  const expIdx = unsigned.search(/[eE]/);
  if (expIdx >= 0) {
    const mantissaRaw = unsigned.slice(0, expIdx);
    const convertedMantissa = mantissaRaw
      .split(fromGroupSep)
      .join("")
      .split(fromDecSep)
      .join(toDecSep);
    return `${isNegative ? "-" : ""}${convertedMantissa}${unsigned.slice(expIdx)}`;
  }

  const decIdx = unsigned.indexOf(fromDecSep);
  const hasDecSep = decIdx >= 0;
  const intPartRaw = hasDecSep ? unsigned.slice(0, decIdx) : unsigned;
  const decPart = hasDecSep ? unsigned.slice(decIdx + 1) : "";
  const intDigits = intPartRaw.split(fromGroupSep).join("");
  const groupedInt = intDigits.replace(/\B(?=(\d{3})+(?!\d))/g, toGroupSep);

  return `${isNegative ? "-" : ""}${groupedInt}${hasDecSep ? `${toDecSep}${decPart}` : ""}`;
}

/**
 * Parses a numeric string (with locale thousand/decimal separators or
 * scientific notation) into a finite number, or `null` when empty or invalid.
 */
export function parseFormattedNumber(
  raw: string | number | null | undefined,
  options?: { decimalSeparator?: "." | "," },
): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === "number") {
    return Number.isFinite(raw) ? raw : null;
  }
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const decSep: "." | "," = options?.decimalSeparator ?? ".";
  const normalized =
    decSep === ","
      ? trimmed.replace(/\./g, "").replace(/,/g, ".")
      : trimmed.replace(/,/g, "");
  if (!normalized) return null;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Formats a finite number with thousand separators and up to 6 fractional
 * digits using the active decimal convention (`"."` for `en-US`, `","` for `vi-VN`).
 */
export function formatNumberWithSeparators(
  value: number,
  options?: { locale?: string; decimalSeparator?: "." | "," },
): string {
  if (!Number.isFinite(value)) return "";
  const decSep =
    options?.decimalSeparator ??
    (options?.locale ? getLocaleDecimalSeparator(options.locale) : ".");
  return value.toLocaleString(decSep === "," ? "vi-VN" : "en-US", {
    maximumFractionDigits: 6,
  });
}

/**
 * Parses either structured job salary columns or a legacy `salaryRange` string
 * into a language-agnostic canonical `SalaryDescriptor`.
 */
export function parseSalaryDescriptor(
  input: SalaryInput | string | null | undefined,
): SalaryDescriptor {
  if (!input) return null;

  const normalized: SalaryInput =
    typeof input === "string" ? { salaryRange: input } : input;

  if (normalized.salaryNegotiable === true) {
    return { kind: "negotiable" };
  }

  const trimmedRange = normalized.salaryRange?.trim() ?? "";
  const fromRange = trimmedRange
    ? parseRangeSegment(trimmedRange)
    : {
        negotiable: false,
        min: null,
        max: null,
        currency: null,
        period: null,
        isStandardRange: false,
      };

  const explicitMin =
    normalized.salaryMin != null && Number.isFinite(normalized.salaryMin)
      ? normalized.salaryMin
      : null;
  const explicitMax =
    normalized.salaryMax != null && Number.isFinite(normalized.salaryMax)
      ? normalized.salaryMax
      : null;

  if (explicitMin !== null || explicitMax !== null) {
    return {
      kind: "range",
      min: explicitMin,
      max: explicitMax,
      currency: normalized.salaryCurrency?.trim() || fromRange.currency || null,
      period:
        normalizeSalaryPeriod(normalized.salaryPeriod) ||
        fromRange.period ||
        null,
    };
  }

  if (fromRange.negotiable) {
    return { kind: "negotiable" };
  }

  if (
    fromRange.isStandardRange &&
    (fromRange.min !== null || fromRange.max !== null)
  ) {
    return {
      kind: "range",
      min: fromRange.min,
      max: fromRange.max,
      currency: normalized.salaryCurrency?.trim() || fromRange.currency || null,
      period:
        normalizeSalaryPeriod(normalized.salaryPeriod) ||
        fromRange.period ||
        null,
    };
  }

  if (trimmedRange) {
    return {
      kind: "custom",
      text: formatSalaryNumbersInText(trimmedRange),
    };
  }

  return null;
}

/**
 * Renders a canonical `SalaryDescriptor` using caller-supplied locale labels
 * without branching on specific language codes.
 */
export function formatSalaryDescriptor(
  descriptor: SalaryDescriptor,
  labels: SalaryFormatLabels,
): string {
  if (!descriptor) return "";
  if (descriptor.kind === "negotiable") return labels.negotiable;
  if (descriptor.kind === "custom") return descriptor.text;

  const { min, max, currency, period } = descriptor;
  let rangePart = "";
  if (min !== null && max !== null && min !== max) {
    rangePart = `${formatNumberWithSeparators(min)} - ${formatNumberWithSeparators(max)}`;
  } else {
    const single = min ?? max;
    if (single !== null) {
      rangePart = formatNumberWithSeparators(single);
    }
  }

  if (!rangePart) return "";

  const amountPart = currency ? `${currency} ${rangePart}` : rangePart;
  if (!period) return amountPart;

  const periodLabel = labels.periods[period];
  if (typeof labels.withPeriod === "function") {
    return labels.withPeriod(amountPart, periodLabel).trim();
  }
  return labels.withPeriod
    .replace("{amount}", amountPart)
    .replace("{period}", periodLabel)
    .trim();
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
    salaryPeriod?: SalaryPeriod | string | null;
    salaryNegotiable?: boolean | null;
  },
): string {
  const trimmed = salaryRange?.trim() ?? "";
  if (fallback?.salaryNegotiable) {
    return DEFAULT_SALARY_LABELS.negotiable;
  }
  if (trimmed) {
    if (/negotiable/i.test(trimmed)) {
      return trimmed;
    }
    return formatSalaryNumbersInText(trimmed);
  }

  const descriptor = parseSalaryDescriptor({
    salaryMin: fallback?.salaryMin ?? null,
    salaryMax: fallback?.salaryMax ?? null,
    salaryCurrency: fallback?.salaryCurrency ?? null,
    salaryPeriod: fallback?.salaryPeriod ?? null,
    salaryNegotiable: fallback?.salaryNegotiable ?? null,
  });
  return formatSalaryDescriptor(descriptor, DEFAULT_SALARY_LABELS);
}

/**
 * Builds a consistently formatted canonical salary range string from wizard form fields.
 */
export function buildFormattedSalaryRange(params: {
  negotiable: boolean;
  minSalary: string;
  maxSalary: string;
  currency?: string | null;
  salaryPer?: SalaryPeriod | string | null;
}): string {
  if (params.negotiable) {
    return DEFAULT_SALARY_LABELS.negotiable;
  }
  const minNum = parseFormattedNumber(params.minSalary);
  const maxNum = parseFormattedNumber(params.maxSalary);
  if (minNum === null && maxNum === null) {
    return "";
  }
  const normalizedPeriod = normalizeSalaryPeriod(params.salaryPer);
  return formatSalaryDescriptor(
    {
      kind: "range",
      min: minNum !== null ? Math.round(minNum) : null,
      max: maxNum !== null ? Math.round(maxNum) : null,
      currency: params.currency?.trim() || null,
      period: normalizedPeriod,
    },
    DEFAULT_SALARY_LABELS,
  );
}
