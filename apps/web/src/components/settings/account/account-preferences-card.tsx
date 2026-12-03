"use client";

import { useMemo, useState, type FormEvent } from "react";
import { Globe } from "lucide-react";
import {
  canonicalizeTimezone,
  getTimezoneSelectOptions,
  isValidIanaTimezone,
  SUPPORTED_ORG_LANGUAGES,
  type OrgLanguage,
  type OrganizationLocalizationSettings,
  type UpdateUserPreferencesPayload,
} from "@haihire/shared";
import { SettingsCard } from "@/components/settings/settings-card";
import { CustomSelect } from "@/components/shared";
import { FormActionBar } from "@/components/shared/form-action-bar";
import { useI18n } from "@/i18n";
import { LOCALE_COOKIE_KEY, LOCALE_STORAGE_KEY } from "@/i18n/config";
import { authApi } from "@/lib/api/auth";
import { getApiErrorMessage } from "@/lib/api-error";
import { toast } from "@/lib/toast";
import type { User } from "@/types";

interface AccountPreferencesCardProps {
  user: User | null;
  orgLocalization: OrganizationLocalizationSettings;
  onUserUpdated: (updatedUser: User) => void;
}

export function AccountPreferencesCard({
  user,
  orgLocalization,
  onUserUpdated,
}: AccountPreferencesCardProps) {
  const { t, locale, setLocale } = useI18n();
  const [prefLangDraft, setPrefLangDraft] = useState<string | null>(null);
  const [prefTimezoneDraft, setPrefTimezoneDraft] = useState<string | null>(
    null,
  );
  const [isSavingPrefs, setIsSavingPrefs] = useState(false);

  const savedLanguage = user?.preferredLanguage ?? "";
  const savedTimezone = user?.preferredTimezone
    ? canonicalizeTimezone(user.preferredTimezone)
    : "";
  const activePrefLang = prefLangDraft ?? savedLanguage;
  const rawPrefTimezone = prefTimezoneDraft ?? savedTimezone;
  const activePrefTimezone = rawPrefTimezone
    ? canonicalizeTimezone(rawPrefTimezone)
    : "";

  const hasPreferenceChanges =
    activePrefLang !== savedLanguage || activePrefTimezone !== savedTimezone;
  const usesPersonalTimezone = Boolean(
    savedTimezone && isValidIanaTimezone(savedTimezone),
  );
  const effectiveTimezone = usesPersonalTimezone
    ? savedTimezone
    : orgLocalization.timezone;

  const languageOptions = useMemo(() => {
    const orgLangLabel = t(
      `settings.localization.languages.${orgLocalization.defaultLanguage}`,
    );
    return [
      {
        value: "",
        label: `${t("settings.accountPreferences.followOrgDefault")} (${orgLangLabel})`,
      },
      ...SUPPORTED_ORG_LANGUAGES.map((lang) => ({
        value: lang,
        label: t(`settings.localization.languages.${lang}`),
      })),
    ];
  }, [orgLocalization.defaultLanguage, t]);

  const timezoneOptions = useMemo(() => {
    const allZones = getTimezoneSelectOptions(activePrefTimezone || null);
    const orgTzEntry = allZones.find(
      (opt) => opt.value === orgLocalization.timezone,
    );
    const orgTzLabel = orgTzEntry ? orgTzEntry.label : orgLocalization.timezone;
    return [
      {
        value: "",
        label: `${t("settings.accountPreferences.followOrgDefault")} (${orgTzLabel})`,
      },
      ...allZones,
    ];
  }, [activePrefTimezone, orgLocalization.timezone, t]);

  const handleSavePreferences = async (e: FormEvent) => {
    e.preventDefault();
    if (!hasPreferenceChanges || isSavingPrefs) return;
    setIsSavingPrefs(true);
    try {
      const payload: UpdateUserPreferencesPayload = {
        preferredLanguage:
          activePrefLang === "" ? null : (activePrefLang as OrgLanguage),
        preferredTimezone:
          activePrefTimezone === "" ? null : activePrefTimezone,
      };
      const updatedUser = await authApi.updatePreferences(payload);
      onUserUpdated(updatedUser);
      setPrefLangDraft(null);
      setPrefTimezoneDraft(null);
      if (payload.preferredLanguage) {
        await setLocale(payload.preferredLanguage as "vi" | "en");
      } else {
        await setLocale(orgLocalization.defaultLanguage as "vi" | "en");
        if (typeof window !== "undefined") {
          try {
            window.localStorage.removeItem(LOCALE_STORAGE_KEY);
            document.cookie = `${LOCALE_COOKIE_KEY}=; path=/; max-age=0; SameSite=Lax`;
          } catch {
            // Best-effort cleanup so account follows future org default language updates
          }
        }
      }
      toast.success(t("settings.accountPreferences.saveSuccess"));
    } catch (err: unknown) {
      toast.error(
        getApiErrorMessage(err, t, "settings.accountPreferences.saveError"),
      );
    } finally {
      setIsSavingPrefs(false);
    }
  };

  return (
    <SettingsCard className="space-y-5">
      <div className="flex items-start gap-3 pb-4 border-b border-border">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-muted/60 text-foreground shrink-0">
          <Globe className="h-5 w-5" aria-hidden="true" />
        </div>
        <div>
          <h2 className="text-sm font-semibold text-foreground">
            {t("settings.accountPreferences.title")}
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            {t("settings.accountPreferences.subtitle")}
          </p>
        </div>
      </div>

      <form onSubmit={handleSavePreferences} className="space-y-4">
        <div className="space-y-1.5">
          <label
            htmlFor="account-preferred-language-trigger"
            className="block text-xs font-medium text-foreground"
          >
            {t("settings.accountPreferences.languageLabel")}
          </label>
          <CustomSelect
            id="account-preferred-language"
            aria-label={t("settings.accountPreferences.languageLabel")}
            value={activePrefLang}
            onChange={(val) => setPrefLangDraft(val)}
            disabled={isSavingPrefs}
            options={languageOptions}
            className="w-full"
            triggerClassName="w-full text-xs"
          />
          <p className="text-[11px] text-muted-foreground">
            {t("settings.accountPreferences.languageHint")}
          </p>
          <p className="text-xs text-muted-foreground">
            {t("settings.accountPreferences.currentLanguage", {
              value: t(
                `settings.localization.languages.${locale ?? orgLocalization.defaultLanguage}`,
              ),
            })}
          </p>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="account-preferred-timezone-trigger"
            className="block text-xs font-medium text-foreground"
          >
            {t("settings.accountPreferences.timezoneLabel")}
          </label>
          <CustomSelect
            id="account-preferred-timezone"
            aria-label={t("settings.accountPreferences.timezoneLabel")}
            value={activePrefTimezone}
            onChange={(val) => setPrefTimezoneDraft(val)}
            disabled={isSavingPrefs}
            searchable
            searchPlaceholder={t(
              "settings.localization.timezoneSearchPlaceholder",
            )}
            emptyText={t("settings.localization.timezoneNoMatch")}
            options={timezoneOptions}
            className="w-full"
            triggerClassName="w-full text-xs"
          />
          <p className="text-[11px] text-muted-foreground">
            {t("settings.accountPreferences.timezoneHint")}
          </p>
          <p className="text-xs text-muted-foreground">
            {t("settings.accountPreferences.currentTimezone", {
              value: effectiveTimezone,
              source: t(
                usesPersonalTimezone
                  ? "settings.accountPreferences.personalSource"
                  : "settings.accountPreferences.followOrgDefault",
              ),
            })}
          </p>
        </div>

        <FormActionBar
          onCancel={() => {
            setPrefLangDraft(null);
            setPrefTimezoneDraft(null);
          }}
          cancelDisabled={!hasPreferenceChanges}
          isSubmitting={isSavingPrefs}
          submitDisabled={!hasPreferenceChanges}
          isDirty={hasPreferenceChanges}
          showDirtyHint
          submitLabel={t("settings.accountPreferences.saveBtn")}
          className="pt-2"
        />
      </form>
    </SettingsCard>
  );
}
