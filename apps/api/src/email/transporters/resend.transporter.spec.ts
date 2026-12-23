import { afterEach, describe, expect, it, vi } from "vitest";
import { ResendTransporter } from "./resend.transporter";

describe("ResendTransporter", () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("sends base64 attachments when provided and omits attachments when absent", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ id: "resend-1" }),
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    const transporter = new ResendTransporter({
      provider: "RESEND",
      resendApiKey: "re_test_key",
      fromName: "HaiHire",
      fromEmail: "hr@haihire.io",
    });

    const icsContent = "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nEND:VCALENDAR\r\n";
    const resWithAtt = await transporter.send({
      from: "HaiHire <hr@haihire.io>",
      to: "candidate@example.com",
      subject: "Interview Invite",
      html: "<p>See calendar</p>",
      attachments: [
        {
          filename: "interview-invite.ics",
          content: icsContent,
          contentType: "text/calendar; charset=utf-8; method=REQUEST",
          method: "REQUEST",
        },
      ],
    });
    expect(resWithAtt).toEqual({
      success: true,
      status: "SENT",
      messageId: "resend-1",
    });
    const bodyWithAtt = JSON.parse(
      String((fetchMock.mock.calls[0]?.[1] as RequestInit).body),
    );
    expect(bodyWithAtt.attachments).toEqual([
      {
        filename: "interview-invite.ics",
        content: Buffer.from(icsContent, "utf-8").toString("base64"),
        content_type: "text/calendar; charset=utf-8; method=REQUEST",
      },
    ]);

    await transporter.send({
      from: "HaiHire <hr@haihire.io>",
      to: "candidate@example.com",
      subject: "Plain",
      html: "<p>No attachment</p>",
    });
    const bodyWithoutAtt = JSON.parse(
      String((fetchMock.mock.calls[1]?.[1] as RequestInit).body),
    );
    expect(bodyWithoutAtt.attachments).toBeUndefined();
  });
});
