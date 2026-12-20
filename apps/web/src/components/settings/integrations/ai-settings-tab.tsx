"use client";

import { useEffect, useState } from "react";
import { AlertCircle, Brain, KeyRound, Lock } from "lucide-react";
import {
  AppButton,
  ConfirmDestructiveModal,
  LoadingSpinner,
  ToggleSwitch,
  StatusBadge,
} from "@/components/shared";
import { SettingsCard } from "@/components/settings/settings-card";
import {
  useAiOverviewQuery,
  useUpdateAiPolicyMutation,
} from "@/hooks/use-queries";
import { useI18n } from "@/i18n";
import { getApiErrorMessage } from "@/lib/api-error";
import { toast } from "@/lib/toast";
import { AiConnectionsSection } from "./ai-connections-section";
import { AiRoutingSection } from "./ai-routing-section";

export function AiSettingsTab() {
  const { t } = useI18n();
  const { data: overview, isLoading, isError, refetch } = useAiOverviewQuery();
  const updatePolicyMutation = useUpdateAiPolicyMutation();

  const [isEnabled, setIsEnabled] = useState(true);
  const [autoScoreApplications, setAutoScoreApplications] = useState(false);
  const [isDisableConfirmOpen, setIsDisableConfirmOpen] = useState(false);

  useEffect(() => {
    if (!overview) return;
    setIsEnabled(overview.policy.isEnabled);
    setAutoScoreApplications(overview.policy.autoScoreApplications);
  }, [overview]);

  if (isLoading) {
    return <LoadingSpinner />;
  }

  if (isError || !overview) {
    return (
      <SettingsCard>
        <div
          role="alert"
          className="flex flex-col items-center justify-center gap-3 py-6 text-center"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-destructive/10 text-destructive">
            <AlertCircle className="h-5 w-5" aria-hidden="true" />
          </div>
          <p className="text-xs font-medium text-destructive max-w-sm">
            {t("settings.integrations.ai.overviewLoadError")}
          </p>
          <AppButton
            type="button"
            variant="outline"
            onClick={() => void refetch?.()}
          >
            {t("common.retry")}
          </AppButton>
        </div>
      </SettingsCard>
    );
  }

  const activeCount = overview.connections.filter((c) => c.isEnabled).length;
  const totalCount = overview.connections.length;

  const executeToggleMaster = async (nextEnabled: boolean) => {
    setIsEnabled(nextEnabled);
    try {
      await updatePolicyMutation.mutateAsync({
        isEnabled: nextEnabled,
        autoScoreApplications,
        defaultRouteMode: overview.policy.defaultRouteMode,
        defaultRouteTargets: overview.policy.defaultRouteTargets,
      });
      toast.success(t("settings.integrations.ai.policySaved"));
      setIsDisableConfirmOpen(false);
    } catch (err: unknown) {
      setIsEnabled(!nextEnabled);
      toast.error(getApiErrorMessage(err, t, "errors.GENERIC_ERROR"));
    }
  };

  const handleToggleMaster = async () => {
    const nextEnabled = !isEnabled;
    if (!nextEnabled) {
      setIsDisableConfirmOpen(true);
      return;
    }
    await executeToggleMaster(true);
  };

  const handleToggleAutoScore = async () => {
    if (!isEnabled) return;
    const nextAutoScore = !autoScoreApplications;
    setAutoScoreApplications(nextAutoScore);
    try {
      await updatePolicyMutation.mutateAsync({
        isEnabled,
        autoScoreApplications: nextAutoScore,
        defaultRouteMode: overview.policy.defaultRouteMode,
        defaultRouteTargets: overview.policy.defaultRouteTargets,
      });
      toast.success(t("settings.integrations.ai.policySaved"));
    } catch (err: unknown) {
      setAutoScoreApplications(!nextAutoScore);
      toast.error(getApiErrorMessage(err, t, "errors.GENERIC_ERROR"));
    }
  };

  const isLocked = !isEnabled;

  return (
    <div className="space-y-4">
      {/* Compact Header Policy Card */}
      <SettingsCard className="p-5 sm:p-6 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary shrink-0">
              <Brain className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="flex items-center gap-2 flex-wrap min-w-0">
              <h2 className="text-sm font-semibold text-foreground">
                {t("settings.integrations.ai.title")}
              </h2>
              <StatusBadge variant="secondary" className="text-xs font-medium">
                {t("settings.integrations.ai.activeConnectionsBadge", {
                  active: activeCount,
                  total: totalCount,
                })}
              </StatusBadge>
            </div>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-2.5 w-full sm:w-auto shrink-0">
            <span className="text-xs font-medium text-foreground">
              {t("settings.integrations.ai.enabledLabel")}
            </span>
            <ToggleSwitch
              checked={isEnabled}
              disabled={updatePolicyMutation.isPending}
              ariaLabel={t("settings.integrations.ai.enabledLabel")}
              onCheckedChange={() => handleToggleMaster()}
            />
          </div>
        </div>

        {isLocked && (
          <div
            role="status"
            className="flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300"
          >
            <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{t("settings.integrations.ai.disabledLockNotice")}</span>
          </div>
        )}
      </SettingsCard>

      {/* Sections: Multi-API Keys + Per-feature & Proxy Routing */}
      <div className="grid grid-cols-1 2xl:grid-cols-12 gap-4 items-start min-w-0">
        <div className="2xl:col-span-5 min-w-0">
          <AiConnectionsSection
            connections={overview.connections}
            policy={overview.policy}
            routes={overview.routes}
            disabled={isLocked}
          />
        </div>

        <div className="2xl:col-span-7 min-w-0">
          <AiRoutingSection
            connections={overview.connections}
            policy={overview.policy}
            routes={overview.routes}
            masterEnabled={isEnabled}
            autoScoreApplications={autoScoreApplications}
            onToggleAutoScore={handleToggleAutoScore}
            isUpdatingAutoScore={updatePolicyMutation.isPending}
            disabled={isLocked}
          />
        </div>
      </div>

      {/* Security Footer */}
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <KeyRound className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{t("settings.integrations.ai.securityNote")}</span>
      </div>

      <ConfirmDestructiveModal
        isOpen={isDisableConfirmOpen}
        onClose={() => setIsDisableConfirmOpen(false)}
        onConfirm={() => executeToggleMaster(false)}
        title={t("settings.integrations.ai.disableMasterTitle")}
        description={t("settings.integrations.ai.disableMasterDesc")}
        confirmButtonLabel={t("settings.integrations.ai.disableMasterAction")}
        cancelButtonLabel={t("common.cancel")}
        isLoading={updatePolicyMutation.isPending}
        variant="warning"
      />
    </div>
  );
}
