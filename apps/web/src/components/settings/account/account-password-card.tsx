"use client";

import { SettingsCard } from "@/components/settings/settings-card";
import { FormActionBar } from "@/components/shared/form-action-bar";
import { useState } from "react";
import { Lock, KeyRound } from "lucide-react";
import { Input } from "@/components/ui/input";
import {
  FieldError,
  focusFirstInvalidField,
} from "@/components/shared/field-error";
import { useI18n } from "@/i18n";
import { authApi } from "@/lib/api/auth";
import { getApiErrorMessage, mapApiFieldErrors } from "@/lib/api-error";
import { toast } from "@/lib/toast";
import type { User } from "@/types";

interface AccountPasswordCardProps {
  setSession?: (
    accessToken: string,
    refreshToken?: string,
    user?: User,
  ) => void;
}

export function AccountPasswordCard({ setSession }: AccountPasswordCardProps) {
  const { t } = useI18n();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{
    currentPassword?: string;
    newPassword?: string;
    confirmPassword?: string;
  }>({});

  const clearFieldError = (
    field: "currentPassword" | "newPassword" | "confirmPassword",
  ) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const hasPasswordInput = Boolean(
    currentPassword && newPassword && confirmPassword,
  );

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const validationErrors: {
      currentPassword?: string;
      newPassword?: string;
      confirmPassword?: string;
    } = {};

    if (!currentPassword) {
      validationErrors.currentPassword = t(
        "settings.currentPasswordRequiredError",
      );
    }

    if (!newPassword || newPassword.length < 6) {
      validationErrors.newPassword = t("settings.passwordTooShortError");
    }

    if (newPassword !== confirmPassword) {
      validationErrors.confirmPassword = t("settings.passwordMismatchError");
    }

    if (Object.keys(validationErrors).length > 0) {
      setFieldErrors(validationErrors);
      focusFirstInvalidField(
        ["currentPassword", "newPassword", "confirmPassword"],
        validationErrors,
        {
          currentPassword: "account-current-password",
          newPassword: "account-new-password",
          confirmPassword: "account-confirm-password",
        },
      );
      return;
    }

    setFieldErrors({});
    setIsSubmitting(true);
    try {
      const res = await authApi.changePassword({
        currentPassword,
        newPassword,
      });
      if (res.accessToken) {
        setSession?.(res.accessToken, res.refreshToken, undefined);
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      toast.success(t("settings.passwordChangedSuccess"));
    } catch (err: unknown) {
      const apiFieldErrors = mapApiFieldErrors<
        "currentPassword" | "newPassword" | "confirmPassword"
      >(err, {
        fieldMap: {
          currentPassword: "currentPassword",
          newPassword: "newPassword",
          confirmPassword: "confirmPassword",
        },
        codeToField: {
          INVALID_CURRENT_PASSWORD: "currentPassword",
        },
        t,
      });
      if (Object.keys(apiFieldErrors).length > 0) {
        setFieldErrors(apiFieldErrors);
        focusFirstInvalidField(
          ["currentPassword", "newPassword", "confirmPassword"],
          apiFieldErrors,
          {
            currentPassword: "account-current-password",
            newPassword: "account-new-password",
            confirmPassword: "account-confirm-password",
          },
        );
      } else {
        toast.error(
          getApiErrorMessage(err, t, "settings.passwordChangeFailed"),
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <SettingsCard className="space-y-5">
      <div className="flex items-start gap-3 pb-4 border-b border-border">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-muted/60 text-foreground shrink-0">
          <KeyRound className="h-5 w-5" aria-hidden="true" />
        </div>
        <div>
          <h2 className="text-sm font-semibold text-foreground">
            {t("settings.changePasswordTitle")}
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            {t("settings.changePasswordSub")}
          </p>
        </div>
      </div>

      <form onSubmit={handleChangePassword} noValidate className="space-y-4">
        <div>
          <label
            htmlFor="account-current-password"
            className="block text-xs font-medium text-foreground mb-1.5"
          >
            {t("settings.currentPassword")}{" "}
            <span className="text-destructive" aria-hidden="true">
              *
            </span>
          </label>
          <Input
            id="account-current-password"
            type="password"
            aria-invalid={Boolean(fieldErrors.currentPassword) || undefined}
            aria-describedby={
              fieldErrors.currentPassword
                ? "account-current-password-error"
                : undefined
            }
            placeholder={t("settings.currentPasswordPlaceholder")}
            value={currentPassword}
            onChange={(e) => {
              setCurrentPassword(e.target.value);
              clearFieldError("currentPassword");
            }}
            className="text-xs w-full"
          />
          <FieldError
            id="account-current-password-error"
            message={fieldErrors.currentPassword}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="account-new-password"
              className="block text-xs font-medium text-foreground mb-1.5"
            >
              {t("settings.newPassword")}{" "}
              <span className="text-destructive" aria-hidden="true">
                *
              </span>
            </label>
            <Input
              id="account-new-password"
              type="password"
              aria-invalid={Boolean(fieldErrors.newPassword) || undefined}
              aria-describedby={
                fieldErrors.newPassword
                  ? "account-new-password-error"
                  : undefined
              }
              placeholder={t("settings.newPasswordPlaceholder")}
              value={newPassword}
              onChange={(e) => {
                setNewPassword(e.target.value);
                clearFieldError("newPassword");
                clearFieldError("confirmPassword");
              }}
              onBlur={() => {
                if (newPassword && newPassword.length < 6) {
                  setFieldErrors((prev) => ({
                    ...prev,
                    newPassword: t("settings.passwordTooShortError"),
                  }));
                }
              }}
              className="text-xs w-full"
            />
            <FieldError
              id="account-new-password-error"
              message={fieldErrors.newPassword}
            />
          </div>
          <div>
            <label
              htmlFor="account-confirm-password"
              className="block text-xs font-medium text-foreground mb-1.5"
            >
              {t("settings.confirmNewPassword")}{" "}
              <span className="text-destructive" aria-hidden="true">
                *
              </span>
            </label>
            <Input
              id="account-confirm-password"
              type="password"
              aria-invalid={Boolean(fieldErrors.confirmPassword) || undefined}
              aria-describedby={
                fieldErrors.confirmPassword
                  ? "account-confirm-password-error"
                  : undefined
              }
              placeholder={t("settings.confirmNewPasswordPlaceholder")}
              value={confirmPassword}
              onChange={(e) => {
                setConfirmPassword(e.target.value);
                clearFieldError("confirmPassword");
              }}
              onBlur={() => {
                if (
                  confirmPassword &&
                  newPassword &&
                  newPassword !== confirmPassword
                ) {
                  setFieldErrors((prev) => ({
                    ...prev,
                    confirmPassword: t("settings.passwordMismatchError"),
                  }));
                }
              }}
              className="text-xs w-full"
            />
            <FieldError
              id="account-confirm-password-error"
              message={fieldErrors.confirmPassword}
            />
          </div>
        </div>

        <FormActionBar
          onCancel={() => {
            setCurrentPassword("");
            setNewPassword("");
            setConfirmPassword("");
            setFieldErrors({});
          }}
          cancelDisabled={!currentPassword && !newPassword && !confirmPassword}
          isSubmitting={isSubmitting}
          submitDisabled={!hasPasswordInput}
          submitLabel={t("settings.updatePasswordBtn")}
          savingLabel={t("settings.updatingPassword")}
          submitIcon={<Lock className="h-3.5 w-3.5" aria-hidden="true" />}
          className="pt-2"
        />
      </form>
    </SettingsCard>
  );
}
