"use client";

import {
  EMAIL_SECRET_MAX_LENGTH,
  EMAIL_SMTP_HOST_MAX_LENGTH,
  EMAIL_SMTP_PORT_MAX,
  EMAIL_SMTP_PORT_MIN,
  EMAIL_SMTP_USER_MAX_LENGTH,
} from "@haihire/shared";
import { FieldError, PasswordInput } from "@/components/shared";
import { Input } from "@/components/ui/input";
import { useI18n } from "@/i18n";
import type { EmailSettings } from "@/lib/email-templates";

export type EmailSettingCredentialField =
  | "smtpHost"
  | "smtpPort"
  | "smtpUser"
  | "smtpPass"
  | "resendApiKey"
  | "sendgridApiKey";

export interface EmailProviderCredentialsFieldsProps {
  emailSettings: EmailSettings;
  fieldErrors: Partial<Record<EmailSettingCredentialField, string>>;
  clearFieldError: (field: EmailSettingCredentialField) => void;
  onChange: (updater: (previous: EmailSettings) => EmailSettings) => void;
}

/**
 * Provider-specific delivery credential fields (SMTP, Resend, SendGrid).
 */
export function EmailProviderCredentialsFields({
  emailSettings,
  fieldErrors,
  clearFieldError,
  onChange,
}: EmailProviderCredentialsFieldsProps) {
  const { t } = useI18n();

  if (emailSettings.provider === "SMTP") {
    return (
      <div className="pt-2 border-t border-border space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="sm:col-span-2">
            <label
              htmlFor="email-smtp-host"
              className="block text-xs font-medium text-foreground mb-1.5"
            >
              {t("email.smtpHost")}
            </label>
            <Input
              id="email-smtp-host"
              maxLength={EMAIL_SMTP_HOST_MAX_LENGTH}
              value={emailSettings.smtpHost ?? ""}
              aria-invalid={Boolean(fieldErrors.smtpHost)}
              aria-describedby={
                fieldErrors.smtpHost ? "email-smtp-host-error" : undefined
              }
              onChange={(e) => {
                clearFieldError("smtpHost");
                onChange((prev) => ({
                  ...prev,
                  smtpHost: e.target.value,
                }));
              }}
              placeholder={t("email.smtpHostPlaceholder")}
              className="h-9 text-xs"
            />
            <FieldError
              id="email-smtp-host-error"
              message={fieldErrors.smtpHost}
            />
          </div>

          <div>
            <label
              htmlFor="email-smtp-port"
              className="block text-xs font-medium text-foreground mb-1.5"
            >
              {t("email.smtpPort")}
            </label>
            <Input
              id="email-smtp-port"
              type="number"
              min={EMAIL_SMTP_PORT_MIN}
              max={EMAIL_SMTP_PORT_MAX}
              value={emailSettings.smtpPort ?? ""}
              aria-invalid={Boolean(fieldErrors.smtpPort)}
              aria-describedby={
                fieldErrors.smtpPort ? "email-smtp-port-error" : undefined
              }
              onChange={(e) => {
                clearFieldError("smtpPort");
                const raw = e.target.value.trim();
                const parsed =
                  raw === "" ? undefined : Number.parseInt(raw, 10);
                onChange((prev) => ({
                  ...prev,
                  smtpPort:
                    parsed !== undefined && !Number.isNaN(parsed)
                      ? parsed
                      : undefined,
                }));
              }}
              placeholder="587"
              className="h-9 text-xs tabular-nums"
            />
            <FieldError
              id="email-smtp-port-error"
              message={fieldErrors.smtpPort}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="email-smtp-user"
              className="block text-xs font-medium text-foreground mb-1.5"
            >
              {t("email.smtpUsername")}
            </label>
            <Input
              id="email-smtp-user"
              maxLength={EMAIL_SMTP_USER_MAX_LENGTH}
              value={emailSettings.smtpUser ?? ""}
              aria-invalid={Boolean(fieldErrors.smtpUser)}
              aria-describedby={
                fieldErrors.smtpUser ? "email-smtp-user-error" : undefined
              }
              onChange={(e) => {
                clearFieldError("smtpUser");
                onChange((prev) => ({
                  ...prev,
                  smtpUser: e.target.value,
                }));
              }}
              placeholder="user@example.com"
              className="h-9 text-xs"
            />
            <FieldError
              id="email-smtp-user-error"
              message={fieldErrors.smtpUser}
            />
          </div>

          <div>
            <label
              htmlFor="email-smtp-pass"
              className="block text-xs font-medium text-foreground mb-1.5"
            >
              {t("email.smtpPassword")}
            </label>
            <PasswordInput
              id="email-smtp-pass"
              maxLength={EMAIL_SECRET_MAX_LENGTH}
              value={emailSettings.smtpPass ?? ""}
              aria-invalid={Boolean(fieldErrors.smtpPass)}
              aria-describedby={
                fieldErrors.smtpPass ? "email-smtp-pass-error" : undefined
              }
              onChange={(e) => {
                clearFieldError("smtpPass");
                onChange((prev) => ({
                  ...prev,
                  smtpPass: e.target.value,
                }));
              }}
              placeholder="••••••••••••"
              className="h-9 text-xs"
            />
            <FieldError
              id="email-smtp-pass-error"
              message={fieldErrors.smtpPass}
            />
          </div>
        </div>
      </div>
    );
  }

  if (emailSettings.provider === "RESEND") {
    return (
      <div className="pt-2 border-t border-border">
        <label
          htmlFor="email-resend-api-key"
          className="block text-xs font-medium text-foreground mb-1.5"
        >
          {t("email.resendApiKeyLabel")}
        </label>
        <PasswordInput
          id="email-resend-api-key"
          maxLength={EMAIL_SECRET_MAX_LENGTH}
          value={emailSettings.resendApiKey ?? ""}
          aria-invalid={Boolean(fieldErrors.resendApiKey)}
          aria-describedby={
            fieldErrors.resendApiKey ? "email-resend-api-key-error" : undefined
          }
          onChange={(e) => {
            clearFieldError("resendApiKey");
            onChange((prev) => ({
              ...prev,
              resendApiKey: e.target.value,
            }));
          }}
          placeholder="re_••••••••••••••••••••••••"
          className="h-9 text-xs font-mono"
        />
        <FieldError
          id="email-resend-api-key-error"
          message={fieldErrors.resendApiKey}
        />
      </div>
    );
  }

  if (emailSettings.provider === "SENDGRID") {
    return (
      <div className="pt-2 border-t border-border">
        <label
          htmlFor="email-sendgrid-api-key"
          className="block text-xs font-medium text-foreground mb-1.5"
        >
          {t("email.sendgridApiKeyLabel")}
        </label>
        <PasswordInput
          id="email-sendgrid-api-key"
          maxLength={EMAIL_SECRET_MAX_LENGTH}
          value={emailSettings.sendgridApiKey ?? ""}
          aria-invalid={Boolean(fieldErrors.sendgridApiKey)}
          aria-describedby={
            fieldErrors.sendgridApiKey
              ? "email-sendgrid-api-key-error"
              : undefined
          }
          onChange={(e) => {
            clearFieldError("sendgridApiKey");
            onChange((prev) => ({
              ...prev,
              sendgridApiKey: e.target.value,
            }));
          }}
          placeholder="SG.••••••••••••••••••••••••"
          className="h-9 text-xs font-mono"
        />
        <FieldError
          id="email-sendgrid-api-key-error"
          message={fieldErrors.sendgridApiKey}
        />
      </div>
    );
  }

  return null;
}
