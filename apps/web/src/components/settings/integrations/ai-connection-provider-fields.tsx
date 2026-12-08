"use client";

import {
  AI_API_KEY_MAX_LENGTH,
  AI_BASE_URL_MAX_LENGTH,
  AI_PROVIDERS,
  AI_PROVIDER_PRESETS,
  isValidHttpUrl,
  type AiConnectionResponse,
  type AiProvider,
} from "@haihire/shared";
import { CheckCircle2, ChevronDown, ExternalLink } from "lucide-react";
import { CustomSelect, FieldError, PasswordInput } from "@/components/shared";
import { Input } from "@/components/ui/input";
import { useI18n } from "@/i18n";
import { cn } from "@/lib/utils";
import type { CustomSelectOption } from "@/components/shared";

export type AiConnectionFieldName =
  "name" | "defaultModelId" | "baseUrl" | "apiKey";

export interface AiConnectionProviderFieldsProps {
  provider: AiProvider;
  onSelectProvider: (provider: AiProvider) => void;
  modelSelectId: string;
  modelId: string;
  onModelChange: (modelId: string) => void;
  modelOptions: CustomSelectOption[];
  apiKeyInputId: string;
  apiKey: string;
  onApiKeyChange: (value: string) => void;
  showApiKey: boolean;
  onShowApiKeyChange: (show: boolean) => void;
  hasStoredKeyForProvider: boolean;
  editingConnection: AiConnectionResponse | null;
  baseUrlInputId: string;
  baseUrl: string;
  onBaseUrlChange: (value: string) => void;
  onInvalidBaseUrlBlur: () => void;
  showAdvanced: boolean;
  onToggleAdvanced: () => void;
  fieldErrors: Partial<Record<AiConnectionFieldName, string>>;
  clearFieldError: (field: AiConnectionFieldName) => void;
}

