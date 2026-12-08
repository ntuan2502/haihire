"use client";

import { useState, useEffect, useId, type FormEvent } from "react";
import { useI18n } from "@/i18n";
import {
  WEBHOOK_CHAT_ID_MAX_LENGTH,
  WEBHOOK_SECRET_MAX_LENGTH,
  WEBHOOK_URL_MAX_LENGTH,
  isValidHttpUrl,
  type WebhookSettingResponse,
  type WebhookEventType,
  type WebhookProviderType,
} from "@haihire/shared";
import { Send, HelpCircle } from "lucide-react";
import { Input } from "@/components/ui/input";
import {
  AppButton,
  FormModal,
  CustomSelect,
  FieldError,
  PasswordInput,
  ToggleSwitch,
  type CustomSelectOption,
} from "@/components/shared";
import { useFormErrors } from "@/hooks/use-form-errors";
import { toast } from "@/lib/toast";

export interface WebhookModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingSetting: WebhookSettingResponse | null;
  onSave: (payload: {
    eventType: WebhookEventType;
    provider: WebhookProviderType;
    webhookUrl: string;
    secretToken?: string;
    chatId?: string;
    isEnabled: boolean;
    id?: string;
  }) => Promise<void>;
  onTest: (payload: {
    eventType: WebhookEventType;
    provider: WebhookProviderType;
    webhookUrl: string;
    secretToken?: string;
    chatId?: string;
    id?: string;
  }) => Promise<void>;
  isSaving: boolean;
  isTesting: boolean;
}

