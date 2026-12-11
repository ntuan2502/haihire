"use client";

import { useState, type FormEvent } from "react";
import { Activity, Clock, ShieldAlert } from "lucide-react";
import {
  AUDIT_CLEANUP_HOUR_LABEL,
  AUDIT_RETENTION_PRESETS,
} from "@haihire/shared";
import {
  ConfirmDestructiveModal,
  FormModal,
  MetricCard,
} from "@/components/shared";
import {
  useAuditLogStatsQuery,
  useUpdateAuditLogRetentionMutation,
} from "@/hooks/use-queries";
import { useI18n } from "@/i18n";
import { getApiErrorMessage } from "@/lib/api-error";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";

export interface AuditLogStatsBarProps {
  isConfigOpen?: boolean;
  onConfigOpenChange?: (open: boolean) => void;
}

export function AuditLogStatsBar({
  isConfigOpen = false,
  onConfigOpenChange,
}: AuditLogStatsBarProps) {
  const { t } = useI18n();
  const { data: stats, isLoading } = useAuditLogStatsQuery();
  const updateRetentionMutation = useUpdateAuditLogRetentionMutation();

  const [isShortenConfirmOpen, setIsShortenConfirmOpen] = useState(false);
  const [draftDays, setDraftDays] = useState<number | null | undefined>(
    undefined,
  );
  const [modalError, setModalError] = useState<string | null>(null);

  const retentionDays = stats?.retentionDays ?? null;
  const selectedDays = draftDays !== undefined ? draftDays : retentionDays;
  const retentionDisplay =
    typeof retentionDays === "number"
      ? t("settings.auditLog.retentionDaysValue", { days: retentionDays })
      : t("settings.auditLog.retentionUnlimitedValue");

  const handleCloseModal = () => {
    if (!updateRetentionMutation.isPending) {
      setDraftDays(undefined);
      setModalError(null);
      onConfigOpenChange?.(false);
    }
  };

  const isShorteningRetention =
    selectedDays !== retentionDays &&
    selectedDays !== null &&
    (retentionDays === null || selectedDays < retentionDays);

  const executeSaveRetention = async () => {
    setModalError(null);
    try {
      await updateRetentionMutation.mutateAsync(selectedDays);
      toast.success(t("settings.auditLog.retentionSaveSuccess"));
      setIsShortenConfirmOpen(false);
      setDraftDays(undefined);
      onConfigOpenChange?.(false);
    } catch (err) {
      const message = getApiErrorMessage(err, t);
      setModalError(message);
      toast.error(message);
      setIsShortenConfirmOpen(false);
    }
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setModalError(null);
    if (isShorteningRetention) {
      setIsShortenConfirmOpen(true);
      return;
    }
    await executeSaveRetention();
  };

  return (
    <>
      <div
        data-testid="audit-log-stats-bar"
        className="grid grid-cols-1 lg:grid-cols-3 gap-4"
      >
        <MetricCard
          label={t("settings.auditLog.statsEvents24h")}
          value={isLoading ? "—" : (stats?.total24h ?? 0)}
          subtext={t("settings.auditLog.statsEvents24hSub")}
          icon={Activity}
          color="blue"
        />

        <MetricCard
          label={t("settings.auditLog.statsSensitive7d")}
          value={isLoading ? "—" : (stats?.sensitive7d ?? 0)}
          subtext={t("settings.auditLog.statsSensitive7dSub")}
          icon={ShieldAlert}
          color={stats && stats.sensitive7d > 0 ? "amber" : "slate"}
        />

        <div className="p-4 sm:p-5 rounded-xl bg-card text-card-foreground border border-border flex items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <p className="text-xs font-medium text-muted-foreground truncate">
                {t("settings.auditLog.statsRetentionLabel")}
              </p>
            </div>
            <div className="flex items-baseline gap-2 mt-1">
              <span
                data-testid="audit-retention-value"
                className="text-2xl sm:text-3xl font-medium font-mono tabular-nums text-foreground tracking-tight"
              >
                {isLoading ? "—" : retentionDisplay}
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5 truncate">
              {t("settings.auditLog.retentionSubtitle", {
                hour: AUDIT_CLEANUP_HOUR_LABEL,
              })}
            </p>
          </div>

          <div className="h-11 w-11 rounded-xl flex items-center justify-center shrink-0 border bg-secondary text-muted-foreground border-border">
            <Clock className="h-5 w-5" aria-hidden="true" />
          </div>
        </div>
      </div>

      <FormModal
        isOpen={isConfigOpen}
        onClose={handleCloseModal}
        onSubmit={handleSave}
        title={t("settings.auditLog.retentionModalTitle")}
        description={t("settings.auditLog.retentionModalDesc")}
        icon={<Clock className="h-4 w-4 text-primary" aria-hidden="true" />}
        size="sm"
        isSubmitting={updateRetentionMutation.isPending}
        submitDisabled={selectedDays === retentionDays}
        submitLabel={t("settings.auditLog.retentionSaveBtn")}
        error={modalError}
      >
        <div className="space-y-3">
          <div>
            <p className="text-xs font-semibold text-foreground">
              {t("settings.auditLog.retentionOptionLabel")}
            </p>
            <p className="text-xs text-muted-foreground mt-0.5">
              {t("settings.auditLog.retentionOptionDesc")}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {AUDIT_RETENTION_PRESETS.map((preset) => {
              const isSelected = selectedDays === preset;
              const label =
                preset === null
                  ? t("settings.auditLog.retentionUnlimitedValue")
                  : t("settings.auditLog.retentionDaysValue", { days: preset });
              return (
                <button
                  key={preset === null ? "unlimited" : String(preset)}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setDraftDays(preset)}
                  className={cn(
                    "flex items-center justify-between px-3 py-2.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer",
                    isSelected
                      ? "border-primary bg-primary/10 text-foreground font-semibold"
                      : "border-border bg-background text-muted-foreground hover:text-foreground hover:border-border/80",
                  )}
                >
                  <span>{label}</span>
                  <span
                    className={cn(
                      "h-2 w-2 rounded-full",
                      isSelected ? "bg-primary" : "bg-muted-foreground/30",
                    )}
                    aria-hidden="true"
                  />
                </button>
              );
            })}
          </div>
        </div>
      </FormModal>

      <ConfirmDestructiveModal
        isOpen={isShortenConfirmOpen}
        onClose={() => setIsShortenConfirmOpen(false)}
        onConfirm={executeSaveRetention}
        title={t("settings.auditLog.retentionShortenConfirmTitle")}
        description={t("settings.auditLog.retentionShortenConfirmDesc", {
          days: selectedDays ?? 0,
          hour: AUDIT_CLEANUP_HOUR_LABEL,
        })}
        confirmButtonLabel={t(
          "settings.auditLog.retentionShortenConfirmAction",
        )}
        cancelButtonLabel={t("common.cancel")}
        isLoading={updateRetentionMutation.isPending}
        variant="danger"
      />
    </>
  );
}