export function AiConnectionProviderFields({
  provider,
  onSelectProvider,
  modelSelectId,
  modelId,
  onModelChange,
  modelOptions,
  apiKeyInputId,
  apiKey,
  onApiKeyChange,
  showApiKey,
  onShowApiKeyChange,
  hasStoredKeyForProvider,
  editingConnection,
  baseUrlInputId,
  baseUrl,
  onBaseUrlChange,
  onInvalidBaseUrlBlur,
  showAdvanced,
  onToggleAdvanced,
  fieldErrors,
  clearFieldError,
}: AiConnectionProviderFieldsProps) {
  const { t } = useI18n();
  const activePreset = AI_PROVIDER_PRESETS[provider];
  const isCustomProvider = provider === "OPENAI_COMPATIBLE";

  const handleBaseUrlBlur = () => {
    const trimmed = baseUrl.trim();
    if (trimmed && !isValidHttpUrl(trimmed)) {
      onInvalidBaseUrlBlur();
    }
  };

  return (
    <>
      {/* Provider Grid */}
      <div className="space-y-2">
        <div className="text-xs font-medium text-foreground">
          {t("settings.integrations.ai.providerTitle")}
        </div>
        <div
          role="radiogroup"
          aria-label={t("settings.integrations.ai.providerTitle")}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2"
        >
          {AI_PROVIDERS.map((provId) => {
            const preset = AI_PROVIDER_PRESETS[provId];
            const isSelected = provider === provId;
            return (
              <button
                key={provId}
                type="button"
                role="radio"
                aria-checked={isSelected}
                onClick={() => onSelectProvider(provId)}
                className={cn(
                  "text-left p-2.5 rounded-lg border transition-colors space-y-1 cursor-pointer flex flex-col justify-between",
                  isSelected
                    ? "border-primary bg-primary/5 ring-1 ring-primary/30"
                    : "border-border bg-background hover:border-foreground/30",
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-foreground">
                    {preset.label}
                  </span>
                  {isSelected && (
                    <CheckCircle2
                      className="h-3.5 w-3.5 text-primary shrink-0"
                      aria-hidden="true"
                    />
                  )}
                </div>
                <p className="text-[11px] text-muted-foreground leading-snug">
                  {t(`settings.integrations.ai.providers.${provId}_DESC`)}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Default Model Selector */}
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label
            htmlFor={`${modelSelectId}-trigger`}
            className="text-xs font-medium text-foreground"
          >
            {t("settings.integrations.ai.modelTitle")}{" "}
            <span className="text-destructive" aria-hidden="true">
              *
            </span>
          </label>
          {activePreset.modelsUrl && (
            <a
              href={activePreset.modelsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline shrink-0"
            >
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
              <span>{t("settings.integrations.ai.browseModelsLink")}</span>
            </a>
          )}
        </div>
        <CustomSelect
          id={modelSelectId}
          searchable
          invalid={Boolean(fieldErrors.defaultModelId)}
          aria-describedby={
            fieldErrors.defaultModelId ? `${modelSelectId}-error` : undefined
          }
          value={modelId}
          onChange={(val) => {
            if (val) {
              onModelChange(val);
              clearFieldError("defaultModelId");
            }
          }}
          options={modelOptions}
          searchPlaceholder={t(
            "settings.integrations.ai.modelSearchPlaceholder",
          )}
          aria-label={t("settings.integrations.ai.modelTitle")}
          className="w-full"
        />
        <FieldError
          id={`${modelSelectId}-error`}
          message={fieldErrors.defaultModelId}
        />
      </div>

      {/* API Key */}
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
          <label
            htmlFor={apiKeyInputId}
            className="text-xs font-medium text-foreground"
          >
            {t("settings.integrations.ai.apiKeyLabel")}
            {!isCustomProvider && !hasStoredKeyForProvider && (
              <>
                {" "}
                <span className="text-destructive" aria-hidden="true">
                  *
                </span>
              </>
            )}
            {hasStoredKeyForProvider ? (
              <span className="ml-1.5 text-[11px] font-normal text-muted-foreground">
                ({t("settings.integrations.ai.apiKeyKeepHint")}
                {editingConnection?.apiKeyLast4
                  ? ` ••••${editingConnection.apiKeyLast4}`
                  : ""}
                )
              </span>
            ) : isCustomProvider ? (
              <span className="ml-1.5 text-[11px] font-normal text-muted-foreground">
                ({t("settings.integrations.ai.apiKeyOptionalHint")})
              </span>
            ) : null}
          </label>

          <a
            href={activePreset.apiKeyUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline shrink-0"
          >
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
            <span>{t("settings.integrations.ai.getKeyLink")}</span>
          </a>
        </div>

        <PasswordInput
          id={apiKeyInputId}
          maxLength={AI_API_KEY_MAX_LENGTH}
          required={!isCustomProvider && !hasStoredKeyForProvider}
          aria-required={!isCustomProvider && !hasStoredKeyForProvider}
          visible={showApiKey}
          onVisibleChange={onShowApiKeyChange}
          showLabel={t("settings.integrations.ai.showApiKey")}
          hideLabel={t("settings.integrations.ai.hideApiKey")}
          aria-invalid={Boolean(fieldErrors.apiKey) || undefined}
          aria-describedby={
            fieldErrors.apiKey ? `${apiKeyInputId}-error` : undefined
          }
          value={apiKey}
          onChange={(e) => {
            onApiKeyChange(e.target.value);
            clearFieldError("apiKey");
          }}
          placeholder={
            hasStoredKeyForProvider
              ? `••••••••••••••••${editingConnection?.apiKeyLast4 || ""}`
              : t("settings.integrations.ai.apiKeyPlaceholder")
          }
          className="h-9 text-xs bg-background font-mono"
          autoComplete="off"
        />
        <FieldError
          id={`${apiKeyInputId}-error`}
          message={fieldErrors.apiKey}
        />
      </div>

      {/* Base URL: Required directly for OPENAI_COMPATIBLE, collapsible disclosure otherwise */}
      {isCustomProvider ? (
        <div className="space-y-1.5">
          <label
            htmlFor={baseUrlInputId}
            className="block text-xs font-medium text-foreground"
          >
            {t("settings.integrations.ai.baseUrlLabel")}{" "}
            <span className="text-destructive" aria-hidden="true">
              *
            </span>
          </label>
          <Input
            id={baseUrlInputId}
            type="url"
            required
            aria-required="true"
            maxLength={AI_BASE_URL_MAX_LENGTH}
            aria-invalid={Boolean(fieldErrors.baseUrl) || undefined}
            aria-describedby={
              fieldErrors.baseUrl ? `${baseUrlInputId}-error` : undefined
            }
            value={baseUrl}
            onChange={(e) => {
              onBaseUrlChange(e.target.value);
              clearFieldError("baseUrl");
            }}
            onBlur={handleBaseUrlBlur}
            placeholder={t("settings.integrations.ai.baseUrlPlaceholder")}
            className="h-9 text-xs bg-background font-mono"
          />
          <FieldError
            id={`${baseUrlInputId}-error`}
            message={fieldErrors.baseUrl}
          />
        </div>
      ) : (
        <div className="space-y-2">
          <button
            type="button"
            aria-expanded={showAdvanced}
            onClick={onToggleAdvanced}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground cursor-pointer"
          >
            <ChevronDown
              className={cn(
                "h-3.5 w-3.5 transition-transform",
                showAdvanced && "rotate-180",
              )}
              aria-hidden="true"
            />
            <span>{t("settings.integrations.ai.advancedGatewayToggle")}</span>
          </button>

          {showAdvanced && (
            <div className="space-y-1.5 pl-1">
              <label
                htmlFor={baseUrlInputId}
                className="block text-xs font-medium text-foreground"
              >
                {t("settings.integrations.ai.baseUrlLabel")}
                <span className="ml-1.5 text-[11px] font-normal text-muted-foreground">
                  ({t("settings.integrations.ai.baseUrlOptionalHint")})
                </span>
              </label>
              <Input
                id={baseUrlInputId}
                type="url"
                maxLength={AI_BASE_URL_MAX_LENGTH}
                aria-invalid={Boolean(fieldErrors.baseUrl) || undefined}
                aria-describedby={
                  fieldErrors.baseUrl ? `${baseUrlInputId}-error` : undefined
                }
                value={baseUrl}
                onChange={(e) => {
                  onBaseUrlChange(e.target.value);
                  clearFieldError("baseUrl");
                }}
                onBlur={handleBaseUrlBlur}
                placeholder={t("settings.integrations.ai.baseUrlPlaceholder")}
                className="h-9 text-xs bg-background font-mono"
              />
              <FieldError
                id={`${baseUrlInputId}-error`}
                message={fieldErrors.baseUrl}
              />
            </div>
          )}
        </div>
      )}
    </>
  );
}
