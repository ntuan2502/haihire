"use client";

import { SettingsCard } from "@/components/settings/settings-card";
import { SettingsReadOnlyBanner } from "@/components/settings/settings-read-only-banner";
import { EmailProviderCredentialsFields } from "@/components/email/email-provider-credentials-fields";
import { EmailTestCard } from "@/components/email/email-test-card";
import { useState } from "react";
import { useHasPermission } from "@/hooks/use-has-permission";
import { useFormErrors } from "@/hooks/use-form-errors";
import { useUnsavedChangesWarning } from "@/hooks/use-unsaved-changes-warning";
import { Sliders } from "lucide-react";
import {
  AppButton,
  FieldError,
  FormActionBar,
  LoadingSpinner,
} from "@/components/shared";
import {
  EMAIL_FROM_NAME_MAX_LENGTH,
  EMAIL_MAX_LENGTH,
  EMAIL_SMTP_HOST_MAX_LENGTH,
  EMAIL_SMTP_PORT_MAX,
  EMAIL_SMTP_PORT_MIN,
  formatNumberWithSeparators,
  updateEmailSettingSchema,
} from "@haihire/shared";
import {
  type EmailSettings,
  type EmailProviderType,
  DEFAULT_EMAIL_SETTINGS,
} from "@/lib/email-templates";
import { useI18n } from "@/i18n";
import { toast } from "@/lib/toast";
import { Input } from "@/components/ui/input";
import {
  useEmailSettings,
  useUpdateEmailSettingsMutation,
} from "@/hooks/use-queries";

type EmailSettingField =
  | "fromName"
  | "fromEmail"
  | "smtpHost"
  | "smtpPort"
  | "smtpUser"
  | "smtpPass"
  | "resendApiKey"
  | "sendgridApiKey";

const EMAIL_SETTING_FIELD_ORDER: readonly EmailSettingField[] = [
  "fromName",
  "fromEmail",
  "smtpHost",
  "smtpPort",
  "smtpUser",
  "smtpPass",
  "resendApiKey",
  "sendgridApiKey",
];

const EMAIL_SETTING_FIELD_IDS: Record<EmailSettingField, string> = {
  fromName: "email-from-name",
  fromEmail: "email-from-email",
  smtpHost: "email-smtp-host",
  smtpPort: "email-smtp-port",
  smtpUser: "email-smtp-user",
  smtpPass: "email-smtp-pass",
  resendApiKey: "email-resend-api-key",
  sendgridApiKey: "email-sendgrid-api-key",
};

const EMAIL_SETTING_FIELD_MAP: Record<EmailSettingField, EmailSettingField> = {
  fromName: "fromName",
  fromEmail: "fromEmail",
  smtpHost: "smtpHost",
  smtpPort: "smtpPort",
  smtpUser: "smtpUser",
  smtpPass: "smtpPass",
  resendApiKey: "resendApiKey",
  sendgridApiKey: "sendgridApiKey",
};

