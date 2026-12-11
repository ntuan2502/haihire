import { AppButton } from "@/components/shared";
import { useI18n } from "@/i18n";

interface WizardDraftBannerProps {
  draftSavedAt: string | null;
  onDiscard: () => void;
  onDismiss: () => void;
}

export function WizardDraftBanner({
  draftSavedAt,
  onDiscard,
  onDismiss,
}: WizardDraftBannerProps) {
  const { t } = useI18n();

  return (
    <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs dark:bg-amber-950/40 dark:border-amber-900 dark:text-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-in fade-in">
      <div className="flex items-center gap-2">
        <span>
          {t("jobs.wizard.draftRestored")}
          {draftSavedAt ? ` (${draftSavedAt})` : ""}.
        </span>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <AppButton
          type="button"
          variant="ghost"
          size="sm"
          onClick={onDiscard}
          className="text-destructive hover:text-destructive hover:bg-destructive/10"
        >
          {t("jobs.wizard.discardDraft")}
        </AppButton>
        <AppButton
          type="button"
          size="sm"
          onClick={onDismiss}
          className="bg-amber-600 hover:bg-amber-700 text-white"
        >
          {t("jobs.wizard.continueEditing")}
        </AppButton>
      </div>
    </div>
  );
}
