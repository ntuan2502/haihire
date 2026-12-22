"use client";

import { useState, type FormEvent } from "react";
import {
  Mail,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  KeyRound,
} from "lucide-react";
import { EMAIL_MAX_LENGTH, isValidEmail } from "@haihire/shared";
import { AppButton, FieldError, TurnstileWidget } from "@/components/shared";
import { Input } from "@/components/ui/input";
import { authApi } from "@/lib/api";
import { usePublicAuthConfig } from "@/hooks/use-public-auth-config";
import { useFormErrors } from "@/hooks/use-form-errors";
import { useI18n } from "@/i18n";

export default function ForgotPasswordPage() {
  const { t } = useI18n();
  const { data: authConfig } = usePublicAuthConfig();
  const [email, setEmail] = useState("");
  const [captchaToken, setCaptchaToken] = useState("");
  const [captchaResetKey, setCaptchaResetKey] = useState(0);
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const {
    fieldErrors,
    formError,
    clearFieldError,
    clearAllErrors,
    applyValidationErrors,
    applyApiError,
  } = useFormErrors<"email" | "captchaToken">({
    order: ["email", "captchaToken"],
    idMap: {
      email: "forgot-email",
      captchaToken: "forgot-turnstile",
    },
  });

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmedEmail = email.trim();
    const validationErrors: { email?: string; captchaToken?: string } = {};

    if (!trimmedEmail || !isValidEmail(trimmedEmail)) {
      validationErrors.email = t("validation.emailInvalid");
    }
    if (authConfig?.turnstileEnabled && !captchaToken) {
      validationErrors.captchaToken = t("auth.captchaRequired");
    }

    if (applyValidationErrors(validationErrors)) {
      return;
    }

    try {
      setLoading(true);
      clearAllErrors();
      await authApi.forgotPassword({
        email: trimmedEmail,
        ...(captchaToken ? { captchaToken } : {}),
      });
      setSubmitted(true);
    } catch (err: unknown) {
      setCaptchaToken("");
      setCaptchaResetKey((prev) => prev + 1);
      applyApiError(err, {
        fieldMap: { email: "email", captchaToken: "captchaToken" },
        fallbackKey: "errors.GENERIC_ERROR",
        t,
      });
    } finally {
      setLoading(false);
    }
  };

  if (submitted) {
    return (
      <div className="space-y-5">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
          <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
        </div>
        <div className="space-y-1.5">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            {t("auth.forgotPasswordSentTitle")}
          </h1>
          <p className="text-sm text-muted-foreground">
            {t("auth.forgotPasswordSentDescription", { minutes: 30 })}
          </p>
        </div>
        <AppButton href="/auth/login" variant="default" className="w-full">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {t("auth.backToLogin")}
        </AppButton>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <div className="mb-2 inline-flex items-center gap-1.5 rounded-md bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">
          <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
          {t("auth.forgotPasswordBadge")}
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          {t("auth.forgotPasswordTitle")}
        </h1>
        <p className="mt-1 text-xs text-muted-foreground">
          {t("auth.forgotPasswordSubtitle")}
        </p>
      </div>

      {formError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs font-medium text-destructive"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{formError}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div className="space-y-1.5">
          <label
            htmlFor="forgot-email"
            className="text-xs font-semibold text-foreground"
          >
            {t("auth.emailLabel")}
          </label>
          <div className="relative">
            <Mail
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              id="forgot-email"
              type="email"
              autoComplete="email"
              maxLength={EMAIL_MAX_LENGTH}
              required
              aria-required="true"
              aria-invalid={Boolean(fieldErrors.email) || undefined}
              aria-describedby={
                fieldErrors.email ? "forgot-email-error" : undefined
              }
              placeholder={t("auth.emailPlaceholder")}
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                clearFieldError("email");
              }}
              className="pl-9"
            />
          </div>
          {fieldErrors.email && (
            <FieldError id="forgot-email-error" message={fieldErrors.email} />
          )}
        </div>

        <TurnstileWidget
          id="forgot-turnstile"
          resetKey={captchaResetKey}
          onToken={(token) => {
            setCaptchaToken(token);
            clearFieldError("captchaToken");
          }}
          onExpire={() => setCaptchaToken("")}
          onError={() => setCaptchaToken("")}
          error={fieldErrors.captchaToken}
        />

        <AppButton type="submit" disabled={loading} className="w-full">
          {loading
            ? t("auth.forgotPasswordSending")
            : t("auth.forgotPasswordSubmit")}
        </AppButton>
      </form>

      <div className="text-center">
        <AppButton href="/auth/login" variant="ghost" size="xs">
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          {t("auth.backToLogin")}
        </AppButton>
      </div>
    </div>
  );
}
