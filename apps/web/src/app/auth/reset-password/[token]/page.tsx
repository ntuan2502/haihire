"use client";

import { useState, type FormEvent } from "react";
import { useParams } from "next/navigation";
import { AlertCircle, ArrowLeft, CheckCircle2, KeyRound } from "lucide-react";
import { PASSWORD_MIN_LENGTH } from "@haihire/shared";
import { AppButton, FieldError, PasswordInput } from "@/components/shared";
import { authApi } from "@/lib/api";
import { useFormErrors } from "@/hooks/use-form-errors";
import { useI18n } from "@/i18n";

export default function ResetPasswordPage() {
  const { t } = useI18n();
  const params = useParams<{ token?: string | string[] }>();
  const rawToken = Array.isArray(params?.token)
    ? params.token[0]
    : params?.token;
  const token = rawToken ? decodeURIComponent(rawToken) : "";

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [succeeded, setSucceeded] = useState(false);

  const {
    fieldErrors,
    formError,
    clearFieldError,
    clearAllErrors,
    applyValidationErrors,
    applyApiError,
  } = useFormErrors<"newPassword" | "confirmPassword">({
    order: ["newPassword", "confirmPassword"],
    idMap: {
      newPassword: "reset-new-password",
      confirmPassword: "reset-confirm-password",
    },
  });

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const validationErrors: {
      newPassword?: string;
      confirmPassword?: string;
    } = {};

    if (!newPassword || newPassword.length < PASSWORD_MIN_LENGTH) {
      validationErrors.newPassword = t("auth.errorPasswordMinLength", {
        min: PASSWORD_MIN_LENGTH,
      });
    }
    if (confirmPassword !== newPassword) {
      validationErrors.confirmPassword = t("auth.resetPasswordMismatch");
    }

    if (applyValidationErrors(validationErrors)) {
      return;
    }

    try {
      setLoading(true);
      clearAllErrors();
      await authApi.resetPassword({ token, newPassword });
      if (typeof window !== "undefined") {
        window.dispatchEvent(new Event("haihire:auth-expired"));
      }
      setSucceeded(true);
    } catch (err: unknown) {
      applyApiError(err, {
        fieldMap: { newPassword: "newPassword" },
        fallbackKey: "errors.AUTH_ACTION_TOKEN_INVALID",
        t,
      });
    } finally {
      setLoading(false);
    }
  };

  if (!token || token.length < 16) {
    return (
      <div className="space-y-5">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-destructive/10 text-destructive">
          <AlertCircle className="h-6 w-6" aria-hidden="true" />
        </div>
        <div className="space-y-1.5">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            {t("auth.resetPasswordInvalidTitle")}
          </h1>
          <p className="text-sm text-muted-foreground">
            {t("errors.AUTH_ACTION_TOKEN_INVALID")}
          </p>
        </div>
        <AppButton href="/auth/forgot-password" className="w-full">
          {t("auth.requestNewResetLink")}
        </AppButton>
      </div>
    );
  }

  if (succeeded) {
    return (
      <div className="space-y-5">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
          <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
        </div>
        <div className="space-y-1.5">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            {t("auth.resetPasswordSuccessTitle")}
          </h1>
          <p className="text-sm text-muted-foreground">
            {t("auth.resetPasswordSuccessDescription")}
          </p>
        </div>
        <AppButton href="/auth/login" className="w-full">
          {t("auth.signInButton")}
        </AppButton>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <div className="mb-2 inline-flex items-center gap-1.5 rounded-md bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">
          <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
          {t("auth.resetPasswordBadge")}
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          {t("auth.resetPasswordTitle")}
        </h1>
        <p className="mt-1 text-xs text-muted-foreground">
          {t("auth.resetPasswordSubtitle")}
        </p>
      </div>

      {formError && (
        <div
          role="alert"
          className="space-y-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs font-medium text-destructive"
        >
          <div className="flex items-start gap-2">
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0"
              aria-hidden="true"
            />
            <span>{formError}</span>
          </div>
          <AppButton href="/auth/forgot-password" variant="outline" size="xs">
            {t("auth.requestNewResetLink")}
          </AppButton>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div className="space-y-1.5">
          <label
            htmlFor="reset-new-password"
            className="text-xs font-semibold text-foreground"
          >
            {t("auth.resetPasswordNewLabel")}
          </label>
          <PasswordInput
            id="reset-new-password"
            autoComplete="new-password"
            required
            aria-required="true"
            aria-invalid={Boolean(fieldErrors.newPassword) || undefined}
            aria-describedby={
              fieldErrors.newPassword ? "reset-new-password-error" : undefined
            }
            placeholder={t("auth.resetPasswordNewPlaceholder")}
            value={newPassword}
            onChange={(e) => {
              setNewPassword(e.target.value);
              clearFieldError("newPassword");
            }}
          />
          {fieldErrors.newPassword && (
            <FieldError
              id="reset-new-password-error"
              message={fieldErrors.newPassword}
            />
          )}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="reset-confirm-password"
            className="text-xs font-semibold text-foreground"
          >
            {t("auth.resetPasswordConfirmLabel")}
          </label>
          <PasswordInput
            id="reset-confirm-password"
            autoComplete="new-password"
            required
            aria-required="true"
            aria-invalid={Boolean(fieldErrors.confirmPassword) || undefined}
            aria-describedby={
              fieldErrors.confirmPassword
                ? "reset-confirm-password-error"
                : undefined
            }
            placeholder={t("auth.resetPasswordConfirmPlaceholder")}
            value={confirmPassword}
            onChange={(e) => {
              setConfirmPassword(e.target.value);
              clearFieldError("confirmPassword");
            }}
          />
          {fieldErrors.confirmPassword && (
            <FieldError
              id="reset-confirm-password-error"
              message={fieldErrors.confirmPassword}
            />
          )}
        </div>

        <AppButton type="submit" disabled={loading} className="w-full">
          {loading
            ? t("auth.resetPasswordSubmitting")
            : t("auth.resetPasswordSubmit")}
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
