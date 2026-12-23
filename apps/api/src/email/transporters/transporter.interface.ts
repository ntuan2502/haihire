export interface EmailAttachment {
  filename: string;
  content: string;
  contentType: string;
  method?: "REQUEST" | "CANCEL";
}

export interface EmailSendPayload {
  from: string;
  to: string;
  subject: string;
  html: string;
  text?: string;
  attachments?: EmailAttachment[];
}

export interface EmailSendResult {
  success: boolean;
  status: "SENT" | "SIMULATED" | "FAILED";
  messageId?: string;
  error?: string;
}

export interface IEmailTransporter {
  send(payload: EmailSendPayload): Promise<EmailSendResult>;
}

export interface TransporterConfig {
  provider: "SIMULATED" | "SMTP" | "RESEND" | "SENDGRID" | string;
  fromName: string;
  fromEmail: string;
  smtpHost?: string | null;
  smtpPort?: number | null;
  smtpUser?: string | null;
  smtpPass?: string | null;
  smtpSecure?: boolean;
  allowLocalDevSmtp?: boolean;
  resendApiKey?: string | null;
  sendgridApiKey?: string | null;
}
