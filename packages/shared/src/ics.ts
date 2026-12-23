export type IcsMethod = "REQUEST" | "CANCEL";

export interface EmailCalendarAttachment {
  filename: string;
  content: string;
  contentType: string;
  method: IcsMethod;
}

export interface InterviewIcsParams {
  interviewId: string;
  method: IcsMethod;
  sequence: number;
  startAt: Date | string;
  durationMinutes?: number;
  summary: string;
  description?: string;
  location?: string;
  organizerName?: string;
  organizerEmail?: string;
  attendeeName?: string;
  attendeeEmail?: string;
  dtstamp?: Date;
}

const DEFAULT_DURATION_MINUTES = 60;
const MIN_DURATION_MINUTES = 15;
const MAX_DURATION_MINUTES = 480;
const MAX_OCTETS_PER_LINE = 75;
const UTF8_ENCODER = new TextEncoder();

function stripControlChars(input: string): string {
  // Remove ASCII control chars except tab (0x09), LF (0x0A), CR (0x0D)
  return input.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "");
}

/**
 * Formats a `Date` as an RFC 5545 UTC timestamp (`YYYYMMDDTHHMMSSZ`).
 */
export function formatIcsUtcDate(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    `${date.getUTCFullYear()}` +
    `${pad(date.getUTCMonth() + 1)}` +
    `${pad(date.getUTCDate())}T` +
    `${pad(date.getUTCHours())}` +
    `${pad(date.getUTCMinutes())}` +
    `${pad(date.getUTCSeconds())}Z`
  );
}

/**
 * Escapes RFC 5545 TEXT property values (`\`, `;`, `,`, newlines) and removes control chars.
 */
export function escapeIcsText(value: string): string {
  return stripControlChars(value)
    .replace(/\r\n|\r/g, "\n")
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\n/g, "\\n");
}

/**
 * Sanitizes parameter values used inside quoted iCalendar parameters (`CN="..."`)
 * to prevent parameter or line injection.
 */
export function sanitizeIcsParamValue(value: string): string {
  return value
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/[";:\\]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Validates and normalizes an email address for `mailto:` iCalendar fields.
 */
export function sanitizeIcsMailto(email?: string | null): string | null {
  if (!email) return null;
  const trimmed = email.trim();
  if (!trimmed || /[\s\r\n\u0000-\u001F\u007F:;,"<>]/.test(trimmed)) {
    return null;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    return null;
  }
  return trimmed;
}

function sanitizeUid(interviewId: string): string {
  const cleaned = interviewId.replace(/[^A-Za-z0-9._-]/g, "");
  return cleaned || "event";
}

/**
 * Folds an RFC 5545 content line at 75 UTF-8 octets without splitting multi-byte
 * Unicode code points (safe for Vietnamese diacritics and emoji).
 */
export function foldIcsLine(line: string): string {
  if (UTF8_ENCODER.encode(line).length <= MAX_OCTETS_PER_LINE) {
    return line;
  }

  const chunks: string[] = [];
  let current = "";
  let currentBytes = 0;
  let limit = MAX_OCTETS_PER_LINE;

  for (const char of line) {
    const charBytes = UTF8_ENCODER.encode(char).length;
    if (current.length > 0 && currentBytes + charBytes > limit) {
      chunks.push(current);
      current = char;
      currentBytes = charBytes;
      // Subsequent folded lines start with a single space (1 octet)
      limit = MAX_OCTETS_PER_LINE - 1;
    } else {
      current += char;
      currentBytes += charBytes;
    }
  }

  if (current.length > 0) {
    chunks.push(current);
  }

  return chunks.join("\r\n ");
}

/**
 * Builds an RFC 5545 compliant iCalendar (`VCALENDAR`) payload for interview
 * invitation (`REQUEST`) and cancellation (`CANCEL`) emails.
 */
export function buildInterviewIcs(params: InterviewIcsParams): string {
  const startDate =
    params.startAt instanceof Date
      ? new Date(params.startAt.getTime())
      : new Date(params.startAt);
  if (Number.isNaN(startDate.getTime())) {
    throw new Error("Invalid interview startAt timestamp for ICS generation.");
  }

  const rawDuration = params.durationMinutes ?? DEFAULT_DURATION_MINUTES;
  const durationMinutes = Number.isFinite(rawDuration)
    ? Math.min(
        MAX_DURATION_MINUTES,
        Math.max(MIN_DURATION_MINUTES, Math.round(rawDuration)),
      )
    : DEFAULT_DURATION_MINUTES;
  const endDate = new Date(startDate.getTime() + durationMinutes * 60_000);
  const dtstamp = params.dtstamp ?? new Date();
  const sequence = Number.isFinite(params.sequence)
    ? Math.max(0, Math.floor(params.sequence))
    : 0;
  const status = params.method === "CANCEL" ? "CANCELLED" : "CONFIRMED";

  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//HaiHire Enterprise ATS//Interview Calendar//EN",
    "CALSCALE:GREGORIAN",
    `METHOD:${params.method}`,
    "BEGIN:VEVENT",
    `UID:interview-${sanitizeUid(params.interviewId)}@haihire`,
    `DTSTAMP:${formatIcsUtcDate(dtstamp)}`,
    `DTSTART:${formatIcsUtcDate(startDate)}`,
    `DTEND:${formatIcsUtcDate(endDate)}`,
    `SEQUENCE:${sequence}`,
    `STATUS:${status}`,
    `SUMMARY:${escapeIcsText(params.summary.trim() || "Interview")}`,
  ];

  const description = params.description?.trim();
  if (description) {
    lines.push(`DESCRIPTION:${escapeIcsText(description)}`);
  }

  const location = params.location?.trim();
  if (location) {
    lines.push(`LOCATION:${escapeIcsText(location)}`);
  }

  const organizerEmail = sanitizeIcsMailto(params.organizerEmail);
  if (organizerEmail) {
    const organizerCn = params.organizerName
      ? sanitizeIcsParamValue(params.organizerName)
      : "";
    lines.push(
      organizerCn
        ? `ORGANIZER;CN="${organizerCn}":mailto:${organizerEmail}`
        : `ORGANIZER:mailto:${organizerEmail}`,
    );
  }

  const attendeeEmail = sanitizeIcsMailto(params.attendeeEmail);
  if (attendeeEmail) {
    const attendeeCn = params.attendeeName
      ? sanitizeIcsParamValue(params.attendeeName)
      : "";
    const cnPart = attendeeCn ? `;CN="${attendeeCn}"` : "";
    if (params.method === "REQUEST") {
      lines.push(
        `ATTENDEE${cnPart};ROLE=REQ-PARTICIPANT;PARTSTAT=NEEDS-ACTION;RSVP=TRUE:mailto:${attendeeEmail}`,
      );
    } else {
      lines.push(
        `ATTENDEE${cnPart};ROLE=REQ-PARTICIPANT:mailto:${attendeeEmail}`,
      );
    }
  }

  lines.push("END:VEVENT", "END:VCALENDAR");

  return `${lines.map(foldIcsLine).join("\r\n")}\r\n`;
}

/**
 * Convenience builder producing a typed calendar attachment ready for email transporters.
 */
export function buildInterviewIcsAttachment(
  params: InterviewIcsParams,
): EmailCalendarAttachment {
  return {
    filename:
      params.method === "CANCEL"
        ? "interview-cancel.ics"
        : "interview-invite.ics",
    content: buildInterviewIcs(params),
    contentType: `text/calendar; charset=utf-8; method=${params.method}`,
    method: params.method,
  };
}
