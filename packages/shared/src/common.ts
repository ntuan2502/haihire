export interface PaginationParams {
  page?: number;
  limit?: number;
  search?: string;
}

export interface PaginatedResult<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export const PASSWORD_MIN_LENGTH = 6;

export const NOTE_CONTENT_MAX_LENGTH = 5000;

export const RICH_TEXT_ALLOWED_TAGS = [
  "p",
  "br",
  "strong",
  "b",
  "em",
  "i",
  "u",
  "s",
  "h2",
  "h3",
  "ul",
  "ol",
  "li",
  "blockquote",
  "a",
] as const;

export const RICH_TEXT_ALLOWED_SCHEMES = ["http", "https", "mailto"] as const;

export const ACTIVITY_TYPES = [
  "APPLIED",
  "STAGE_CHANGED",
  "EMAIL_SENT",
  "INTERVIEW_SCHEDULED",
  "INTERVIEW_UPDATED",
  "SCORECARD_SUBMITTED",
  "NOTE_ADDED",
] as const;

export type ActivityType = (typeof ACTIVITY_TYPES)[number];

export interface ActivityEvent {
  id: string;
  candidateId: string;
  applicationId?: string;
  type: ActivityType;
  title: string;
  description: string;
  actorName: string;
  actorRole?: string;
  timestamp: string;
  metadata?: Record<string, unknown>;
}

/**
 * Fixes latin1-mangled UTF-8 mojibake strings across both browser and Node runtimes.
 */
export function fixUtf8String(str?: string | null): string {
  if (!str) return "";
  try {
    const bytes = new Uint8Array(
      str.split("").map((c) => c.charCodeAt(0) & 0xff),
    );
    const decoded = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
    if (decoded && !decoded.includes("\ufffd") && decoded !== str) {
      return decoded.normalize("NFC");
    }
  } catch {
    // ignore decoding failures and normalize original input
  }
  return str.normalize("NFC");
}
