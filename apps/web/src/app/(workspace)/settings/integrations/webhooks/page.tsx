"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import type {
  WebhookSettingResponse,
  WebhookEventType,
  WebhookProviderType,
} from "@haihire/shared";
import {
  WebhookSettingsTable,
  WebhookModal,
  DeleteWebhookModal,
} from "@/components/settings/integrations";
import { AppButton, LoadingSpinner } from "@/components/shared";
import { SettingsCard } from "@/components/settings/settings-card";
import { useHasPermission } from "@/hooks/use-has-permission";
import {
  useWebhookSettingsQuery,
  useCreateWebhookSettingMutation,
  useUpdateWebhookSettingMutation,
  useDeleteWebhookSettingMutation,
  useTestWebhookSettingMutation,
} from "@/hooks/use-queries";
import { useI18n } from "@/i18n";
import {
  getApiErrorCode,
  getApiErrorMessage,
  getApiFieldErrors,
} from "@/lib/api-error";
import { toast } from "@/lib/toast";

export default function WebhooksSettingsPage() {
  const { t } = useI18n();
  const canManageIntegrations = useHasPermission(
    "settings:manage_integrations",
  );

  const {
    data: webhookSettings = [],
    isLoading,
    isError,
    refetch,
  } = useWebhookSettingsQuery({
    enabled: canManageIntegrations,
  });
  const createMutation = useCreateWebhookSettingMutation();
  const updateMutation = useUpdateWebhookSettingMutation();
  const deleteMutation = useDeleteWebhookSettingMutation();
  const testMutation = useTestWebhookSettingMutation();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingSetting, setEditingSetting] =
    useState<WebhookSettingResponse | null>(null);
  const [deletingTarget, setDeletingTarget] = useState<{
    id: string;
    label?: string;
  } | null>(null);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);

  const handleOpenAdd = () => {
    setEditingSetting(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (setting: WebhookSettingResponse) => {
    setEditingSetting(setting);
    setIsModalOpen(true);
  };

  const handleSave = async (payload: {
    eventType: WebhookEventType;
    provider: WebhookProviderType;
    webhookUrl: string;
    secretToken?: string;
    chatId?: string;
    isEnabled: boolean;
    id?: string;
  }) => {
    try {
      if (payload.id) {
        await updateMutation.mutateAsync({
          id: payload.id,
          data: {
            eventType: payload.eventType,
            provider: payload.provider,
            webhookUrl: payload.webhookUrl,
            secretToken: payload.secretToken,
            chatId: payload.chatId,
            isEnabled: payload.isEnabled,
          },
        });
      } else {
        await createMutation.mutateAsync({
          eventType: payload.eventType,
          provider: payload.provider,
          webhookUrl: payload.webhookUrl,
          secretToken: payload.secretToken,
          chatId: payload.chatId,
          isEnabled: payload.isEnabled,
        });
      }
      toast.success(
        payload.id
          ? t("settings.integrations.webhooks.updateSuccess")
          : t("settings.integrations.webhooks.createSuccess"),
      );
      setIsModalOpen(false);
      setEditingSetting(null);
    } catch (err: unknown) {
      if (
        Object.keys(getApiFieldErrors(err)).length > 0 ||
        getApiErrorCode(err) === "WEBHOOK_PROVIDER_MISMATCH"
      ) {
        throw err;
      }
      toast.error(getApiErrorMessage(err, t, "errors.GENERIC_ERROR"));
    }
  };

  const handleDelete = async () => {
    if (!deletingTarget) return;
    try {
      await deleteMutation.mutateAsync(deletingTarget.id);
      toast.success(t("settings.integrations.webhooks.deleteSuccess"));
      setIsDeleteModalOpen(false);
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, t, "errors.GENERIC_ERROR"));
    }
  };

  const handleTest = async (payload: {
    eventType: WebhookEventType;
    provider: WebhookProviderType;
    webhookUrl: string;
    secretToken?: string;
    chatId?: string;
    id?: string;
  }) => {
    try {
      if (
        payload.id &&
        (!payload.webhookUrl || payload.webhookUrl.includes("***"))
      ) {
        await testMutation.mutateAsync({ id: payload.id });
      } else {
        await testMutation.mutateAsync({
          eventType: payload.eventType,
          provider: payload.provider,
          webhookUrl: payload.webhookUrl,
          secretToken: payload.secretToken,
          chatId: payload.chatId,
        });
      }
      toast.success(t("settings.integrations.webhooks.modal.testSuccess"));
    } catch (err: unknown) {
      if (
        Object.keys(getApiFieldErrors(err)).length > 0 ||
        getApiErrorCode(err) === "WEBHOOK_PROVIDER_MISMATCH"
      ) {
        throw err;
      }
      toast.error(
        getApiErrorMessage(
          err,
          t,
          "settings.integrations.webhooks.modal.testFailed",
        ),
      );
    }
  };

  const handleTestRow = async (setting: WebhookSettingResponse) => {
    try {
      await testMutation.mutateAsync({ id: setting.id });
      toast.success(t("settings.integrations.webhooks.modal.testSuccess"));
    } catch (err: unknown) {
      toast.error(
        getApiErrorMessage(
          err,
          t,
          "settings.integrations.webhooks.modal.testFailed",
        ),
      );
    }
  };

  if (!canManageIntegrations) {
    return null;
  }

  if (isLoading && webhookSettings.length === 0) {
    return <LoadingSpinner />;
  }

  if (isError) {
    return (
      <SettingsCard>
        <div
          role="alert"
          className="flex flex-col items-start gap-3 py-2 text-sm text-destructive"
        >
          <p>{t("settings.integrations.webhooks.loadError")}</p>
          <AppButton
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void refetch?.()}
          >
            {t("common.retry")}
          </AppButton>
        </div>
      </SettingsCard>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <AppButton
          id="add-webhook-btn"
          icon={Plus}
          responsiveIconOnly
          onClick={handleOpenAdd}
        >
          {t("settings.integrations.webhooks.addButton")}
        </AppButton>
      </div>

      <WebhookSettingsTable
        webhookSettings={webhookSettings}
        isLoading={isLoading}
        isAdmin={canManageIntegrations}
        onOpenEdit={handleOpenEdit}
        onDelete={(id) => {
          const found = webhookSettings.find((s) => s.id === id);
          setDeletingTarget({
            id,
            label: found?.webhookUrl || found?.provider,
          });
          setIsDeleteModalOpen(true);
        }}
        onTest={handleTestRow}
        isTesting={testMutation.isPending}
      />

      <WebhookModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setEditingSetting(null);
        }}
        editingSetting={editingSetting}
        onSave={handleSave}
        onTest={handleTest}
        isSaving={createMutation.isPending || updateMutation.isPending}
        isTesting={testMutation.isPending}
      />

      <DeleteWebhookModal
        isOpen={isDeleteModalOpen}
        onClose={() => setIsDeleteModalOpen(false)}
        onConfirm={handleDelete}
        isDeleting={deleteMutation.isPending}
        targetLabel={deletingTarget?.label}
      />
    </div>
  );
}
