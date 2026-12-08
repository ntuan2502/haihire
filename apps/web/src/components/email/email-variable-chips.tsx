"use client";

import { TEMPLATE_VARIABLES } from "@/lib/email-templates";
import { useI18n, type TranslationKey } from "@/i18n";

export interface EmailVariableChipsProps {
  disabled?: boolean;
  onInsert: (variableKey: string) => void;
  className?: string;
}

/**
 * Shared clickable template variable token chips for template editor and create modal.
 */
export function EmailVariableChips({
  disabled = false,
  onInsert,
  className = "flex flex-wrap gap-1.5 pt-1",
}: EmailVariableChipsProps) {
  const { t, locale } = useI18n();

  return (
    <div className={className}>
      {TEMPLATE_VARIABLES.map((variable) => (
        <button
          key={variable.key}
          type="button"
          disabled={disabled}
          onClick={() => onInsert(variable.key)}
          title={
            (variable.labelKey ? t(variable.labelKey as TranslationKey) : "") ||
            (locale === "vi" ? variable.viLabel : variable.label)
          }
          className="px-2 py-1 text-[11px] font-mono bg-muted hover:bg-muted/80 text-foreground rounded-md border border-border transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {variable.key}
        </button>
      ))}
    </div>
  );
}
