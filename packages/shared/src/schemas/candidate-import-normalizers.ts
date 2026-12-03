import { Gender } from "../candidates";
import { foldVietnameseAccents, splitFullNameByOrder } from "../person-name";
import { SourcingChannel } from "../sourcing";
import type { CandidateImportFieldKey } from "./candidate-import.schema";

export { splitFullNameByOrder };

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
