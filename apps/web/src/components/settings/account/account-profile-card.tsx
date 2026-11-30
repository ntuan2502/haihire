"use client";

import { useMemo, useState, type FormEvent } from "react";
import { Save, User as UserIcon } from "lucide-react";
import {
  splitFullName,
  type OrganizationLocalizationSettings,
  type UpdateUserProfilePayload,
} from "@haihire/shared";
import { AccountAvatarSection } from "@/components/settings/account/account-avatar-section";
import { SettingsButton } from "@/components/settings/settings-button";
import { SettingsCard } from "@/components/settings/settings-card";
import { Input } from "@/components/ui/input";
import { useI18n } from "@/i18n";
import { authApi } from "@/lib/api/auth";
import { getApiErrorMessage } from "@/lib/api-error";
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
    if (!trimmedFirst || !trimmedLast) {
      toast.error(t("settings.accountProfile.nameRequiredError"));
      return;
    }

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
      toast.error(
        getApiErrorMessage(err, t, "settings.accountProfile.saveError"),
      );
    } finally {
      setIsSavingProfile(false);
    }
  };

  const nameFields = isLastFirst
    ? [
        {
          id: "account-last-name",
          label: t("settings.accountProfile.lastNameLabel"),
          placeholder: t("settings.accountProfile.lastNamePlaceholder"),
          value: activeLastName,
          onChange: (val: string) => setLastNameDraft(val),
        },
        {
          id: "account-first-name",
          label: t("settings.accountProfile.firstNameLabel"),
          placeholder: t("settings.accountProfile.firstNamePlaceholder"),
          value: activeFirstName,
          onChange: (val: string) => setFirstNameDraft(val),
        },
      ]
    : [
        {
          id: "account-first-name",
          label: t("settings.accountProfile.firstNameLabel"),
          placeholder: t("settings.accountProfile.firstNamePlaceholder"),
          value: activeFirstName,
          onChange: (val: string) => setFirstNameDraft(val),
        },
        {
          id: "account-last-name",
          label: t("settings.accountProfile.lastNameLabel"),
          placeholder: t("settings.accountProfile.lastNamePlaceholder"),
          value: activeLastName,
          onChange: (val: string) => setLastNameDraft(val),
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

      <form onSubmit={handleSaveProfile} className="space-y-4">
        <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-4">
          {nameFields.map((field) => (
            <div key={field.id}>
              <label
                htmlFor={field.id}
                className="block text-xs font-medium text-foreground mb-1.5"
              >
                {field.label}
              </label>
              <Input
                id={field.id}
                type="text"
                placeholder={field.placeholder}
                value={field.value}
                onChange={(e) => field.onChange(e.target.value)}
                disabled={isSavingProfile}
                className="text-xs w-full"
              />
            </div>
          ))}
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

        <div className="pt-1">
          <SettingsButton
            type="submit"
            disabled={!hasProfileChanges}
            icon={Save}
            pending={isSavingProfile}
          >
            {t(isSavingProfile ? "common.saving" : "common.saveChanges")}
          </SettingsButton>
        </div>
      </form>
    </SettingsCard>
  );
}
