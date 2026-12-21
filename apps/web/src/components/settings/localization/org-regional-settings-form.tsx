"use client";

import { Globe } from "lucide-react";
import { SettingsCard } from "@/components/settings/settings-card";
import { SettingsReadOnlyBanner } from "@/components/settings/settings-read-only-banner";
import type { FormEvent } from "react";
import {
  DEFAULT_ORG_LOCALIZATION,
  SUPPORTED_DATE_FORMATS,
  SUPPORTED_NAME_DISPLAY_ORDERS,
  SUPPORTED_TIME_FORMATS,
  type CurrencyCode,
  type DateFormat,
  type NameDisplayOrder,
  type OrganizationLocalizationSettings,
  type OrgLanguage,
  type TimeFormat,
} from "@haihire/shared";
import { CustomSelect, FormActionBar } from "@/components/shared";
import { useI18n } from "@/i18n";
import { cn, formatDate } from "@/lib/utils";

interface OrgRegionalSettingsFormProps {
  draft: OrganizationLocalizationSettings;
  updateDraft: <K extends keyof OrganizationLocalizationSettings>(
    key: K,
    val: OrganizationLocalizationSettings[K],
  ) => void;
  canEdit: boolean;
  isDisabled: boolean;
  isDirty: boolean;
  isSaving: boolean;
  languageOptions: Array<{ value: OrgLanguage; label: string }>;
  timezoneOptions: Array<{ value: string; label: string }>;
  currencyOptions: Array<{ value: CurrencyCode; label: string }>;
  onSave: (e: FormEvent) => void;
  onReset: () => void;
  previewDateIso: string;
}

