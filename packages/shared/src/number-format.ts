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
