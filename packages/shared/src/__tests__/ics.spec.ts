import { describe, expect, it } from "vitest";
import {
  buildInterviewIcs,
  buildInterviewIcsAttachment,
  escapeIcsText,
  foldIcsLine,
  sanitizeIcsMailto,
  sanitizeIcsParamValue,
} from "../ics";

function unfoldIcs(raw: string): string {
  return raw.replace(/\r\n /g, "");
}

describe("RFC 5545 ICS calendar generator", () => {
  it("escapes text delimiters and sanitizes parameter values and mailto addresses", () => {
    expect(escapeIcsText("Line 1\r\nLine 2; a, b\\c")).toBe(
      "Line 1\\nLine 2\\; a\\, b\\\\c",
    );
    expect(sanitizeIcsParamValue('HR "Team"\r\nX-EVIL:1;foo\\bar')).toBe(
      "HR Team X-EVIL1foobar",
    );
    expect(sanitizeIcsMailto("hr@haihire.vn")).toBe("hr@haihire.vn");
    expect(sanitizeIcsMailto("hr@haihire.vn\r\nBcc:evil@x.com")).toBeNull();
    expect(sanitizeIcsMailto("not-an-email")).toBeNull();
  });

  it("folds lines at 75 UTF-8 octets without splitting Vietnamese multi-byte characters", () => {
    const longVietnamese =
      "SUMMARY:Phỏng vấn kỹ sư phần mềm cấp cao - Ứng viên Nguyễn Thị Phương Anh tại Hà Nội";
    const folded = foldIcsLine(longVietnamese);

    expect(folded).toContain("\r\n ");
    for (const part of folded.split("\r\n")) {
      expect(Buffer.byteLength(part, "utf-8")).toBeLessThanOrEqual(75);
    }
    const unfolded = unfoldIcs(folded);
    expect(unfolded).toBe(longVietnamese);
    expect(unfolded).not.toContain("\uFFFD");
  });

  it("builds valid REQUEST and CANCEL interview VCALENDAR payloads", () => {
    const startAt = new Date("2027-01-15T03:00:00.000Z");
    const dtstamp = new Date("2026-12-23T04:00:00.000Z");

    const reqAtt = buildInterviewIcsAttachment({
      interviewId: "intv-123",
      method: "REQUEST",
      sequence: 0,
      startAt,
      durationMinutes: 45,
      summary: "Interview: Senior Engineer — HaiHire",
      description: "Round: 1\nFormat: Google Meet",
      location: "https://meet.google.com/abc-defg-hij",
      organizerName: "HaiHire Corp",
      organizerEmail: "hr@haihire.vn",
      attendeeName: "Nguyen Van A",
      attendeeEmail: "a@example.com",
      dtstamp,
    });

    expect(reqAtt.filename).toBe("interview-invite.ics");
    expect(reqAtt.contentType).toBe(
      "text/calendar; charset=utf-8; method=REQUEST",
    );
    expect(reqAtt.content.endsWith("\r\n")).toBe(true);

    const unfoldedReq = unfoldIcs(reqAtt.content);
    expect(unfoldedReq).toContain("BEGIN:VCALENDAR\r\n");
    expect(unfoldedReq).toContain("METHOD:REQUEST\r\n");
    expect(unfoldedReq).toContain("UID:interview-intv-123@haihire\r\n");
    expect(unfoldedReq).toContain("DTSTAMP:20261223T040000Z\r\n");
    expect(unfoldedReq).toContain("DTSTART:20270115T030000Z\r\n");
    expect(unfoldedReq).toContain("DTEND:20270115T034500Z\r\n");
    expect(unfoldedReq).toContain("SEQUENCE:0\r\n");
    expect(unfoldedReq).toContain("STATUS:CONFIRMED\r\n");
    expect(unfoldedReq).toContain(
      'ORGANIZER;CN="HaiHire Corp":mailto:hr@haihire.vn\r\n',
    );
    expect(unfoldedReq).toContain(
      'ATTENDEE;CN="Nguyen Van A";ROLE=REQ-PARTICIPANT;PARTSTAT=NEEDS-ACTION;RSVP=TRUE:mailto:a@example.com\r\n',
    );
    expect(unfoldedReq).toContain(
      "DESCRIPTION:Round: 1\\nFormat: Google Meet\r\n",
    );

    const cancelAtt = buildInterviewIcsAttachment({
      interviewId: "intv-123",
      method: "CANCEL",
      sequence: 2,
      startAt,
      summary: "[Canceled] Interview: Senior Engineer — HaiHire",
      organizerName: "HaiHire Corp",
      organizerEmail: "hr@haihire.vn",
      attendeeName: "Nguyen Van A",
      attendeeEmail: "a@example.com",
      dtstamp,
    });

    expect(cancelAtt.filename).toBe("interview-cancel.ics");
    expect(cancelAtt.contentType).toBe(
      "text/calendar; charset=utf-8; method=CANCEL",
    );
    const unfoldedCancel = unfoldIcs(cancelAtt.content);
    expect(unfoldedCancel).toContain("METHOD:CANCEL\r\n");
    expect(unfoldedCancel).toContain("STATUS:CANCELLED\r\n");
    expect(unfoldedCancel).toContain("SEQUENCE:2\r\n");
    expect(unfoldedCancel).toContain(
      'ATTENDEE;CN="Nguyen Van A";ROLE=REQ-PARTICIPANT:mailto:a@example.com\r\n',
    );
    expect(unfoldedCancel).not.toContain("RSVP=TRUE");
    expect(unfoldedCancel).not.toContain("PARTSTAT=NEEDS-ACTION");
  });

  it("throws on invalid startAt timestamps", () => {
    expect(() =>
      buildInterviewIcs({
        interviewId: "bad-1",
        method: "REQUEST",
        sequence: 0,
        startAt: "not-a-date",
        summary: "Invalid",
      }),
    ).toThrow(/Invalid interview startAt/);
  });
});