export function OrgRegionalSettingsForm({
  draft,
  updateDraft,
  canEdit,
  isDisabled,
  isDirty,
  isSaving,
  languageOptions,
  timezoneOptions,
  currencyOptions,
  onSave,
  onReset,
  previewDateIso,
}: OrgRegionalSettingsFormProps) {
  const { t } = useI18n();

  return (
    <SettingsCard className="space-y-5">
      <div className="flex items-start gap-3 pb-4 border-b border-border">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-muted/60 text-foreground shrink-0">
          <Globe className="h-5 w-5" aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-semibold text-foreground">
            {t("settings.localization.orgCardTitle")}
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            {t("settings.localization.orgCardSub")}
          </p>
        </div>
      </div>

      <form onSubmit={onSave} className="space-y-5">
        {!canEdit && (
          <SettingsReadOnlyBanner messageKey="settings.readOnlyAdmin" />
        )}

        {/* 1 & 2. Organization Default Language & Timezone */}
        <div className="grid grid-cols-1 2xl:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label
              htmlFor="org-default-language-trigger"
              className="block text-xs font-medium text-foreground"
            >
              {t("settings.localization.defaultLanguageLabel")}
            </label>
            <CustomSelect
              id="org-default-language"
              aria-label={t("settings.localization.defaultLanguageLabel")}
              value={draft.defaultLanguage}
              onChange={(val) =>
                updateDraft("defaultLanguage", val as OrgLanguage)
              }
              disabled={isDisabled}
              options={languageOptions}
              className="w-full"
            />
            <p className="text-xs text-muted-foreground">
              {t("settings.localization.defaultLanguageHint")}
            </p>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="org-timezone-trigger"
              className="block text-xs font-medium text-foreground"
            >
              {t("settings.localization.timezoneLabel")}
            </label>
            <CustomSelect
              id="org-timezone"
              aria-label={t("settings.localization.timezoneLabel")}
              value={draft.timezone}
              onChange={(val) => updateDraft("timezone", val)}
              disabled={isDisabled}
              searchable
              searchPlaceholder={t(
                "settings.localization.timezoneSearchPlaceholder",
              )}
              emptyText={t("settings.localization.timezoneNoMatch")}
              options={timezoneOptions}
              className="w-full"
            />
            <p className="text-xs text-muted-foreground">
              {t("settings.localization.timezoneHint")}
            </p>
          </div>
        </div>

        {/* 3. Date Format */}
        <div className="space-y-2">
          <label className="block text-xs font-medium text-foreground">
            {t("settings.localization.dateFormatLabel")}
          </label>
          <div
            className="grid grid-cols-1 sm:grid-cols-3 gap-2.5"
            role="radiogroup"
            aria-label={t("settings.localization.dateFormatLabel")}
          >
            {SUPPORTED_DATE_FORMATS.map((fmt) => {
              const selected = draft.dateFormat === fmt;
              const sample = formatDate(previewDateIso, "numeric", {
                ...draft,
                dateFormat: fmt,
              });
              return (
                <button
                  key={fmt}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  disabled={isDisabled}
                  onClick={() => updateDraft("dateFormat", fmt as DateFormat)}
                  className={cn(
                    "px-3.5 py-2.5 rounded-lg border text-left transition-colors focus-visible:outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50",
                    isDisabled
                      ? "opacity-60 cursor-not-allowed"
                      : "cursor-pointer",
                    selected
                      ? "border-primary bg-accent/60 text-foreground ring-1 ring-ring/30"
                      : "border-border bg-background hover:bg-accent/40 text-foreground",
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-mono font-semibold text-foreground">
                      {fmt}
                    </span>
                    <span
                      className={cn(
                        "h-3 w-3 rounded-full border flex items-center justify-center",
                        selected ? "border-primary" : "border-border",
                      )}
                    >
                      {selected && (
                        <span className="h-1.5 w-1.5 rounded-full bg-primary" />
                      )}
                    </span>
                  </div>
                  <div className="text-xs text-muted-foreground tabular-nums mt-1">
                    {sample}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* 4. Time Format */}
        <div className="space-y-2">
          <label className="block text-xs font-medium text-foreground">
            {t("settings.localization.timeFormatLabel")}
          </label>
          <div
            className="grid grid-cols-1 sm:grid-cols-2 gap-2.5"
            role="radiogroup"
            aria-label={t("settings.localization.timeFormatLabel")}
          >
            {SUPPORTED_TIME_FORMATS.map((tf) => {
              const selected = draft.timeFormat === tf;
              return (
                <button
                  key={tf}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  disabled={isDisabled}
                  onClick={() => updateDraft("timeFormat", tf as TimeFormat)}
                  className={cn(
                    "px-3.5 py-2.5 rounded-lg border text-left transition-colors focus-visible:outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50",
                    isDisabled
                      ? "opacity-60 cursor-not-allowed"
                      : "cursor-pointer",
                    selected
                      ? "border-primary bg-accent/60 text-foreground ring-1 ring-ring/30"
                      : "border-border bg-background hover:bg-accent/40 text-foreground",
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-foreground">
                      {tf === "24H"
                        ? t("settings.localization.timeFormat24H")
                        : t("settings.localization.timeFormat12H")}
                    </span>
                    <span
                      className={cn(
                        "h-3 w-3 shrink-0 rounded-full border flex items-center justify-center",
                        selected ? "border-primary" : "border-border",
                      )}
                    >
                      {selected && (
                        <span className="h-1.5 w-1.5 rounded-full bg-primary" />
                      )}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* 5. Name Display Order */}
        <div className="space-y-2">
          <label className="block text-xs font-medium text-foreground">
            {t("settings.localization.nameOrderLabel")}
          </label>
          <div
            className="grid grid-cols-1 sm:grid-cols-2 gap-2.5"
            role="radiogroup"
            aria-label={t("settings.localization.nameOrderLabel")}
          >
            {SUPPORTED_NAME_DISPLAY_ORDERS.map((order) => {
              const selected = draft.nameDisplayOrder === order;
              return (
                <button
                  key={order}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  disabled={isDisabled}
                  onClick={() =>
                    updateDraft("nameDisplayOrder", order as NameDisplayOrder)
                  }
                  className={cn(
                    "px-3.5 py-2.5 rounded-lg border text-left transition-colors focus-visible:outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50",
                    isDisabled
                      ? "opacity-60 cursor-not-allowed"
                      : "cursor-pointer",
                    selected
                      ? "border-primary bg-accent/60 text-foreground ring-1 ring-ring/30"
                      : "border-border bg-background hover:bg-accent/40 text-foreground",
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-foreground">
                      {order === "FIRST_LAST"
                        ? t("settings.localization.nameOrderFirstLast")
                        : t("settings.localization.nameOrderLastFirst")}
                    </span>
                    <span
                      className={cn(
                        "h-3 w-3 shrink-0 rounded-full border flex items-center justify-center",
                        selected ? "border-primary" : "border-border",
                      )}
                    >
                      {selected && (
                        <span className="h-1.5 w-1.5 rounded-full bg-primary" />
                      )}
                    </span>
                  </div>
                  <div className="text-xs text-muted-foreground mt-0.5">
                    {order === "FIRST_LAST"
                      ? t("settings.localization.nameOrderFirstLastExample")
                      : t("settings.localization.nameOrderLastFirstExample")}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* 6. Default Salary Currency */}
        <div className="space-y-1.5 2xl:max-w-[calc(50%-0.5rem)]">
          <label
            htmlFor="org-default-currency-trigger"
            className="block text-xs font-medium text-foreground"
          >
            {t("settings.localization.currencyLabel")}
          </label>
          <CustomSelect
            id="org-default-currency"
            aria-label={t("settings.localization.currencyLabel")}
            value={draft.defaultCurrency}
            onChange={(val) =>
              updateDraft(
                "defaultCurrency",
                (val ||
                  DEFAULT_ORG_LOCALIZATION.defaultCurrency) as CurrencyCode,
              )
            }
            disabled={isDisabled}
            options={currencyOptions}
            className="w-full"
          />
          <p className="text-xs text-muted-foreground">
            {t("settings.localization.currencyHint")}
          </p>
        </div>

        {canEdit && (
          <FormActionBar
            onCancel={onReset}
            cancelLabel={t("settings.localization.resetButton")}
            cancelDisabled={!isDirty || isDisabled}
            submitDisabled={!isDirty || isDisabled}
            isSubmitting={isSaving}
            isDirty={isDirty}
            showDirtyHint
            submitLabel={t("common.saveChanges")}
          />
        )}
      </form>
    </SettingsCard>
  );
}
