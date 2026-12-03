"use client";

import type { ReactNode } from "react";
import { Loader2, Save } from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { useOptionalI18n } from "@/i18n/optional";

export interface FormActionBarProps {
  onCancel?: () => void;
  cancelLabel?: string;
  cancelDisabled?: boolean;
  submitLabel?: string;
  savingLabel?: string;
  submitIcon?: ReactNode;
  submitType?: "submit" | "button";
  onSubmitClick?: () => void;
  submitVariant?: "default" | "destructive" | "emerald";
  submitDisabled?: boolean;
  isSubmitting?: boolean;
  isDirty?: boolean;
  showDirtyHint?: boolean;
  leftContent?: ReactNode;
  className?: string;
}

/**
 * Standardized form footer with optional dirty indicator on the left
 * and right-aligned actions ordered Cancel (`outline`) before Save/Add.
 */
export function FormActionBar({
  onCancel,
  cancelLabel,
  cancelDisabled = false,
  submitLabel,
  savingLabel,
  submitIcon,
  submitType = "submit",
  onSubmitClick,
  submitVariant = "default",
  submitDisabled = false,
  isSubmitting = false,
  isDirty = false,
  showDirtyHint = false,
  leftContent,
  className,
}: FormActionBarProps) {
  const { t } = useOptionalI18n();

  const resolvedLeft =
    leftContent !== undefined ? (
      leftContent
    ) : showDirtyHint && isDirty ? (
      <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400">
        {t("settings.localization.unsavedChanges")}
      </span>
    ) : null;

  const resolvedIcon = isSubmitting ? (
    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
  ) : submitIcon !== undefined ? (
    submitIcon
  ) : (
    <Save className="h-3.5 w-3.5" aria-hidden="true" />
  );

  return (
    <div
      className={cn(
        "pt-3 border-t border-border flex flex-wrap items-center justify-between gap-3",
        className,
      )}
    >
      {resolvedLeft && <div className="min-w-0">{resolvedLeft}</div>}

      <div className="flex flex-wrap items-center justify-end gap-2.5 ml-auto">
        {onCancel && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={cancelDisabled || isSubmitting}
            onClick={onCancel}
            className="h-9 px-4 text-xs font-medium cursor-pointer"
          >
            {cancelLabel || t("common.cancel")}
          </Button>
        )}

        <Button
          type={submitType}
          variant={submitVariant === "destructive" ? "destructive" : "default"}
          size="sm"
          disabled={submitDisabled || isSubmitting}
          onClick={submitType === "button" ? onSubmitClick : undefined}
          className={cn(
            "h-9 px-4 text-xs font-semibold shadow-xs gap-1.5 cursor-pointer",
            submitVariant === "emerald" &&
              "bg-emerald-600 hover:bg-emerald-700 text-white",
          )}
        >
          {resolvedIcon}
          <span>
            {isSubmitting
              ? savingLabel || t("common.saving")
              : submitLabel || t("common.save")}
          </span>
        </Button>
      </div>
    </div>
  );
}
