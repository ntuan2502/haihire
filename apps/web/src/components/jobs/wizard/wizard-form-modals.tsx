"use client";

import type { FormEvent } from "react";
import {
  Brain,
  ClipboardPaste,
  Loader2,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { FormModal, AppButton } from "@/components/shared";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { useI18n } from "@/i18n";
import { cn } from "@/lib/utils";
import type { ScreeningQuestion } from "./types";

export function WizardPasteQuestionsModal({
  isOpen,
  onClose,
  pasteText,
  setPasteText,
  parsedCount,
  onSubmit,
}: {
  isOpen: boolean;
  onClose: () => void;
  pasteText: string;
  setPasteText: (v: string) => void;
  parsedCount: number;
  onSubmit: (e: FormEvent) => void;
}) {
  const { t } = useI18n();

  return (
    <FormModal
      isOpen={isOpen}
      onClose={onClose}
      onSubmit={onSubmit}
      title={t("jobs.wizard.pasteModalTitle")}
      description={t("jobs.wizard.pasteModalDesc")}
      icon={<ClipboardPaste className="h-4 w-4 text-primary" />}
      size="md"
      submitDisabled={parsedCount === 0}
      submitLabel={t("jobs.wizard.pasteModalImportBtn", {
        count: parsedCount,
      })}
    >
      <Textarea
        rows={6}
        value={pasteText}
        onChange={(e) => setPasteText(e.target.value)}
        aria-label={t("jobs.wizard.pasteModalTitle")}
        placeholder={t("jobs.wizard.pasteModalPlaceholder")}
        className="bg-background"
        autoFocus
      />
    </FormModal>
  );
}

export function WizardAiQuestionsModal({
  isOpen,
  onClose,
  onSubmit,
  isQuestionsAiEnabled,
  canManageIntegrations,
  isGenerating,
  aiError,
  hasJobDetailsForAi,
  aiSuggestions,
  selectedAiIndices,
  onToggleSuggestion,
  onRegenerate,
}: {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (e: FormEvent) => void;
  isQuestionsAiEnabled: boolean;
  canManageIntegrations: boolean;
  isGenerating: boolean;
  aiError: string | null;
  hasJobDetailsForAi: boolean;
  aiSuggestions: Array<Omit<ScreeningQuestion, "id">>;
  selectedAiIndices: number[];
  onToggleSuggestion: (index: number) => void;
  onRegenerate: () => void;
}) {
  const { t } = useI18n();
  const hasSuggestions = isQuestionsAiEnabled && aiSuggestions.length > 0;

  return (
    <FormModal
      isOpen={isOpen}
      onClose={onClose}
      onSubmit={onSubmit}
      title={t("jobs.wizard.aiModalTitle")}
      description={t("jobs.wizard.aiModalDesc")}
      icon={<Sparkles className="h-4 w-4 text-primary" />}
      size="md"
      submitLabel={
        hasSuggestions
          ? t("jobs.wizard.aiAddSelectedBtn", {
              count: selectedAiIndices.length,
            })
          : undefined
      }
      submitDisabled={!hasSuggestions || selectedAiIndices.length === 0}
      cancelLabel={t("common.cancel")}
      footerLeft={
        hasSuggestions ? (
          <AppButton
            type="button"
            variant="outline"
            icon={RefreshCw}
            responsiveIconOnly
            onClick={onRegenerate}
            disabled={isGenerating}
            aria-label={t("jobs.wizard.aiRegenerateBtn")}
            title={t("jobs.wizard.aiRegenerateBtn")}
          >
            {t("jobs.wizard.aiRegenerateBtn")}
          </AppButton>
        ) : undefined
      }
      footer={
        hasSuggestions ? undefined : (
          <div className="flex justify-end w-full">
            <AppButton type="button" variant="outline" onClick={onClose}>
              {t("common.close")}
            </AppButton>
          </div>
        )
      }
    >
      {!isQuestionsAiEnabled ? (
        <div className="py-4 text-center space-y-3">
          <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-muted text-primary">
            <Brain className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <p className="text-xs font-semibold text-foreground">
              {t("jobs.wizard.aiNotConfiguredTitle")}
            </p>
            <p className="text-xs text-muted-foreground max-w-sm mx-auto leading-relaxed">
              {t("jobs.wizard.aiNotConfiguredDesc")}
            </p>
          </div>
          {canManageIntegrations && (
            <AppButton href="/settings/integrations/ai">
              {t("jobs.wizard.aiOpenSettingsBtn")}
            </AppButton>
          )}
        </div>
      ) : isGenerating ? (
        <div className="py-8 flex flex-col items-center justify-center gap-2.5 text-center">
          <Loader2
            className="h-6 w-6 animate-spin text-primary"
            aria-hidden="true"
          />
          <p className="text-xs text-muted-foreground">
            {t("jobs.wizard.aiGenerating")}
          </p>
        </div>
      ) : aiError ? (
        <div className="space-y-3">
          <div
            role="alert"
            className="p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-xs"
          >
            {aiError}
          </div>
          {hasJobDetailsForAi && (
            <AppButton
              type="button"
              variant="outline"
              icon={RefreshCw}
              onClick={onRegenerate}
            >
              {t("jobs.wizard.aiRegenerateBtn")}
            </AppButton>
          )}
        </div>
      ) : (
        <div className="space-y-2.5">
          {aiSuggestions.map((item, idx) => {
            const isChecked = selectedAiIndices.includes(idx);
            const optionId = `ai-suggestion-${idx}`;
            return (
              <label
                key={idx}
                htmlFor={optionId}
                className={cn(
                  "flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-colors",
                  isChecked
                    ? "border-primary/50 bg-primary/5"
                    : "border-border bg-background hover:bg-muted/30",
                )}
              >
                <Checkbox
                  id={optionId}
                  checked={isChecked}
                  onCheckedChange={() => onToggleSuggestion(idx)}
                  className="mt-0.5 cursor-pointer"
                />
                <div className="min-w-0 space-y-1">
                  <p className="text-xs font-medium text-foreground leading-snug">
                    {item.text}
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex px-2 py-0.5 rounded bg-muted text-xs font-medium text-muted-foreground">
                      {t(`jobs.wizard.questionTypes.${item.type}`)}
                    </span>
                    <span className="inline-flex px-2 py-0.5 rounded bg-muted text-xs font-medium text-muted-foreground">
                      {item.required
                        ? t("jobs.wizard.mandatoryBadge")
                        : t("jobs.wizard.optionalBadge")}
                    </span>
                  </div>
                  {item.options && item.options.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {item.options.map((opt, optIdx) => (
                        <span
                          key={optIdx}
                          className="px-1.5 py-0.5 rounded border border-border/70 bg-muted/30 text-xs text-muted-foreground"
                        >
                          {opt}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </label>
            );
          })}
        </div>
      )}
    </FormModal>
  );
}
