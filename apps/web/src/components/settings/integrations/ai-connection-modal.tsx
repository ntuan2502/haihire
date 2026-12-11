"use client";

import { useEffect, useId, useMemo, useState, type FormEvent } from "react";
import {
  AI_API_KEY_MAX_LENGTH,
  AI_BASE_URL_MAX_LENGTH,
  AI_CONNECTION_NAME_MAX_LENGTH,
  AI_MODEL_ID_MAX_LENGTH,
  AI_PROVIDER_PRESETS,
  isValidHttpUrl,
  type AiConnectionResponse,
  type AiProvider,
} from "@haihire/shared";
import { PlugZap } from "lucide-react";
import { AppButton, FieldError, FormModal } from "@/components/shared";
import { Input } from "@/components/ui/input";
import {
  useCreateAiConnectionMutation,
  useTestAiConnectionMutation,
  useUpdateAiConnectionMutation,
} from "@/hooks/use-queries";
import { useFormErrors } from "@/hooks/use-form-errors";
import { useI18n } from "@/i18n";
import { getApiErrorMessage, getApiFieldErrors } from "@/lib/api-error";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import { buildProviderModelOptions } from "./ai-provider-ui";
import { AiConnectionProviderFields } from "./ai-connection-provider-fields";

export interface AiConnectionModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingConnection: AiConnectionResponse | null;
}

