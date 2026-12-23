import { afterEach, describe, expect, it, vi } from "vitest";
import { SendGridTransporter } from "./sendgrid.transporter";

describe("SendGridTransporter", () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("sends HTML email via SendGrid REST API with parsed sender name & email", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 202,
      text: async () => "",
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    const transporter = new SendGridTransporter({
      provider: "SENDGRID",
      sendgridApiKey: "sg-secret-key",
      fromName: "HaiHire Team",
      fromEmail: "noreply@haihire.io",
    });

    const result = await transporter.send({
      to: "candidate@example.com",
      from: '"HaiHire Team" <noreply@haihire.io>',
      subject: "Interview Invitation",
      html: "<p>Welcome!</p>",
    });

    expect(result).toEqual({ success: true, status: "SENT" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.sendgrid.com/v3/mail/send");
    expect(init.method).toBe("POST");
    expect((init.headers as Record<string, string>).Authorization).toBe(
      "Bearer sg-secret-key",
    );
    const body = JSON.parse(String(init.body));
    expect(body.from).toEqual({
      email: "noreply@haihire.io",
      name: "HaiHire Team",
    });
    expect(body.personalizations[0].to[0].email).toBe("candidate@example.com");
  });

  it("handles bare sender email and SendGrid HTTP error responses", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 403,
      text: async () => "Forbidden sender identity",
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    const transporter = new SendGridTransporter({
      provider: "SENDGRID",
      sendgridApiKey: "bad-key",
      fromName: "HaiHire Team",
      fromEmail: "noreply@haihire.io",
    });

    const result = await transporter.send({
      to: "candidate@example.com",
      from: "noreply@haihire.io",
      subject: "Hello",
      html: "<p>Hi</p>",
    });

    expect(result).toEqual({
      success: false,
      status: "FAILED",
      error: "Forbidden sender identity",
    });
    const body = JSON.parse(
      String((fetchMock.mock.calls[0]?.[1] as RequestInit).body),
    );
    expect(body.from).toEqual({ email: "noreply@haihire.io" });
  });

  it("returns FAILED status gracefully when fetch throws network error", async () => {
    global.fetch = vi
      .fn()
      .mockRejectedValue(new Error("ECONNREFUSED")) as unknown as typeof fetch;

    const transporter = new SendGridTransporter({
      provider: "SENDGRID",
      sendgridApiKey: "sg-key",
      fromName: "HaiHire Team",
      fromEmail: "noreply@haihire.io",
    });

    const result = await transporter.send({
      to: "candidate@example.com",
      from: "<noreply@haihire.io>",
      subject: "Net Err",
      html: "<p>Test</p>",
    });

    expect(result).toEqual({
      success: false,
      status: "FAILED",
      error: "ECONNREFUSED",
    });
  });

  it("includes base64 attachments with disposition when provided", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 202,
      text: async () => "",
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    const transporter = new SendGridTransporter({
      provider: "SENDGRID",
      sendgridApiKey: "sg-key",
      fromName: "HaiHire Team",
      fromEmail: "noreply@haihire.io",
    });

    const ics = "BEGIN:VCALENDAR\r\nMETHOD:CANCEL\r\nEND:VCALENDAR\r\n";
    await transporter.send({
      to: "candidate@example.com",
      from: "HaiHire <noreply@haihire.io>",
      subject: "Canceled",
      html: "<p>Canceled</p>",
      attachments: [
        {
          filename: "interview-cancel.ics",
          content: ics,
          contentType: "text/calendar; charset=utf-8; method=CANCEL",
          method: "CANCEL",
        },
      ],
    });

    const body = JSON.parse(
      String((fetchMock.mock.calls[0]?.[1] as RequestInit).body),
    );
    expect(body.attachments).toEqual([
      {
        filename: "interview-cancel.ics",
        content: Buffer.from(ics, "utf-8").toString("base64"),
        type: "text/calendar; charset=utf-8; method=CANCEL",
        disposition: "attachment",
      },
    ]);
  });
});
