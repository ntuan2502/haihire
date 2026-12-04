"use client";

import { TRACKING_LINK_FIELD_MAX_LENGTH } from "@haihire/shared";
import { Input } from "@/components/ui/input";
import { FieldError } from "@/components/shared";
import { useI18n } from "@/i18n";

export interface TrackingLinkUtmFieldsProps {
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
  utmTerm: string;
  utmContent: string;
  onChangeUtmSource: (value: string) => void;
  onChangeUtmMedium: (value: string) => void;
  onChangeUtmCampaign: (value: string) => void;
  onChangeUtmTerm: (value: string) => void;
  onChangeUtmContent: (value: string) => void;
  isPending: boolean;
  fieldErrors: Partial<Record<string, string>>;
  clearFieldError: (field: string) => void;
}

interface UtmInputConfig {
  id: string;
  name: string;
  fieldKey: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}

export function TrackingLinkUtmFields({
  utmSource,
  utmMedium,
  utmCampaign,
  utmTerm,
  utmContent,
  onChangeUtmSource,
  onChangeUtmMedium,
  onChangeUtmCampaign,
  onChangeUtmTerm,
  onChangeUtmContent,
  isPending,
  fieldErrors,
  clearFieldError,
}: TrackingLinkUtmFieldsProps) {
  const { t } = useI18n();

  const renderField = ({
    id,
    name,
    fieldKey,
    label,
    value,
    onChange,
    placeholder,
  }: UtmInputConfig) => {
    const errorMessage = fieldErrors[fieldKey];
    const errorId = `${id}-error`;
    return (
      <div className="space-y-1.5">
        <label htmlFor={id} className="text-xs font-bold text-foreground block">
          {label}
        </label>
        <Input
          id={id}
          name={name}
          maxLength={TRACKING_LINK_FIELD_MAX_LENGTH}
          aria-label={label}
          aria-invalid={Boolean(errorMessage) || undefined}
          aria-describedby={errorMessage ? errorId : undefined}
          type="text"
          value={value}
          disabled={isPending}
          placeholder={placeholder}
          onChange={(e) => {
            onChange(e.target.value);
            clearFieldError(fieldKey);
          }}
          className="h-9 text-xs"
        />
        <FieldError id={errorId} message={errorMessage} />
      </div>
    );
  };

  return (
    <div className="pt-2 border-t border-border space-y-3">
      <h3 className="text-xs font-bold text-foreground">
        {t("sourcing.details.editUtmAccordion")}
      </h3>

      <div className="space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {renderField({
            id: "tracking-link-utm-source-input",
            name: "utmSource",
            fieldKey: "utmSource",
            label: t("sourcing.details.utmSourceLabel"),
            value: utmSource,
            onChange: onChangeUtmSource,
            placeholder: "linkedin",
          })}
          {renderField({
            id: "tracking-link-utm-medium-input",
            name: "utmMedium",
            fieldKey: "utmMedium",
            label: t("sourcing.details.utmMediumLabel"),
            value: utmMedium,
            onChange: onChangeUtmMedium,
            placeholder: "social",
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {renderField({
            id: "tracking-link-utm-campaign-input",
            name: "utmCampaign",
            fieldKey: "utmCampaign",
            label: t("sourcing.details.utmCampaignLabel"),
            value: utmCampaign,
            onChange: onChangeUtmCampaign,
            placeholder: t("sourcing.modal.campaignPlaceholder"),
          })}
          {renderField({
            id: "tracking-link-utm-term-input",
            name: "utmTerm",
            fieldKey: "utmTerm",
            label: t("sourcing.details.utmTermLabel"),
            value: utmTerm,
            onChange: onChangeUtmTerm,
            placeholder: t("sourcing.details.utmTermPlaceholder"),
          })}
        </div>

        {renderField({
          id: "tracking-link-utm-content-input",
          name: "utmContent",
          fieldKey: "utmContent",
          label: t("sourcing.details.utmContentLabel"),
          value: utmContent,
          onChange: onChangeUtmContent,
          placeholder: t("sourcing.details.utmContentPlaceholder"),
        })}
      </div>
    </div>
  );
}
