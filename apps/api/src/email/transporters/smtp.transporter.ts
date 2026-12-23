import { Logger } from "@nestjs/common";
import nodemailer, { type Transporter } from "nodemailer";
import type SMTPTransport from "nodemailer/lib/smtp-transport";
import { createConnection } from "node:net";
import {
  lookupPublicAddress,
  validatePublicHost,
} from "../../common/network.util";
import { env } from "../../config/env";
import type {
  EmailSendPayload,
  EmailSendResult,
  IEmailTransporter,
  TransporterConfig,
} from "./transporter.interface";

const DEV_MAILPIT_HOSTS = new Set(["localhost", "127.0.0.1", "mailpit"]);
const DEV_MAILPIT_PORT = 1025;
const UNSAFE_HOST_PATTERN = /:\/\/|[/?#@\s]/;

function normalizeSmtpHost(host?: string | null): string {
  return (host || "")
    .trim()
    .toLowerCase()
    .replace(/^\[|\]$|\.$/g, "");
}

function getAllowedPrivateSmtpHosts(): Set<string> {
  const raw = env.SMTP_ALLOWED_PRIVATE_HOSTS || "";
  return new Set(
    raw
      .split(",")
      .map((entry) => entry.trim())
      .filter((entry) => entry.length > 0 && !UNSAFE_HOST_PATTERN.test(entry))
      .map((entry) => normalizeSmtpHost(entry))
      .filter((entry) => entry.length > 0),
  );
}

export function isAllowedPrivateSmtpHost(host?: string | null): boolean {
  const trimmed = (host || "").trim();
  if (!trimmed || UNSAFE_HOST_PATTERN.test(trimmed)) {
    return false;
  }
  const normalizedHost = normalizeSmtpHost(trimmed);
  if (!normalizedHost) return false;
  return getAllowedPrivateSmtpHosts().has(normalizedHost);
}

export function isAllowedDevMailpitSmtp(
  host?: string | null,
  port?: number | null,
): boolean {
  if (env.NODE_ENV !== "development") {
    return false;
  }
  const trimmed = (host || "").trim();
  if (
    !trimmed ||
    UNSAFE_HOST_PATTERN.test(trimmed) ||
    port !== DEV_MAILPIT_PORT
  ) {
    return false;
  }
  const normalizedHost = normalizeSmtpHost(trimmed);
  return (
    DEV_MAILPIT_HOSTS.has(normalizedHost) ||
    isAllowedPrivateSmtpHost(normalizedHost)
  );
}

export class SmtpTransporter implements IEmailTransporter {
  private readonly logger = new Logger(SmtpTransporter.name);
  private transporter: Transporter;
  private readonly hostValidationError: string | null = null;

  constructor(config: TransporterConfig) {
    const rawHost = (config.smtpHost || "").trim();
    const port = config.smtpPort || 587;
    const isAllowedLocalDevMailpit = Boolean(
      config.allowLocalDevSmtp && isAllowedDevMailpitSmtp(rawHost, port),
    );
    const isAllowedPrivate =
      isAllowedLocalDevMailpit || isAllowedPrivateSmtpHost(rawHost);
    this.hostValidationError = isAllowedPrivate
      ? null
      : validatePublicHost(rawHost);

    // Port 465 → implicit SSL/TLS (secure: true)
    // Port 587/25/custom → STARTTLS required unless implicit SSL is used
    const isImplicitSsl = !isAllowedLocalDevMailpit && port === 465;
    const secure = isAllowedLocalDevMailpit
      ? false
      : config.smtpSecure !== undefined
        ? config.smtpSecure && isImplicitSsl
        : isImplicitSsl;
    const requireTLS = isAllowedLocalDevMailpit ? false : !secure;

    const isProduction = env.NODE_ENV === "production";

    const transportOptions: SMTPTransport.Options = {
      host: rawHost,
      port,
      secure,
      requireTLS,
      ...(isAllowedLocalDevMailpit ? { ignoreTLS: true } : {}),
      ...(!isAllowedLocalDevMailpit || config.smtpUser || config.smtpPass
        ? {
            auth: {
              user: config.smtpUser || "",
              pass: config.smtpPass || "",
            },
          }
        : {}),
      ...(!isAllowedPrivate
        ? {
            getSocket: (_options, callback) => {
              const socket = createConnection({
                host: rawHost,
                port,
                lookup: lookupPublicAddress,
              });
              const onError = (error: Error) => {
                socket.destroy();
                callback(error, undefined);
              };
              socket.setTimeout(5000, () =>
                socket.destroy(new Error("SMTP connection timed out")),
              );
              socket.once("error", onError);
              socket.once("connect", () => {
                socket.setTimeout(0);
                socket.removeListener("error", onError);
                // Nodemailer upgrades this raw socket for implicit TLS or STARTTLS,
                // retaining rawHost for SNI and certificate hostname verification.
                callback(null, { connection: socket });
              });
            },
          }
        : {}),
      tls: {
        // Enforce valid TLS certificate in production, allow self-signed in dev/test
        rejectUnauthorized: isProduction,
        minVersion: "TLSv1.2",
      },
      connectionTimeout: 5000,
      greetingTimeout: 5000,
      socketTimeout: 10000,
    };

    this.transporter = nodemailer.createTransport(transportOptions);
  }

  async send(payload: EmailSendPayload): Promise<EmailSendResult> {
    if (this.hostValidationError) {
      const errorMessage = `SMTP destination rejected: ${this.hostValidationError}`;
      this.logger.error(`[SMTP EMAIL FAILED] Error: ${errorMessage}`);
      return {
        success: false,
        status: "FAILED",
        error: errorMessage,
      };
    }

    try {
      const calendarAttachment = payload.attachments?.find(
        (att) => att.method === "REQUEST" || att.method === "CANCEL",
      );
      const otherAttachments = payload.attachments?.filter(
        (att) => att !== calendarAttachment,
      );
      const info = await this.transporter.sendMail({
        from: payload.from,
        to: payload.to,
        subject: payload.subject,
        html: payload.html,
        ...(payload.text ? { text: payload.text } : {}),
        ...(calendarAttachment && calendarAttachment.method
          ? {
              icalEvent: {
                filename: calendarAttachment.filename,
                method: calendarAttachment.method,
                content: calendarAttachment.content,
              },
            }
          : {}),
        ...(otherAttachments?.length
          ? {
              attachments: otherAttachments.map((att) => ({
                filename: att.filename,
                content: att.content,
                contentType: att.contentType,
                contentDisposition: "attachment" as const,
              })),
            }
          : {}),
      });
      this.logger.log(
        `[SMTP EMAIL SENT] Message ID: ${info.messageId} | To: ${payload.to}`,
      );
      return {
        success: true,
        status: "SENT",
        messageId: info.messageId,
      };
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : String(err);
      this.logger.error(`[SMTP EMAIL FAILED] Error: ${errorMessage}`);
      return {
        success: false,
        status: "FAILED",
        error: errorMessage,
      };
    }
  }
}
