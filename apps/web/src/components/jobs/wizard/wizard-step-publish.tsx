"use client";

import { SOFT_DELETE_RECOVERY_DAYS } from "@haihire/shared";
import { AppButton } from "@/components/shared";
import { useHasPermission } from "@/hooks/use-has-permission";
import { useI18n } from "@/i18n";
import {
  Send,
  Check,
  FileEdit,
  Lock,
  Briefcase,
  MapPin,
  FileUp,
  Target,
  AlertTriangle,
  Trash2,
  Save,
} from "lucide-react";
import type { ApplicationFormFieldMode, Job, WorkplaceType } from "@/types";

interface WizardStepPublishProps {
  mode: "create" | "edit";
  initialJob?: Job | null;
  publishMode: "publish" | "draft" | "closed";
  setPublishMode: (m: "publish" | "draft" | "closed") => void;
  jobTitle: string;
  location: string;
  workplace?: WorkplaceType | null;
  resumeSetting: ApplicationFormFieldMode;
  screeningQuestionsCount: number;
  isSaving: boolean;
  isDirty?: boolean;
  isStep1Valid?: boolean;
  canDeleteJob?: boolean;
  onOpenDeleteConfirm: () => void;
  onCancel: () => void;
  onBack: () => void;
  onSaveJob: () => void;
}

