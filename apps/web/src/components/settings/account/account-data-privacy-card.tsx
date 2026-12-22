"use client";

import { useContext, useId, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { QueryClientContext } from "@tanstack/react-query";
import { AlertTriangle, Download, ShieldAlert, Trash2 } from "lucide-react";
import { APP_ERROR_CODES } from "@haihire/shared";
import { SettingsCard } from "@/components/settings/settings-card";
import { AppButton, FieldError, FormModal } from "@/components/shared";
import { Input } from "@/components/ui/input";
import { useI18n } from "@/i18n";
import { authApi } from "@/lib/api";
import { getApiErrorCode, getApiErrorMessage } from "@/lib/api-error";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";

export interface AccountDataPrivacyCardProps {
  className?: string;
}

export function AccountDataPrivacyCard({
  className,
}: AccountDataPrivacyCardProps = {}) {
  const { t } = useI18n();
  const router = useRouter();
  const queryClient = useContext(QueryClientContext) ?? null;
  const passwordInputId = useId();
  const purgeCheckboxId = useId();

  const [isExporting, setIsExporting] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [activeOrgBlocked, setActiveOrgBlocked] = useState(false);
  const [needsTrashOrgConfirm, setNeedsTrashOrgConfirm] = useState(false);
  const [purgeTrashOrgs, setPurgeTrashOrgs] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const resetDialogState = () => {
    setPassword("");
    setPasswordError(null);
    setActiveOrgBlocked(false);
    setNeedsTrashOrgConfirm(false);
    setPurgeTrashOrgs(false);
    setFormError(null);
  };

  const handleExport = async () => {
    setIsExporting(true);
    try {
      const payload = await authApi.exportMyData();
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "haihire-account-export.json";
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      toast.success(t("settings.accountPrivacy.exportSuccess"));
    } catch (err: unknown) {
      toast.error(
        getApiErrorMessage(err, t, "settings.accountPrivacy.exportError"),
      );
    } finally {
      setIsExporting(false);
    }
  };

  const handleDeleteSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (isDeleting) return;

    if (!password) {
      setPasswordError(t("settings.accountPrivacy.deletePasswordRequired"));
      return;
    }

    setPasswordError(null);
    setFormError(null);
    setActiveOrgBlocked(false);
    setIsDeleting(true);

    try {
      await authApi.deleteMyAccount({
        password,
        purgeSoftDeletedOrganizations: purgeTrashOrgs,
      });
      queryClient?.clear();
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("haihire:auth-expired"));
      }
      setDeleteOpen(false);
      resetDialogState();
      toast.success(t("settings.accountPrivacy.deleteSuccess"));
      router.replace("/auth/login");
    } catch (err: unknown) {
      const code = getApiErrorCode(err);
      if (code === APP_ERROR_CODES.ACCOUNT_DELETE_ACTIVE_ORG_OWNER) {
        setActiveOrgBlocked(true);
        setFormError(getApiErrorMessage(err, t));
      } else if (
        code === APP_ERROR_CODES.ACCOUNT_DELETE_TRASH_ORG_CONFIRM_REQUIRED
      ) {
        setNeedsTrashOrgConfirm(true);
        setFormError(getApiErrorMessage(err, t));
      } else if (code === APP_ERROR_CODES.INVALID_CURRENT_PASSWORD) {
        setPasswordError(getApiErrorMessage(err, t));
      } else {
        setFormError(
          getApiErrorMessage(err, t, "settings.accountPrivacy.deleteError"),
        );
      }
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <>
      <SettingsCard
        data-testid="account-data-privacy-card"
        className={cn("space-y-4 border-destructive/20", className)}
      >
        <div className="flex items-start gap-3 pb-4 border-b border-border">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 border border-primary/20 text-primary shrink-0">
            <ShieldAlert className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-semibold text-foreground">
              {t("settings.accountPrivacy.title")}
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              {t("settings.accountPrivacy.subtitle")}
            </p>
          </div>
        </div>

        {/* Export personal data */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-xs font-semibold text-foreground">
              {t("settings.accountPrivacy.exportTitle")}
            </h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              {t("settings.accountPrivacy.exportDesc")}
            </p>
          </div>
          <AppButton
            type="button"
            variant="outline"
            icon={Download}
            pending={isExporting}
            disabled={isExporting}
            onClick={() => void handleExport()}
            className="shrink-0 self-end sm:self-auto"
          >
            {isExporting
              ? t("settings.accountPrivacy.exporting")
              : t("settings.accountPrivacy.exportButton")}
          </AppButton>
        </div>

        {/* Delete account */}
        <div className="border-t border-border pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-xs font-semibold text-destructive">
              {t("settings.accountPrivacy.deleteTitle")}
            </h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              {t("settings.accountPrivacy.deleteDesc")}
            </p>
          </div>
          <AppButton
            type="button"
            variant="destructive"
            icon={Trash2}
            onClick={() => {
              resetDialogState();
              setDeleteOpen(true);
            }}
            className="shrink-0 self-end sm:self-auto"
          >
            {t("settings.accountPrivacy.deleteButton")}
          </AppButton>
        </div>
      </SettingsCard>

      <FormModal
        isOpen={deleteOpen}
        onClose={() => {
          setDeleteOpen(false);
          resetDialogState();
        }}
        onSubmit={handleDeleteSubmit}
        size="sm"
        noValidate
        title={t("settings.accountPrivacy.deleteModalTitle")}
        description={t("settings.accountPrivacy.deleteModalDesc")}
        icon={
          <div className="flex h-10 w-10 items-center justify-center rounded-lg border bg-destructive/10 text-destructive border-destructive/20">
            <AlertTriangle className="h-5 w-5" aria-hidden="true" />
          </div>
        }
        error={activeOrgBlocked ? null : formError}
        isSubmitting={isDeleting}
        submitVariant="destructive"
        submitLabel={t("settings.accountPrivacy.deleteConfirmButton")}
        savingLabel={t("settings.accountPrivacy.deleting")}
        submitDisabled={needsTrashOrgConfirm && !purgeTrashOrgs}
        cancelLabel={t("common.cancel")}
      >
        <div className="space-y-4">
          {activeOrgBlocked && (
            <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
              {t("settings.accountPrivacy.deleteActiveOrgBlocker")}
            </div>
          )}

          <div className="space-y-1.5">
            <label
              htmlFor={passwordInputId}
              className="block text-xs font-medium text-foreground"
            >
              {t("settings.accountPrivacy.deletePasswordLabel")}
            </label>
            <Input
              id={passwordInputId}
              type="password"
              autoComplete="current-password"
              value={password}
              disabled={isDeleting}
              aria-invalid={Boolean(passwordError) || undefined}
              aria-describedby={
                passwordError ? `${passwordInputId}-error` : undefined
              }
              placeholder={t(
                "settings.accountPrivacy.deletePasswordPlaceholder",
              )}
              onChange={(e) => {
                setPassword(e.target.value);
                setPasswordError(null);
              }}
            />
            <FieldError
              id={`${passwordInputId}-error`}
              message={passwordError ?? undefined}
            />
          </div>

          {needsTrashOrgConfirm && (
            <div className="rounded-lg border border-amber-300/80 bg-amber-50/70 p-3 space-y-2 dark:border-amber-900/60 dark:bg-amber-950/30">
              <p className="text-xs text-amber-900 dark:text-amber-200">
                {t("settings.accountPrivacy.deleteTrashOrgWarning")}
              </p>
              <label
                htmlFor={purgeCheckboxId}
                className="flex items-start gap-2 text-xs font-medium text-foreground cursor-pointer"
              >
                <input
                  id={purgeCheckboxId}
                  type="checkbox"
                  checked={purgeTrashOrgs}
                  disabled={isDeleting}
                  onChange={(e) => setPurgeTrashOrgs(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-input accent-destructive"
                />
                <span>
                  {t("settings.accountPrivacy.deleteTrashOrgConfirmLabel")}
                </span>
              </label>
            </div>
          )}
        </div>
      </FormModal>
    </>
  );
}
