"use client";

import { useState, type FormEvent } from "react";
import { ShieldCheck } from "lucide-react";
import {
  PERMANENT_PURGE_HOUR_LABEL,
  REJECTED_APPLICATION_RETENTION_DEFAULT_DAYS,
  REJECTED_APPLICATION_RETENTION_MAX_DAYS,
  REJECTED_APPLICATION_RETENTION_MIN_DAYS,
  REJECTED_APPLICATION_RETENTION_PRESETS,
} from "@haihire/shared";
import { SettingsCard } from "@/components/settings/settings-card";
import { FieldError, FormActionBar } from "@/components/shared";
import { Input } from "@/components/ui/input";
import { useUpdateMyOrgMutation } from "@/hooks/use-queries";
import { useI18n } from "@/i18n";
import { getApiErrorMessage } from "@/lib/api-error";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import type { Organization } from "@/types";

interface OrgDataRetentionCardProps {
  savedOrg?: Organization | null;
  canEditRetention: boolean;
  isOrgLoading: boolean;
  onOrgUpdated?: (org: Organization) => void;
}

export function OrgDataRetentionCard({
  savedOrg,
  canEditRetention,
  isOrgLoading,
  onOrgUpdated,
}: OrgDataRetentionCardProps) {
  const { t } = useI18n();
  const updateOrgMutation = useUpdateMyOrgMutation();

  const persistedDays =
    typeof savedOrg?.rejectedApplicationRetentionDays === "number"
      ? savedOrg.rejectedApplicationRetentionDays
      : REJECTED_APPLICATION_RETENTION_DEFAULT_DAYS;

  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const rawValue = draft ?? String(persistedDays);
  const parsedValue = Number(rawValue);
  const isWholeInRange =
    rawValue.trim() !== "" &&
    Number.isInteger(parsedValue) &&
    parsedValue >= REJECTED_APPLICATION_RETENTION_MIN_DAYS &&
    parsedValue <= REJECTED_APPLICATION_RETENTION_MAX_DAYS;
  const isDirty = rawValue.trim() !== String(persistedDays);
  const canSubmit =
    canEditRetention &&
    !isOrgLoading &&
    !updateOrgMutation.isPending &&
    isDirty;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;

    if (!isWholeInRange) {
      setError(
        t("settings.dataRetention.rangeError", {
          min: REJECTED_APPLICATION_RETENTION_MIN_DAYS,
          max: REJECTED_APPLICATION_RETENTION_MAX_DAYS,
        }),
      );
      return;
    }

    setError(null);
    try {
      const updated = await updateOrgMutation.mutateAsync({
        rejectedApplicationRetentionDays: parsedValue,
      });
      if (updated && onOrgUpdated) {
        onOrgUpdated(updated);
      }
      setDraft(null);
      toast.success(t("settings.dataRetention.saveSuccess"));
    } catch (err: unknown) {
      toast.error(
        getApiErrorMessage(err, t, "settings.dataRetention.saveError"),
      );
    }
  };

  const disabled =
    !canEditRetention || isOrgLoading || updateOrgMutation.isPending;

  return (
    <SettingsCard data-testid="org-data-retention-card" className="space-y-4">
      <div className="flex items-start gap-3 pb-4 border-b border-border">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 border border-primary/20 text-primary shrink-0">
          <ShieldCheck className="h-5 w-5" aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-semibold text-foreground">
            {t("settings.dataRetention.title")}
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            {t("settings.dataRetention.subtitle")}
          </p>
        </div>
      </div>

      {!canEditRetention && (
        <p className="rounded-lg border border-border bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
          {t("settings.dataRetention.ownerAdminOnlyHint")}
        </p>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div className="space-y-2">
          <label
            htmlFor="rejected-retention-days-input"
            className="block text-xs font-medium text-foreground"
          >
            {t("settings.dataRetention.label")}
          </label>

          <div className="flex flex-wrap gap-1.5">
            {REJECTED_APPLICATION_RETENTION_PRESETS.map((preset) => {
              const isSelected =
                parsedValue === preset && rawValue.trim() !== "";
              return (
                <button
                  key={preset}
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    setDraft(String(preset));
                    setError(null);
                  }}
                  className={cn(
                    "rounded-md border px-2.5 py-1 text-xs font-medium tabular-nums transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-50",
                    isSelected
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  {t("settings.dataRetention.presetOption", { days: preset })}
                </button>
              );
            })}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-1">
            <label
              htmlFor="rejected-retention-days-input"
              className="text-xs text-muted-foreground shrink-0"
            >
              {t("settings.dataRetention.customLabel")}
            </label>
            <Input
              id="rejected-retention-days-input"
              type="number"
              min={REJECTED_APPLICATION_RETENTION_MIN_DAYS}
              max={REJECTED_APPLICATION_RETENTION_MAX_DAYS}
              step={1}
              value={rawValue}
              disabled={disabled}
              aria-invalid={Boolean(error) || undefined}
              aria-describedby={
                error ? "rejected-retention-days-error" : undefined
              }
              onChange={(e) => {
                setDraft(e.target.value);
                setError(null);
              }}
              className="w-full sm:w-28 tabular-nums"
            />
          </div>
          <FieldError
            id="rejected-retention-days-error"
            message={error ?? undefined}
          />
          <p className="text-xs text-muted-foreground">
            {t("settings.dataRetention.rangeHint", {
              min: REJECTED_APPLICATION_RETENTION_MIN_DAYS,
              max: REJECTED_APPLICATION_RETENTION_MAX_DAYS,
            })}
          </p>
          <p className="text-xs text-muted-foreground">
            {t("settings.dataRetention.hint", {
              days: isWholeInRange ? parsedValue : persistedDays,
              hour: PERMANENT_PURGE_HOUR_LABEL,
            })}
          </p>
        </div>

        {canEditRetention && (
          <FormActionBar
            onCancel={() => {
              setDraft(null);
              setError(null);
            }}
            cancelDisabled={!isDirty}
            isSubmitting={updateOrgMutation.isPending}
            submitDisabled={!canSubmit}
            isDirty={isDirty}
            showDirtyHint
            submitLabel={t("common.saveChanges")}
          />
        )}
      </form>
    </SettingsCard>
  );
}