export function WizardStepPublish({
  mode,
  initialJob,
  publishMode,
  setPublishMode,
  jobTitle,
  location,
  workplace,
  resumeSetting,
  screeningQuestionsCount,
  isSaving,
  isDirty = true,
  isStep1Valid = true,
  canDeleteJob,
  onOpenDeleteConfirm,
  onCancel,
  onBack,
  onSaveJob,
}: WizardStepPublishProps) {
  const { t } = useI18n();
  const hasDeletePermission = useHasPermission("job:delete");
  const allowDeleteJob = canDeleteJob ?? hasDeletePermission;

  return (
    <div className="w-full space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-xl font-semibold text-foreground">
          {mode === "create"
            ? t("jobs.wizard.readyToGo")
            : t("jobs.wizard.publishDistributionTitle")}
        </h1>
        <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
          {mode === "create"
            ? t("jobs.wizard.readyToGoDesc")
            : t("jobs.wizard.controlStatusDesc")}
        </p>
      </div>

      {/* Main 2-column Step 4 Layout (8/4 on desktop) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-8 space-y-5">
          {/* Selection Cards */}
          <fieldset>
            <legend className="sr-only">
              {mode === "create"
                ? t("jobs.wizard.readyToGo")
                : t("jobs.wizard.publishDistributionTitle")}
            </legend>
            <div
              className={`grid grid-cols-1 ${
                mode === "edit" ? "sm:grid-cols-3" : "sm:grid-cols-2"
              } gap-4`}
            >
              {/* Card 1: Publish Now */}
              <label
                className={`w-full block text-left relative p-5 rounded-xl border transition-colors cursor-pointer shadow-xs space-y-3 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:focus-visible]:border-primary ${
                  publishMode === "publish"
                    ? "border-primary bg-accent/40 ring-1 ring-ring/30"
                    : "border-border bg-card hover:bg-accent/20"
                }`}
              >
                <input
                  type="radio"
                  name="publishMode"
                  value="publish"
                  checked={publishMode === "publish"}
                  onChange={() => setPublishMode("publish")}
                  className="sr-only"
                  aria-label={
                    mode === "create"
                      ? t("jobs.wizard.publishNow")
                      : t("jobs.wizard.openPublished")
                  }
                />
                <div className="flex items-center justify-between">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                    <Send className="h-4 w-4" />
                  </div>
                  {publishMode === "publish" && (
                    <div className="flex h-5 w-5 items-center justify-center rounded-full bg-primary text-primary-foreground">
                      <Check className="h-3 w-3 stroke-[3]" />
                    </div>
                  )}
                </div>

                <div>
                  <h3 className="text-sm font-semibold text-foreground">
                    {mode === "create"
                      ? t("jobs.wizard.publishNow")
                      : t("jobs.wizard.openPublished")}
                  </h3>
                  <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                    {t("jobs.wizard.publishNowDesc")}
                  </p>
                </div>
              </label>

              {/* Card 2: Save as draft */}
              <label
                className={`w-full block text-left relative p-5 rounded-xl border transition-colors cursor-pointer shadow-xs space-y-3 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:focus-visible]:border-primary ${
                  publishMode === "draft"
                    ? "border-primary bg-accent/40 ring-1 ring-ring/30"
                    : "border-border bg-card hover:bg-accent/20"
                }`}
              >
                <input
                  type="radio"
                  name="publishMode"
                  value="draft"
                  checked={publishMode === "draft"}
                  onChange={() => setPublishMode("draft")}
                  className="sr-only"
                  aria-label={t("jobs.wizard.saveDraft")}
                />
                <div className="flex items-center justify-between">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                    <FileEdit className="h-4 w-4" />
                  </div>
                  {publishMode === "draft" && (
                    <div className="flex h-5 w-5 items-center justify-center rounded-full bg-primary text-primary-foreground">
                      <Check className="h-3 w-3 stroke-[3]" />
                    </div>
                  )}
                </div>

                <div>
                  <h3 className="text-sm font-semibold text-foreground">
                    {t("jobs.wizard.saveDraft")}
                  </h3>
                  <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                    {t("jobs.wizard.saveDraftDesc")}
                  </p>
                </div>
              </label>

              {/* Card 3: Closed (Edit mode only) */}
              {mode === "edit" && (
                <label
                  className={`w-full block text-left relative p-5 rounded-xl border transition-colors cursor-pointer shadow-xs space-y-3 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:focus-visible]:border-primary ${
                    publishMode === "closed"
                      ? "border-primary bg-accent/40 ring-1 ring-ring/30"
                      : "border-border bg-card hover:bg-accent/20"
                  }`}
                >
                  <input
                    type="radio"
                    name="publishMode"
                    value="closed"
                    checked={publishMode === "closed"}
                    onChange={() => setPublishMode("closed")}
                    className="sr-only"
                    aria-label={t("jobs.wizard.closeJob")}
                  />
                  <div className="flex items-center justify-between">
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
                      <Lock className="h-4 w-4" />
                    </div>
                    {publishMode === "closed" && (
                      <div className="flex h-5 w-5 items-center justify-center rounded-full bg-primary text-primary-foreground">
                        <Check className="h-3 w-3 stroke-[3]" />
                      </div>
                    )}
                  </div>

                  <div>
                    <h3 className="text-sm font-semibold text-foreground">
                      {t("jobs.wizard.closeJob")}
                    </h3>
                    <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                      {t("jobs.wizard.closeJobDesc")}
                    </p>
                  </div>
                </label>
              )}
            </div>
          </fieldset>

          {/* Danger Zone (Edit mode only, requires job:delete permission) */}
          {mode === "edit" && initialJob && allowDeleteJob && (
            <div className="rounded-xl border border-destructive/30 bg-card text-card-foreground p-4 sm:p-6 shadow-xs space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-destructive flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4" />
                  <span>{t("jobs.wizard.dangerZoneTitle")}</span>
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {t("jobs.wizard.dangerZoneDesc", {
                    days: SOFT_DELETE_RECOVERY_DAYS,
                  })}
                </p>
              </div>

              <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-t border-destructive/20">
                <div>
                  <h4 className="text-xs font-semibold text-foreground">
                    {t("jobs.wizard.deletePermanentTitle")}
                  </h4>
                  <p className="text-xs text-muted-foreground">
                    {t("jobs.wizard.deletePermanentDesc", {
                      days: SOFT_DELETE_RECOVERY_DAYS,
                    })}
                  </p>
                </div>

                <AppButton
                  type="button"
                  variant="outline"
                  icon={Trash2}
                  onClick={onOpenDeleteConfirm}
                  className="font-semibold border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive shrink-0"
                >
                  {t("jobs.wizard.deleteJobAction")}
                </AppButton>
              </div>
            </div>
          )}
        </div>

        {/* Sticky Sidebar: Job Summary Card */}
        <aside className="xl:col-span-4 xl:sticky xl:top-6">
          <div className="rounded-xl border border-border bg-card text-card-foreground p-4 sm:p-5 shadow-xs space-y-4">
            <h3 className="text-xs font-semibold text-foreground">
              {t("jobs.wizard.jobSummaryTitle")}
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 gap-3.5 text-xs">
              <div className="flex items-center gap-3 min-w-0">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
                  <Briefcase className="h-3.5 w-3.5" />
                </span>
                <div className="min-w-0">
                  <span className="text-muted-foreground block text-xs">
                    {t("jobs.wizard.titleSub")}
                  </span>
                  <span className="font-semibold text-foreground break-words">
                    {jobTitle.trim() || t("jobs.wizard.untitledJob")}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-3 min-w-0">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
                  <MapPin className="h-3.5 w-3.5" />
                </span>
                <div className="min-w-0">
                  <span className="text-muted-foreground block text-xs">
                    {t("jobs.wizard.locationSub")}
                  </span>
                  <span className="font-semibold text-foreground break-words">
                    {location.trim() ||
                      (workplace === "REMOTE"
                        ? t("jobs.workplace.remote")
                        : "—")}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-3 min-w-0">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
                  <FileUp className="h-3.5 w-3.5" />
                </span>
                <div className="min-w-0">
                  <span className="text-muted-foreground block text-xs">
                    {t("jobs.wizard.resumeSub")}
                  </span>
                  <span className="font-semibold text-foreground">
                    {resumeSetting === "required"
                      ? t("jobs.wizard.requiredOption")
                      : resumeSetting === "optional"
                        ? t("jobs.wizard.optionalOption")
                        : t("jobs.wizard.hiddenOption")}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-3 min-w-0">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
                  <Target className="h-3.5 w-3.5" />
                </span>
                <div className="min-w-0">
                  <span className="text-muted-foreground block text-xs">
                    {t("jobs.wizard.questionsSub")}
                  </span>
                  <span className="font-semibold text-foreground tabular-nums">
                    {screeningQuestionsCount}{" "}
                    {t("jobs.wizard.questionsCountText")}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </aside>
      </div>

      {/* Bottom Step 4 Actions */}
      <div className="hidden sm:flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-border">
        <AppButton
          type="button"
          variant="ghost"
          onClick={onCancel}
          className="text-muted-foreground hover:text-foreground"
        >
          {t("common.cancel")}
        </AppButton>
        <div className="flex flex-wrap items-center gap-2.5">
          <AppButton type="button" variant="outline" onClick={onBack}>
            {t("common.back")}
          </AppButton>
          {mode === "create" ? (
            <AppButton
              type="button"
              icon={publishMode === "publish" ? Send : FileEdit}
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
              icon={Save}
              pending={isSaving}
              onClick={onSaveJob}
              disabled={!isDirty || !isStep1Valid}
            >
              {isSaving ? t("common.saving") : t("common.saveChanges")}
            </AppButton>
          )}
        </div>
      </div>
    </div>
  );
}