export default function EmailSettingsPage() {
  const { t, locale } = useI18n();
  const canManageSettings = useHasPermission("email:manage_settings");
  const canSendTest = useHasPermission("email:send");

  const {
    data: remoteSettings,
    isPending: isLoadingSettings,
    isError: settingsLoadFailed,
    refetch: refetchSettings,
  } = useEmailSettings();
  const updateSettingsMutation = useUpdateEmailSettingsMutation();
  const {
    fieldErrors,
    clearFieldError,
    clearAllErrors,
    applyValidationErrors,
    applyApiError,
  } = useFormErrors<EmailSettingField>({
    order: EMAIL_SETTING_FIELD_ORDER,
    idMap: EMAIL_SETTING_FIELD_IDS,
  });

  const [draft, setDraft] = useState<EmailSettings | null>(null);
  const savedSettings = {
    ...DEFAULT_EMAIL_SETTINGS,
    ...Object.fromEntries(
      Object.entries(remoteSettings ?? {}).filter(([, value]) => value != null),
    ),
  };
  const emailSettings = draft ?? savedSettings;
  const setEmailSettings = (
    update: (previous: EmailSettings) => EmailSettings,
  ) => setDraft((previous) => update(previous ?? savedSettings));
  const hasChanges = Object.keys(DEFAULT_EMAIL_SETTINGS).some((key) => {
    const field = key as keyof EmailSettings;
    return emailSettings[field] !== savedSettings[field];
  });
  useUnsavedChangesWarning(hasChanges && !updateSettingsMutation.isPending);
  const canEdit =
    canManageSettings &&
    !isLoadingSettings &&
    !settingsLoadFailed &&
    !updateSettingsMutation.isPending;

  const handleSaveSettings = async () => {
    if (!canEdit || !hasChanges) return;
    const payload: Partial<EmailSettings> = {
      provider: emailSettings.provider,
      fromName: (emailSettings.fromName || "").trim(),
      fromEmail: (emailSettings.fromEmail || "").trim(),
      ...(emailSettings.provider === "SMTP"
        ? {
            smtpHost: (emailSettings.smtpHost ?? "").trim(),
            smtpPort:
              emailSettings.smtpPort !== undefined &&
              Number.isFinite(emailSettings.smtpPort)
                ? Number(emailSettings.smtpPort)
                : undefined,
            smtpUser: (emailSettings.smtpUser ?? "").trim(),
            smtpPass: emailSettings.smtpPass ?? "",
          }
        : {}),
      ...(emailSettings.provider === "RESEND"
        ? { resendApiKey: (emailSettings.resendApiKey ?? "").trim() }
        : {}),
      ...(emailSettings.provider === "SENDGRID"
        ? { sendgridApiKey: (emailSettings.sendgridApiKey ?? "").trim() }
        : {}),
    };

    const parsed = updateEmailSettingSchema.safeParse(payload);
    if (!parsed.success) {
      const nextErrors: Partial<Record<EmailSettingField, string>> = {};
      for (const issue of parsed.error.issues) {
        const field = String(issue.path[0] ?? "") as EmailSettingField;
        if (!(field in EMAIL_SETTING_FIELD_IDS) || nextErrors[field]) continue;
        if (field === "fromEmail") {
          nextErrors[field] = t("validation.emailInvalid");
        } else if (field === "smtpPort") {
          nextErrors[field] = t("validation.portRange", {
            min: EMAIL_SMTP_PORT_MIN,
            max: formatNumberWithSeparators(EMAIL_SMTP_PORT_MAX, { locale }),
          });
        } else if (issue.code === "too_big") {
          const maxVal =
            "maximum" in issue && typeof issue.maximum === "number"
              ? issue.maximum
              : EMAIL_SMTP_HOST_MAX_LENGTH;
          nextErrors[field] = t("validation.maxLength", {
            max: formatNumberWithSeparators(maxVal, { locale }),
          });
        } else {
          nextErrors[field] = issue.message || t("email.settingsSaveError");
        }
      }
      if (Object.keys(nextErrors).length > 0) {
        applyValidationErrors(nextErrors);
      } else {
        toast.error(
          parsed.error.issues[0]?.message || t("email.settingsSaveError"),
        );
      }
      return;
    }

    clearAllErrors();
    try {
      await updateSettingsMutation.mutateAsync(payload);
      setDraft(null);
      toast.success(t("email.settingsSavedSuccess"));
    } catch (err: unknown) {
      const result = applyApiError(err, {
        fieldMap: EMAIL_SETTING_FIELD_MAP,
        fallbackKey: "email.settingsSaveError",
        setFormErrorOnUnmapped: false,
        t,
      });
      if (result.message) {
        toast.error(result.message);
      }
    }
  };

  if (isLoadingSettings && !remoteSettings) {
    return <LoadingSpinner />;
  }

  return (
    <div className="space-y-6 w-full min-w-0">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Provider Selection */}
        <SettingsCard className="xl:col-span-7 space-y-5">
          <div className="flex items-start gap-3 pb-4 border-b border-border">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-muted/60 text-foreground shrink-0">
              <Sliders className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                id="email-provider-title"
                className="text-sm font-semibold text-foreground"
              >
                {t("email.providerTitle")}
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                {t("email.providerDesc")}
              </p>
            </div>
          </div>

          {!canManageSettings && <SettingsReadOnlyBanner />}
          {settingsLoadFailed && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-2 text-sm text-destructive"
            >
              <span>{t("errors.generic")}</span>
              {refetchSettings && (
                <AppButton
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void refetchSettings()}
                >
                  {t("common.retry")}
                </AppButton>
              )}
            </div>
          )}
          <fieldset
            aria-labelledby="email-provider-title"
            disabled={!canEdit}
            className="min-w-0 space-y-5"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[
                {
                  id: "SIMULATED",
                  title: t("email.providerSimulated"),
                  desc: t("email.providerSimulatedDesc"),
                  badge: t("email.badgeDevTest"),
                },
                {
                  id: "SMTP",
                  title: t("email.providerSmtp"),
                  desc: t("email.providerSmtpDesc"),
                  badge: t("email.badgeEnterprise"),
                },
                {
                  id: "RESEND",
                  title: t("email.providerResend"),
                  desc: t("email.providerResendDesc"),
                },
                {
                  id: "SENDGRID",
                  title: t("email.providerSendGrid"),
                  desc: t("email.providerSendGridDesc"),
                },
              ].map((prov) => (
                <button
                  key={prov.id}
                  aria-pressed={emailSettings.provider === prov.id}
                  type="button"
                  onClick={() => {
                    clearAllErrors();
                    setEmailSettings((prev) => ({
                      ...prev,
                      provider: prov.id as EmailProviderType,
                    }));
                  }}
                  className={`p-4 rounded-lg border text-left transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:bg-background flex flex-col justify-between gap-2 ${
                    emailSettings.provider === prov.id
                      ? "border-primary bg-accent/60 ring-1 ring-ring/30"
                      : "border-border bg-background hover:bg-accent/40"
                  }`}
                >
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <span className="text-xs font-semibold text-foreground">
                      {prov.title}
                    </span>
                    {prov.badge && (
                      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-secondary text-secondary-foreground">
                        {prov.badge}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    {prov.desc}
                  </p>
                </button>
              ))}
            </div>

            {/* Sender Server Info */}
            <h3 className="text-xs font-semibold text-foreground pt-2 border-t border-border">
              {t("email.senderServerInfo")}
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="email-from-name"
                  className="block text-xs font-medium text-foreground mb-1.5"
                >
                  {t("email.senderName")}
                </label>
                <Input
                  id="email-from-name"
                  maxLength={EMAIL_FROM_NAME_MAX_LENGTH}
                  value={emailSettings.fromName ?? ""}
                  aria-invalid={Boolean(fieldErrors.fromName)}
                  aria-describedby={
                    fieldErrors.fromName ? "email-from-name-error" : undefined
                  }
                  onChange={(e) => {
                    clearFieldError("fromName");
                    setEmailSettings((prev) => ({
                      ...prev,
                      fromName: e.target.value,
                    }));
                  }}
                  placeholder={t("email.senderNamePlaceholder")}
                  className="h-9"
                />
                <FieldError
                  id="email-from-name-error"
                  message={fieldErrors.fromName}
                />
              </div>

              <div>
                <label
                  htmlFor="email-from-email"
                  className="block text-xs font-medium text-foreground mb-1.5"
                >
                  {t("email.senderEmail")}
                </label>
                <Input
                  id="email-from-email"
                  maxLength={EMAIL_MAX_LENGTH}
                  value={emailSettings.fromEmail ?? ""}
                  aria-invalid={Boolean(fieldErrors.fromEmail)}
                  aria-describedby={
                    fieldErrors.fromEmail ? "email-from-email-error" : undefined
                  }
                  onChange={(e) => {
                    clearFieldError("fromEmail");
                    setEmailSettings((prev) => ({
                      ...prev,
                      fromEmail: e.target.value,
                    }));
                  }}
                  placeholder="careers@example.com"
                  className="h-9"
                />
                <FieldError
                  id="email-from-email-error"
                  message={fieldErrors.fromEmail}
                />
              </div>
            </div>

            <EmailProviderCredentialsFields
              emailSettings={emailSettings}
              fieldErrors={fieldErrors}
              clearFieldError={clearFieldError}
              onChange={setEmailSettings}
            />

            {canManageSettings && (
              <FormActionBar
                onCancel={() => {
                  clearAllErrors();
                  setDraft(null);
                }}
                cancelDisabled={!hasChanges}
                submitType="button"
                onSubmitClick={handleSaveSettings}
                isSubmitting={updateSettingsMutation.isPending}
                submitDisabled={!canEdit || !hasChanges}
                isDirty={hasChanges}
                showDirtyHint
                submitLabel={t("email.saveSettingsBtn")}
                className="pt-3"
              />
            )}
          </fieldset>
        </SettingsCard>

        <EmailTestCard canSendTest={canSendTest} />
      </div>
    </div>
  );
}
