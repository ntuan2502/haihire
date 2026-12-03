"use client";

import { useMemo, useState, type FormEvent } from "react";
import { User as UserIcon } from "lucide-react";
import {
  splitFullName,
  type OrganizationLocalizationSettings,
  type UpdateUserProfilePayload,
} from "@haihire/shared";
import { AccountAvatarSection } from "@/components/settings/account/account-avatar-section";
import { SettingsCard } from "@/components/settings/settings-card";
import { FormActionBar } from "@/components/shared/form-action-bar";
import { Input } from "@/components/ui/input";
import {
  FieldError,
  focusFirstInvalidField,
} from "@/components/shared/field-error";
import { useI18n } from "@/i18n";
import { authApi } from "@/lib/api/auth";
import { getApiErrorMessage, mapApiFieldErrors } from "@/lib/api-error";
import { toast } from "@/lib/toast";
import { getUserDisplayName } from "@/lib/utils";
import type { User } from "@/types";

interface AccountProfileCardProps {
  user: User | null;
  orgLocalization: OrganizationLocalizationSettings;
  onUserUpdated: (updatedUser: User) => void;
}

export function AccountProfileCard({
  user,
  orgLocalization,
  onUserUpdated,
}: AccountProfileCardProps) {
  const { t } = useI18n();
  const isLastFirst = orgLocalization.nameDisplayOrder === "LAST_FIRST";

  const fallbackParts = useMemo(() => splitFullName(user?.name), [user?.name]);
  const resolvedFirstName = user?.firstName ?? fallbackParts.firstName;
  const resolvedLastName = user?.lastName ?? fallbackParts.lastName;

  const [firstNameDraft, setFirstNameDraft] = useState<string | null>(null);
  const [lastNameDraft, setLastNameDraft] = useState<string | null>(null);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{
    firstName?: string;
    lastName?: string;
  }>({});

  const clearFieldError = (field: "firstName" | "lastName") => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const activeFirstName = firstNameDraft ?? resolvedFirstName;
  const activeLastName = lastNameDraft ?? resolvedLastName;

  const hasProfileChanges =
    activeFirstName.trim() !== resolvedFirstName.trim() ||
    activeLastName.trim() !== resolvedLastName.trim();

  const displayName = user ? getUserDisplayName(user, orgLocalization) : "";

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (!hasProfileChanges || isSavingProfile) return;

    const trimmedFirst = activeFirstName.trim();
    const trimmedLast = activeLastName.trim();
    const validationErrors: { firstName?: string; lastName?: string } = {};
    if (!trimmedFirst) {
      validationErrors.firstName = t("candidates.errors.firstNameRequired");
    }
    if (!trimmedLast) {
      validationErrors.lastName = t("candidates.errors.lastNameRequired");
    }
    if (Object.keys(validationErrors).length > 0) {
      setFieldErrors(validationErrors);
      const order: Array<"firstName" | "lastName"> = isLastFirst
        ? ["lastName", "firstName"]
        : ["firstName", "lastName"];
      focusFirstInvalidField(order, validationErrors, {
        firstName: "account-first-name",
        lastName: "account-last-name",
      });
      return;
    }

    setFieldErrors({});
    setIsSavingProfile(true);
    try {
      const payload: UpdateUserProfilePayload = {
        firstName: trimmedFirst,
        lastName: trimmedLast,
      };
      const updatedUser = await authApi.updateProfile(payload);
      onUserUpdated(updatedUser);
      setFirstNameDraft(null);
      setLastNameDraft(null);
      toast.success(t("settings.accountProfile.saveSuccess"));
    } catch (err: unknown) {
      const apiFieldErrors = mapApiFieldErrors<"firstName" | "lastName">(err, {
        fieldMap: { firstName: "firstName", lastName: "lastName" },
        t,
      });
      if (Object.keys(apiFieldErrors).length > 0) {
        setFieldErrors(apiFieldErrors);
        const order: Array<"firstName" | "lastName"> = isLastFirst
          ? ["lastName", "firstName"]
          : ["firstName", "lastName"];
        focusFirstInvalidField(order, apiFieldErrors, {
          firstName: "account-first-name",
          lastName: "account-last-name",
        });
      } else {
        toast.error(
          getApiErrorMessage(err, t, "settings.accountProfile.saveError"),
        );
      }
    } finally {
      setIsSavingProfile(false);
    }
  };

  const nameFields: Array<{
    id: string;
    fieldKey: "firstName" | "lastName";
    label: string;
    placeholder: string;
    value: string;
    onChange: (val: string) => void;
  }> = isLastFirst
    ? [
        {
          id: "account-last-name",
          fieldKey: "lastName",
          label: t("settings.accountProfile.lastNameLabel"),
          placeholder: t("settings.accountProfile.lastNamePlaceholder"),
          value: activeLastName,
          onChange: (val: string) => {
            setLastNameDraft(val);
            clearFieldError("lastName");
          },
        },
        {
          id: "account-first-name",
          fieldKey: "firstName",
          label: t("settings.accountProfile.firstNameLabel"),
          placeholder: t("settings.accountProfile.firstNamePlaceholder"),
          value: activeFirstName,
          onChange: (val: string) => {
            setFirstNameDraft(val);
            clearFieldError("firstName");
          },
        },
      ]
    : [
        {
          id: "account-first-name",
          fieldKey: "firstName",
          label: t("settings.accountProfile.firstNameLabel"),
          placeholder: t("settings.accountProfile.firstNamePlaceholder"),
          value: activeFirstName,
          onChange: (val: string) => {
            setFirstNameDraft(val);
            clearFieldError("firstName");
          },
        },
        {
          id: "account-last-name",
          fieldKey: "lastName",
          label: t("settings.accountProfile.lastNameLabel"),
          placeholder: t("settings.accountProfile.lastNamePlaceholder"),
          value: activeLastName,
          onChange: (val: string) => {
            setLastNameDraft(val);
            clearFieldError("lastName");
          },
        },
      ];

  return (
    <SettingsCard className="space-y-5">
      <div className="flex items-start gap-3 pb-4 border-b border-border">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-muted/60 text-foreground shrink-0">
          <UserIcon className="h-5 w-5" aria-hidden="true" />
        </div>
        <div>
          <h2 className="text-sm font-semibold text-foreground">
            {t("settings.tabs.accountSub")}
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            {t("settings.accountInfoSub")}
          </p>
        </div>
      </div>

      <AccountAvatarSection
        user={user}
        displayName={displayName}
        onUserUpdated={onUserUpdated}
      />

      <form onSubmit={handleSaveProfile} noValidate className="space-y-4">
        <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-4">
          {nameFields.map((field) => {
            const errText = fieldErrors[field.fieldKey];
            const errId = `${field.id}-error`;
            return (
              <div key={field.id}>
                <label
                  htmlFor={field.id}
                  className="block text-xs font-medium text-foreground mb-1.5"
                >
                  {field.label}{" "}
                  <span className="text-destructive" aria-hidden="true">
                    *
                  </span>
                </label>
                <Input
                  id={field.id}
                  type="text"
                  aria-invalid={Boolean(errText) || undefined}
                  aria-describedby={errText ? errId : undefined}
                  placeholder={field.placeholder}
                  value={field.value}
                  onChange={(e) => field.onChange(e.target.value)}
                  disabled={isSavingProfile}
                  className="text-xs w-full"
                />
                <FieldError id={errId} message={errText} />
              </div>
            );
          })}
        </div>

        <div>
          <label
            htmlFor="account-email"
            className="block text-xs font-medium text-foreground mb-1.5"
          >
            {t("settings.emailAddress")}
          </label>
          <Input
            id="account-email"
            type="email"
            disabled
            value={user?.email || ""}
            className="text-xs bg-muted/40 w-full"
          />
        </div>

        <FormActionBar
          onCancel={() => {
            setFirstNameDraft(null);
            setLastNameDraft(null);
            setFieldErrors({});
          }}
          cancelDisabled={!hasProfileChanges}
          isSubmitting={isSavingProfile}
          submitDisabled={
            !hasProfileChanges ||
            !activeFirstName.trim() ||
            !activeLastName.trim()
          }
          isDirty={hasProfileChanges}
          showDirtyHint
          submitLabel={t("common.saveChanges")}
          className="pt-2"
        />
      </form>
    </SettingsCard>
  );
}