export function WebhookModal({
  isOpen,
  onClose,
  editingSetting,
  onSave,
  onTest,
  isSaving,
  isTesting,
}: WebhookModalProps) {
  const { t } = useI18n();
  const baseId = useId();
  const eventTypeSelectId = `${baseId}-event`;
  const providerSelectId = `${baseId}-provider`;
  const urlInputId = `${baseId}-url`;
  const chatIdInputId = `${baseId}-chat`;
  const secretInputId = `${baseId}-secret`;
  const enabledCheckboxId = `${baseId}-enabled`;

  const [eventType, setEventType] = useState<WebhookEventType>("DLQ_ALERT");
  const [provider, setProvider] = useState<WebhookProviderType>("TELEGRAM");
  const [webhookUrl, setWebhookUrl] = useState("");
  const [secretToken, setSecretToken] = useState("");
  const [chatId, setChatId] = useState("");
  const [isEnabled, setIsEnabled] = useState(true);
  const {
    fieldErrors,
    setFieldErrors,
    formError,
    setFormError,
    clearFieldError,
    clearAllErrors,
    applyValidationErrors,
    applyApiError,
  } = useFormErrors<"webhookUrl" | "chatId" | "secretToken">({
    order: ["webhookUrl", "chatId", "secretToken"],
    idMap: {
      webhookUrl: urlInputId,
      chatId: chatIdInputId,
      secretToken: secretInputId,
    },
  });

  useEffect(() => {
    clearAllErrors();
    if (editingSetting) {
      setEventType(editingSetting.eventType);
      setProvider(editingSetting.provider);
      setWebhookUrl(editingSetting.webhookUrl);
      setSecretToken(editingSetting.secretToken || "");
      setChatId(editingSetting.chatId || "");
      setIsEnabled(editingSetting.isEnabled);
    } else {
      setEventType("DLQ_ALERT");
      setProvider("TELEGRAM");
      setWebhookUrl("");
      setSecretToken("");
      setChatId("");
      setIsEnabled(true);
    }
  }, [editingSetting, isOpen, clearAllErrors]);

  const eventTypeOptions: CustomSelectOption<WebhookEventType>[] = [
    {
      value: "DLQ_ALERT",
      label: t("settings.integrations.webhooks.eventTypes.DLQ_ALERT"),
    },
    {
      value: "ORPHAN_SPIKE",
      label: t("settings.integrations.webhooks.eventTypes.ORPHAN_SPIKE"),
    },
    {
      value: "JOB_POSTED",
      label: t("settings.integrations.webhooks.eventTypes.JOB_POSTED"),
    },
  ];

  const providerOptions: CustomSelectOption<WebhookProviderType>[] = [
    {
      value: "TELEGRAM",
      label: t("settings.integrations.webhooks.providers.TELEGRAM"),
    },
    {
      value: "DISCORD",
      label: t("settings.integrations.webhooks.providers.DISCORD"),
    },
    {
      value: "GENERIC",
      label: t("settings.integrations.webhooks.providers.GENERIC"),
    },
  ];

  const getDynamicPlaceholder = (p: WebhookProviderType) => {
    switch (p) {
      case "TELEGRAM":
        return "https://api.telegram.org/bot<token>/sendMessage";
      case "DISCORD":
        return "https://discord.com/api/webhooks/<id>/<token>";
      case "GENERIC":
        return "https://example.com/api/webhooks";
    }
  };

  const isBusy = isSaving || isTesting;
  const isDirty = !editingSetting
    ? true
    : eventType !== editingSetting.eventType ||
      provider !== editingSetting.provider ||
      webhookUrl.trim() !== editingSetting.webhookUrl.trim() ||
      secretToken !== (editingSetting.secretToken || "") ||
      chatId.trim() !== (editingSetting.chatId || "").trim() ||
      isEnabled !== editingSetting.isEnabled;
  const hasRequiredFields = Boolean(
    webhookUrl.trim() && (provider !== "TELEGRAM" || chatId.trim()),
  );

  const validateWebhookFields = () => {
    const trimmedUrl = webhookUrl.trim();
    const trimmedChatId = chatId.trim();
    const errs: { webhookUrl?: string; chatId?: string; secretToken?: string } =
      {};
    if (!trimmedUrl) {
      errs.webhookUrl = t("validation.webhookUrlRequired");
    } else if (
      !(editingSetting && trimmedUrl.includes("***")) &&
      !isValidHttpUrl(trimmedUrl)
    ) {
      errs.webhookUrl = t("validation.invalidUrl");
    }
    if (provider === "TELEGRAM" && !trimmedChatId) {
      errs.chatId = t("validation.chatIdRequired");
    }
    if (applyValidationErrors(errs)) {
      return false;
    }
    clearAllErrors();
    return true;
  };

  const handleWebhookApiError = (err: unknown) => {
    const { hasFieldErrors, message } = applyApiError(err, {
      fieldMap: {
        webhookUrl: "webhookUrl",
        chatId: "chatId",
        secretToken: "secretToken",
      },
      codeToField: {
        WEBHOOK_PROVIDER_MISMATCH: "webhookUrl",
      },
      fallbackKey: "errors.GENERIC_ERROR",
      t,
    });
    if (!hasFieldErrors && message) {
      toast.error(message);
    }
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (isBusy) return;
    setFormError(null);
    if (!validateWebhookFields()) return;

    try {
      await onSave({
        id: editingSetting?.id,
        eventType,
        provider,
        webhookUrl: webhookUrl.trim(),
        secretToken: provider === "GENERIC" ? secretToken : undefined,
        chatId: provider === "TELEGRAM" ? chatId : undefined,
        isEnabled,
      });
    } catch (err: unknown) {
      handleWebhookApiError(err);
    }
  };

  const handleTest = async () => {
    if (isBusy) return;
    setFormError(null);
    if (!validateWebhookFields()) return;

    try {
      await onTest({
        id: editingSetting?.id,
        eventType,
        provider,
        webhookUrl: webhookUrl.trim(),
        secretToken: provider === "GENERIC" ? secretToken : undefined,
        chatId: provider === "TELEGRAM" ? chatId : undefined,
      });
    } catch (err: unknown) {
      handleWebhookApiError(err);
    }
  };

  return (
    <FormModal
      isOpen={isOpen}
      onClose={onClose}
      onSubmit={handleSave}
      title={
        editingSetting
          ? t("settings.integrations.webhooks.modal.editTitle")
          : t("settings.integrations.webhooks.modal.addTitle")
      }
      size="md"
      noValidate={true}
      isSubmitting={isBusy}
      error={formError}
      bodyClassName="space-y-4"
      footer={
        <div className="w-full flex flex-col sm:flex-row items-center justify-between gap-2">
          <AppButton
            type="button"
            variant="outline"
            size="sm"
            icon={Send}
            pending={isTesting}
            onClick={handleTest}
            disabled={isBusy || !hasRequiredFields}
            className="w-full sm:w-auto"
          >
            {isTesting
              ? t("settings.integrations.webhooks.modal.testingButton")
              : t("settings.integrations.webhooks.modal.testButton")}
          </AppButton>

          <div className="flex items-center justify-end gap-2 w-full sm:w-auto">
            <AppButton
              type="button"
              variant="outline"
              size="sm"
              disabled={isBusy}
              onClick={onClose}
            >
              {t("common.cancel")}
            </AppButton>
            <AppButton
              type="submit"
              size="sm"
              pending={isSaving}
              disabled={
                isBusy ||
                !hasRequiredFields ||
                (Boolean(editingSetting) && !isDirty)
              }
            >
              {isSaving
                ? t("common.saving")
                : t("settings.integrations.webhooks.modal.save")}
            </AppButton>
          </div>
        </div>
      }
    >
      {/* Event Type Select */}
      <div className="space-y-1.5">
        <label
          htmlFor={`${eventTypeSelectId}-trigger`}
          className="text-xs font-medium text-foreground block"
        >
          {t("settings.integrations.webhooks.modal.eventType")}
        </label>
        <CustomSelect<WebhookEventType>
          id={eventTypeSelectId}
          value={eventType}
          onChange={(val) => setEventType(val)}
          options={eventTypeOptions}
          disabled={isBusy}
          className="w-full"
        />
      </div>

      {/* Provider Select */}
      <div className="space-y-1.5">
        <label
          htmlFor={`${providerSelectId}-trigger`}
          className="text-xs font-medium text-foreground block"
        >
          {t("settings.integrations.webhooks.modal.provider")}
        </label>
        <CustomSelect<WebhookProviderType>
          id={providerSelectId}
          value={provider}
          onChange={(val) => setProvider(val)}
          options={providerOptions}
          disabled={isBusy}
          className="w-full"
        />
      </div>

      {/* Webhook URL Input */}
      <div className="space-y-1.5">
        <label
          htmlFor={urlInputId}
          className="text-xs font-medium text-foreground block"
        >
          {t("settings.integrations.webhooks.modal.webhookUrl")}{" "}
          <span className="text-destructive" aria-hidden="true">
            *
          </span>
        </label>
        <Input
          id={urlInputId}
          type="text"
          maxLength={WEBHOOK_URL_MAX_LENGTH}
          value={webhookUrl}
          disabled={isBusy}
          aria-invalid={Boolean(fieldErrors.webhookUrl) || undefined}
          aria-describedby={
            fieldErrors.webhookUrl ? `${urlInputId}-error` : undefined
          }
          onChange={(e) => {
            setWebhookUrl(e.target.value);
            clearFieldError("webhookUrl");
          }}
          onBlur={() => {
            const trimmed = webhookUrl.trim();
            if (
              trimmed &&
              !(editingSetting && trimmed.includes("***")) &&
              !isValidHttpUrl(trimmed)
            ) {
              setFieldErrors((prev) => ({
                ...prev,
                webhookUrl: t("validation.invalidUrl"),
              }));
            }
          }}
          placeholder={getDynamicPlaceholder(provider)}
        />
        <FieldError
          id={`${urlInputId}-error`}
          message={fieldErrors.webhookUrl}
        />
        <p className="text-xs text-muted-foreground flex items-center gap-1 mt-1">
          <HelpCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>
            {provider === "TELEGRAM" &&
              t("settings.integrations.webhooks.modal.webhookUrlHint.telegram")}
            {provider === "DISCORD" &&
              t("settings.integrations.webhooks.modal.webhookUrlHint.discord")}
            {provider === "GENERIC" &&
              t("settings.integrations.webhooks.modal.webhookUrlHint.generic")}
          </span>
        </p>
      </div>

      {/* Telegram Chat ID (Conditional) */}
      {provider === "TELEGRAM" && (
        <div className="space-y-1.5">
          <label
            htmlFor={chatIdInputId}
            className="text-xs font-medium text-foreground block"
          >
            {t("settings.integrations.webhooks.modal.chatId")}{" "}
            <span className="text-destructive" aria-hidden="true">
              *
            </span>
          </label>
          <Input
            id={chatIdInputId}
            type="text"
            required
            aria-required="true"
            maxLength={WEBHOOK_CHAT_ID_MAX_LENGTH}
            value={chatId}
            disabled={isBusy}
            aria-invalid={Boolean(fieldErrors.chatId) || undefined}
            aria-describedby={
              fieldErrors.chatId ? `${chatIdInputId}-error` : undefined
            }
            onChange={(e) => {
              setChatId(e.target.value);
              clearFieldError("chatId");
            }}
            placeholder="-100123456789"
          />
          <FieldError
            id={`${chatIdInputId}-error`}
            message={fieldErrors.chatId}
          />
          <p className="text-xs text-muted-foreground mt-1">
            {t("settings.integrations.webhooks.modal.chatIdHint")}
          </p>
        </div>
      )}

      {/* Generic Secret Token (Conditional) */}
      {provider === "GENERIC" && (
        <div className="space-y-1.5">
          <label
            htmlFor={secretInputId}
            className="text-xs font-medium text-foreground block"
          >
            {t("settings.integrations.webhooks.modal.secretToken")}
          </label>
          <PasswordInput
            id={secretInputId}
            maxLength={WEBHOOK_SECRET_MAX_LENGTH}
            value={secretToken}
            disabled={isBusy}
            aria-invalid={Boolean(fieldErrors.secretToken) || undefined}
            aria-describedby={
              fieldErrors.secretToken ? `${secretInputId}-error` : undefined
            }
            onChange={(e) => {
              setSecretToken(e.target.value);
              clearFieldError("secretToken");
            }}
            placeholder="••••••••••••••••"
          />
          <FieldError
            id={`${secretInputId}-error`}
            message={fieldErrors.secretToken}
          />
          <p className="text-xs text-muted-foreground mt-1">
            {t("settings.integrations.webhooks.modal.secretTokenHint")}
          </p>
        </div>
      )}

      {/* Is Enabled Toggle */}
      <div className="flex items-center justify-between gap-2 pt-2">
        <label
          htmlFor={enabledCheckboxId}
          className="text-xs font-medium text-foreground select-none cursor-pointer"
        >
          {t("settings.integrations.webhooks.modal.isEnabled")}
        </label>
        <ToggleSwitch
          id={enabledCheckboxId}
          checked={isEnabled}
          disabled={isBusy}
          onCheckedChange={setIsEnabled}
        />
      </div>
    </FormModal>
  );
}