export function AiConnectionModal({
  isOpen,
  onClose,
  editingConnection,
}: AiConnectionModalProps) {
  const { t } = useI18n();
  const nameInputId = useId();
  const modelSelectId = useId();
  const baseUrlInputId = useId();
  const apiKeyInputId = useId();

  const createMutation = useCreateAiConnectionMutation();
  const updateMutation = useUpdateAiConnectionMutation();
  const testMutation = useTestAiConnectionMutation();

  const [name, setName] = useState("");
  const [provider, setProvider] = useState<AiProvider>("GEMINI");
  const [modelId, setModelId] = useState<string>(
    AI_PROVIDER_PRESETS.GEMINI.defaultModelId,
  );
  const [baseUrl, setBaseUrl] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [showApiKey, setShowApiKey] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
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
  } = useFormErrors<"name" | "defaultModelId" | "baseUrl" | "apiKey">({
    order: ["name", "defaultModelId", "apiKey", "baseUrl"],
    idMap: {
      name: nameInputId,
      defaultModelId: `${modelSelectId}-trigger`,
      apiKey: apiKeyInputId,
      baseUrl: baseUrlInputId,
    },
  });
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    clearAllErrors();
    setTestResult(null);
    setShowApiKey(false);

    if (editingConnection) {
      setName(editingConnection.name);
      setProvider(editingConnection.provider);
      setModelId(editingConnection.defaultModelId);
      setBaseUrl(editingConnection.baseUrl || "");
      setApiKey("");
      setIsEnabled(editingConnection.isEnabled);
      setShowAdvanced(
        Boolean(editingConnection.baseUrl) ||
          editingConnection.provider === "OPENAI_COMPATIBLE",
      );
    } else {
      setName("");
      setProvider("GEMINI");
      setModelId(AI_PROVIDER_PRESETS.GEMINI.defaultModelId);
      setBaseUrl("");
      setApiKey("");
      setIsEnabled(true);
      setShowAdvanced(false);
    }
  }, [isOpen, editingConnection, clearAllErrors]);

  const isCustomProvider = provider === "OPENAI_COMPATIBLE";
  const hasStoredKeyForProvider = Boolean(
    editingConnection?.hasApiKey && editingConnection.provider === provider,
  );

  const modelOptions = useMemo(
    () =>
      buildProviderModelOptions(
        provider,
        t,
        editingConnection?.provider === provider
          ? editingConnection.defaultModelId
          : null,
      ),
    [provider, t, editingConnection],
  );

  const handleSelectProvider = (nextProvider: AiProvider) => {
    if (nextProvider === provider) return;
    setProvider(nextProvider);
    const nextPreset = AI_PROVIDER_PRESETS[nextProvider];
    setModelId(nextPreset.defaultModelId);
    setBaseUrl(
      nextProvider === "OPENAI_COMPATIBLE"
        ? nextPreset.defaultBaseUrl || ""
        : "",
    );
    setApiKey("");
    setTestResult(null);
    if (nextProvider === "OPENAI_COMPATIBLE") {
      setShowAdvanced(true);
    }
  };

  const canTestOrSave =
    name.trim().length > 0 &&
    modelId.trim().length > 0 &&
    (!isCustomProvider || baseUrl.trim().length > 0) &&
    (isCustomProvider || apiKey.trim().length > 0 || hasStoredKeyForProvider);

  const isDirty = !editingConnection
    ? true
    : name.trim() !== editingConnection.name.trim() ||
      provider !== editingConnection.provider ||
      modelId !== editingConnection.defaultModelId ||
      baseUrl.trim() !== (editingConnection.baseUrl || "").trim() ||
      apiKey.trim().length > 0 ||
      isEnabled !== editingConnection.isEnabled;

  const canTestConnection =
    modelId.trim().length > 0 &&
    (!isCustomProvider || baseUrl.trim().length > 0) &&
    (isCustomProvider || apiKey.trim().length > 0 || hasStoredKeyForProvider);

  const handleTestConnection = async () => {
    setTestResult(null);
    setFormError(null);
    try {
      const res = await testMutation.mutateAsync({
        ...(editingConnection ? { connectionId: editingConnection.id } : {}),
        provider,
        modelId: modelId.trim(),
        ...(apiKey.trim() ? { apiKey: apiKey.trim() } : {}),
        baseUrl: baseUrl.trim() ? baseUrl.trim() : null,
      });
      const msg = t("settings.integrations.ai.testSuccess", {
        model: res.model,
        latencyMs: res.latencyMs,
      });
      setTestResult({ ok: true, message: msg });
      toast.success(msg);
    } catch (err: unknown) {
      const msg = getApiErrorMessage(err, t, "errors.AI_CONNECTION_FAILED");
      setTestResult({ ok: false, message: msg });
      toast.error(msg);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const trimmedName = name.trim();
    const trimmedModel = modelId.trim();
    const trimmedBaseUrl = baseUrl.trim();
    const trimmedApiKey = apiKey.trim();

    const validationErrors: {
      name?: string;
      defaultModelId?: string;
      baseUrl?: string;
      apiKey?: string;
    } = {};

    if (!trimmedName) {
      validationErrors.name = t("validation.aiConnectionNameRequired");
    } else if (trimmedName.length > AI_CONNECTION_NAME_MAX_LENGTH) {
      validationErrors.name = t("validation.maxLength", {
        max: AI_CONNECTION_NAME_MAX_LENGTH,
      });
    }
    if (!trimmedModel) {
      validationErrors.defaultModelId = t("validation.aiModelRequired");
    } else if (trimmedModel.length > AI_MODEL_ID_MAX_LENGTH) {
      validationErrors.defaultModelId = t("validation.maxLength", {
        max: AI_MODEL_ID_MAX_LENGTH,
      });
    }
    if (isCustomProvider && !trimmedBaseUrl) {
      validationErrors.baseUrl = t("validation.invalidUrl");
    } else if (trimmedBaseUrl.length > AI_BASE_URL_MAX_LENGTH) {
      validationErrors.baseUrl = t("validation.maxLength", {
        max: AI_BASE_URL_MAX_LENGTH,
      });
    } else if (trimmedBaseUrl && !isValidHttpUrl(trimmedBaseUrl)) {
      validationErrors.baseUrl = t("validation.invalidUrl");
    }
    if (!isCustomProvider && !trimmedApiKey && !hasStoredKeyForProvider) {
      validationErrors.apiKey = t("validation.aiApiKeyRequired");
    } else if (trimmedApiKey.length > AI_API_KEY_MAX_LENGTH) {
      validationErrors.apiKey = t("validation.maxLength", {
        max: AI_API_KEY_MAX_LENGTH,
      });
    }

    if (Object.keys(validationErrors).length > 0) {
      if (validationErrors.baseUrl && !isCustomProvider) {
        setShowAdvanced(true);
      }
      applyValidationErrors(validationErrors);
      return;
    }

    clearAllErrors();

    try {
      if (editingConnection) {
        await updateMutation.mutateAsync({
          id: editingConnection.id,
          data: {
            name: trimmedName,
            provider,
            defaultModelId: trimmedModel,
            ...(trimmedApiKey ? { apiKey: trimmedApiKey } : {}),
            baseUrl: trimmedBaseUrl ? trimmedBaseUrl : null,
            isEnabled,
          },
        });
        toast.success(t("settings.integrations.ai.connectionUpdated"));
      } else {
        await createMutation.mutateAsync({
          name: trimmedName,
          provider,
          defaultModelId: trimmedModel,
          ...(trimmedApiKey ? { apiKey: trimmedApiKey } : {}),
          baseUrl: trimmedBaseUrl ? trimmedBaseUrl : null,
          isEnabled,
        });
        toast.success(t("settings.integrations.ai.connectionCreated"));
      }
      onClose();
    } catch (err: unknown) {
      applyApiError(err, {
        fieldMap: {
          name: "name",
          defaultModelId: "defaultModelId",
          modelId: "defaultModelId",
          baseUrl: "baseUrl",
          apiKey: "apiKey",
        },
        fallbackKey: "errors.GENERIC_ERROR",
        t,
      });
      if (!isCustomProvider && getApiFieldErrors(err).baseUrl) {
        setShowAdvanced(true);
      }
    }
  };

  const isPending = createMutation.isPending || updateMutation.isPending;

  return (
    <FormModal
      isOpen={isOpen}
      onClose={onClose}
      onSubmit={handleSubmit}
      title={
        editingConnection
          ? t("settings.integrations.ai.editConnectionTitle")
          : t("settings.integrations.ai.createConnectionTitle")
      }
      description={t("settings.integrations.ai.connectionDesc")}
      size="lg"
      noValidate={true}
      isSubmitting={isPending}
      submitDisabled={
        !canTestOrSave || (Boolean(editingConnection) && !isDirty)
      }
      submitLabel={
        editingConnection
          ? t("common.saveChanges")
          : t("settings.integrations.ai.createConnectionButton")
      }
      error={formError}
      footerLeft={
        <AppButton
          type="button"
          variant="outline"
          icon={PlugZap}
          responsiveIconOnly
          pending={testMutation.isPending}
          onClick={handleTestConnection}
          disabled={!canTestConnection}
        >
          {testMutation.isPending
            ? t("settings.integrations.ai.testingButton")
            : t("settings.integrations.ai.testButton")}
        </AppButton>
      }
    >
      {/* Connection Name */}
      <div className="space-y-1.5">
        <label
          htmlFor={nameInputId}
          className="block text-xs font-medium text-foreground"
        >
          {t("settings.integrations.ai.connectionNameLabel")}{" "}
          <span className="text-destructive" aria-hidden="true">
            *
          </span>
        </label>
        <Input
          id={nameInputId}
          required
          aria-required="true"
          aria-invalid={Boolean(fieldErrors.name) || undefined}
          aria-describedby={
            fieldErrors.name ? `${nameInputId}-error` : undefined
          }
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            clearFieldError("name");
          }}
          placeholder={t("settings.integrations.ai.connectionNamePlaceholder")}
          maxLength={AI_CONNECTION_NAME_MAX_LENGTH}
          className="h-9"
        />
        <FieldError id={`${nameInputId}-error`} message={fieldErrors.name} />
      </div>

      {/* Provider Grid, Default Model, API Key, and Gateway URL */}
      <AiConnectionProviderFields
        provider={provider}
        onSelectProvider={handleSelectProvider}
        modelSelectId={modelSelectId}
        modelId={modelId}
        onModelChange={setModelId}
        modelOptions={modelOptions}
        apiKeyInputId={apiKeyInputId}
        apiKey={apiKey}
        onApiKeyChange={setApiKey}
        showApiKey={showApiKey}
        onShowApiKeyChange={setShowApiKey}
        hasStoredKeyForProvider={hasStoredKeyForProvider}
        editingConnection={editingConnection}
        baseUrlInputId={baseUrlInputId}
        baseUrl={baseUrl}
        onBaseUrlChange={setBaseUrl}
        onInvalidBaseUrlBlur={() =>
          setFieldErrors((prev) => ({
            ...prev,
            baseUrl: t("validation.invalidUrl"),
          }))
        }
        showAdvanced={showAdvanced}
        onToggleAdvanced={() => setShowAdvanced((prev) => !prev)}
        fieldErrors={fieldErrors}
        clearFieldError={clearFieldError}
      />

      {/* Inline Connection Status */}
      {testResult && (
        <div
          className={cn(
            "rounded-lg border px-3 py-2 text-xs font-medium",
            testResult.ok
              ? "border-emerald-500/30 bg-emerald-500/5 text-emerald-700 dark:text-emerald-300"
              : "border-destructive/30 bg-destructive/5 text-destructive",
          )}
        >
          {testResult.message}
        </div>
      )}
    </FormModal>
  );
}
