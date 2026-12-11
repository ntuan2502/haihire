import { AppButton } from "@/components/shared";
import { useI18n } from "@/i18n";
import type { StepId } from "../types";

interface WizardMobileFooterProps {
  currentStep: StepId;
  mode: "create" | "edit";
  publishMode: "publish" | "draft" | "closed";
  isStep1Valid: boolean;
  isSaving: boolean;
  isDirty?: boolean;
  onCancel: () => void;
  onStep1Continue: () => void;
  onBackToStep1: () => void;
  onStep2Continue: () => void;
  onBackToStep2: () => void;
  onStep3Skip?: () => void;
  onStep3Continue: () => void;
  onBackToStep3: () => void;
  onSaveJob: () => void;
}

export function WizardMobileFooter({
  currentStep,
  mode,
  publishMode,
  isStep1Valid,
  isSaving,
  isDirty = true,
  onCancel,
  onStep1Continue,
  onBackToStep1,
  onStep2Continue,
  onBackToStep2,
  onStep3Skip,
  onStep3Continue,
  onBackToStep3,
  onSaveJob,
}: WizardMobileFooterProps) {
  const { t } = useI18n();

  return (
    <div className="sm:hidden fixed bottom-0 left-0 right-0 z-30 bg-card/95 backdrop-blur-md border-t border-border px-4 pt-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom))] shadow-lg flex items-center justify-between gap-2">
      {currentStep === 1 ? (
        <>
          <AppButton type="button" variant="outline" onClick={onCancel}>
            {t("common.cancel")}
          </AppButton>
          <AppButton type="button" onClick={onStep1Continue}>
            {t("jobs.wizard.continueToStep2")}
          </AppButton>
        </>
      ) : currentStep === 2 ? (
        <>
          <AppButton type="button" variant="outline" onClick={onBackToStep1}>
            {t("common.back")}
          </AppButton>
          <AppButton type="button" onClick={onStep2Continue}>
            {t("jobs.wizard.continueToScoring")}
          </AppButton>
        </>
      ) : currentStep === 3 ? (
        <>
          <AppButton
            type="button"
            variant="outline"
            size="sm"
            onClick={onBackToStep2}
            className="whitespace-nowrap shrink-0"
          >
            {t("common.back")}
          </AppButton>
          <div className="flex items-center gap-1.5 min-w-0">
            {mode === "create" && onStep3Skip && (
              <AppButton
                type="button"
                variant="ghost"
                size="sm"
                onClick={onStep3Skip}
                className="whitespace-nowrap"
              >
                {t("jobs.wizard.skipForNow")}
              </AppButton>
            )}
            <AppButton
              type="button"
              size="sm"
              onClick={onStep3Continue}
              className="whitespace-nowrap shrink-0"
            >
              {t("jobs.wizard.continueToPublish")}
            </AppButton>
          </div>
        </>
      ) : (
        <>
          <AppButton type="button" variant="outline" onClick={onBackToStep3}>
            {t("common.back")}
          </AppButton>
          {mode === "create" ? (
            <AppButton
              type="button"
              pending={isSaving}
              onClick={onSaveJob}
              disabled={!isStep1Valid}
            >
              {isSaving
                ? t("common.saving")
                : publishMode === "publish"
                  ? t("jobs.wizard.publishNow")
                  : t("jobs.wizard.saveDraft")}
            </AppButton>
          ) : (
            <AppButton
              type="button"
              pending={isSaving}
              onClick={onSaveJob}
              disabled={!isDirty || !isStep1Valid}
            >
              {isSaving ? t("common.saving") : t("common.saveChanges")}
            </AppButton>
          )}
        </>
      )}
    </div>
  );
}
