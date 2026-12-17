"use client";

import { useMemo, useState } from "react";
import {
  AI_GENERATE_DEFAULT_COUNT,
  AI_GENERATE_DEPARTMENT_MAX_LENGTH,
  AI_GENERATE_DESCRIPTION_MAX_LENGTH,
  AI_GENERATE_TITLE_MAX_LENGTH,
  MAX_JOB_SCORING_CRITERIA,
  extractPlainTextFromHtml,
} from "@haihire/shared";
import { Plus, Settings, Sparkles } from "lucide-react";
import {
  AppButton,
  ConfirmDestructiveModal,
  EmptySectionState,
  ToggleSwitch,
} from "@/components/shared";
import {
  useAiStatusQuery,
  useGenerateScoringCriteriaMutation,
} from "@/hooks/use-queries";
import { useHasPermission } from "@/hooks/use-has-permission";
import { useI18n } from "@/i18n";
import { getApiErrorMessage } from "@/lib/api-error";
import { toast } from "@/lib/toast";
import type { ScoringCriterion } from "./types";
import {
  WizardAddCriterionForm,
  WizardScoringCriterionCard,
} from "./wizard-scoring-forms";

const WEIGHT_SEGMENT_COLORS = [
  "bg-sky-500 dark:bg-sky-400",
  "bg-violet-500 dark:bg-violet-400",
  "bg-amber-500 dark:bg-amber-400",
  "bg-emerald-500 dark:bg-emerald-400",
  "bg-rose-500 dark:bg-rose-400",
] as const;

interface WizardStepScoringProps {
  mode: "create" | "edit";
  jobTitle: string;
  department: string;
  experienceLevel: string;
  workplace: string;
  description: string;
  criteria: ScoringCriterion[];
  autoScoreApplicants: boolean;
  setAutoScoreApplicants: (b: boolean) => void;
  isAddingCriterion: boolean;
  setIsAddingCriterion: (b: boolean) => void;
  newCriterionTitle: string;
  setNewCriterionTitle: (s: string) => void;
  newCriterionDesc: string;
  setNewCriterionDesc: (s: string) => void;
  newCriterionCategory: "Experience" | "Technical" | "Soft Skills" | "Custom";
  setNewCriterionCategory: (
    c: "Experience" | "Technical" | "Soft Skills" | "Custom",
  ) => void;
  onUpdateWeight: (id: string, weight: number) => void;
  onRemoveCriterion: (id: string) => void;
  onClearCriteria: () => void;
  onReplaceCriteria: (criteria: ScoringCriterion[]) => void;
  onAddCriterion: () => void;
  onCancel: () => void;
  onBack: () => void;
  onSkip?: () => void;
  onContinue: () => void;
}

export function WizardStepScoring({
  mode,
  jobTitle,
  department,
  experienceLevel,
  workplace,
  description,
  criteria,
  autoScoreApplicants,
  setAutoScoreApplicants,
  isAddingCriterion,
  setIsAddingCriterion,
  newCriterionTitle,
  setNewCriterionTitle,
  newCriterionDesc,
  setNewCriterionDesc,
  newCriterionCategory,
  setNewCriterionCategory,
  onUpdateWeight,
  onRemoveCriterion,
  onClearCriteria,
  onReplaceCriteria,
  onAddCriterion,
  onCancel,
  onBack,
  onSkip,
  onContinue,
}: WizardStepScoringProps) {
  const { t, locale } = useI18n();
  const { data: aiStatus } = useAiStatusQuery();
  const isCriteriaAiEnabled = Boolean(
    aiStatus?.features?.SCORING_CRITERIA?.enabled ?? aiStatus?.enabled,
  );
  const canManageIntegrations = useHasPermission(
    "settings:manage_integrations",
  );
  const generateMutation = useGenerateScoringCriteriaMutation();
  const [isReplaceConfirmOpen, setIsReplaceConfirmOpen] = useState(false);
  const [isClearConfirmOpen, setIsClearConfirmOpen] = useState(false);

  const totalWeight = useMemo(
    () => criteria.reduce((sum, c) => sum + Math.max(0, c.weight), 0),
    [criteria],
  );

  const executeGenerateWithAi = async () => {
    const plainDesc = extractPlainTextFromHtml(description);
    if (!jobTitle.trim() || !plainDesc) {
      toast.error(t("jobs.wizard.aiMissingJobDetails"));
      return;
    }

    try {
      const trimmedDept = department.trim();
      const res = await generateMutation.mutateAsync({
        title: jobTitle.trim().slice(0, AI_GENERATE_TITLE_MAX_LENGTH),
        description: plainDesc.slice(0, AI_GENERATE_DESCRIPTION_MAX_LENGTH),
        ...(trimmedDept
          ? {
              department: trimmedDept.slice(
                0,
                AI_GENERATE_DEPARTMENT_MAX_LENGTH,
              ),
            }
          : {}),
        ...(experienceLevel ? { experienceLevel } : {}),
        ...(workplace ? { workplace } : {}),
        language: locale === "en" ? "en" : "vi",
        count: AI_GENERATE_DEFAULT_COUNT,
        existingTitles: [],
      });
      onReplaceCriteria(res.criteria);
      toast.success(t("jobs.wizard.aiScoringGeneratedSuccess"));
      setIsReplaceConfirmOpen(false);
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, t, "errors.GENERIC_ERROR"));
    }
  };

  const handleGenerateWithAi = async () => {
    const plainDesc = extractPlainTextFromHtml(description);
    if (!jobTitle.trim() || !plainDesc) {
      toast.error(t("jobs.wizard.aiMissingJobDetails"));
      return;
    }
    if (criteria.length > 0) {
      setIsReplaceConfirmOpen(true);
      return;
    }
    await executeGenerateWithAi();
  };

  return (
    <div className="w-full space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-baseline gap-2 mb-1">
            <h1 className="text-xl font-semibold text-foreground">
              {t("jobs.wizard.scoringTitle")}
            </h1>
            <span className="text-xs font-medium text-muted-foreground shrink-0">
              (
              {mode === "create"
                ? t("jobs.wizard.compensationOptional")
                : t("jobs.wizard.scoringConfiguredBadge")}
              )
            </span>
          </div>
          <p className="text-xs text-muted-foreground leading-relaxed">
            {t("jobs.wizard.scoringDesc")}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isCriteriaAiEnabled ? (
            <AppButton
              type="button"
              variant="outline"
              icon={Sparkles}
              pending={generateMutation.isPending}
              onClick={handleGenerateWithAi}
            >
              {generateMutation.isPending
                ? t("jobs.wizard.generatingCriteria")
                : t("jobs.wizard.generateCriteriaAiBtn")}
            </AppButton>
          ) : (
            aiStatus &&
            canManageIntegrations && (
              <AppButton
                href="/settings/integrations/ai"
                variant="outline"
                icon={Settings}
                className="text-primary"
              >
                {t("jobs.wizard.aiOpenSettingsBtn")}
              </AppButton>
            )
          )}
        </div>
      </div>

      {/* Main 2-column Scoring Workspace (8/4 on desktop) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Criteria List & Add Criterion Form */}
        <div className="xl:col-span-8 space-y-4">
          {criteria.length === 0 ? (
            <EmptySectionState
              icon={Sparkles}
              title={t("jobs.wizard.noCriteriaTitle")}
              description={t("jobs.wizard.noCriteriaDesc")}
            />
          ) : (
            <div className="space-y-3.5">
              {criteria.map((crit) => {
                const sharePct =
                  totalWeight > 0
                    ? Math.round((Math.max(0, crit.weight) / totalWeight) * 100)
                    : Math.round(100 / criteria.length);
                return (
                  <WizardScoringCriterionCard
                    key={crit.id}
                    criterion={crit}
                    sharePct={sharePct}
                    onUpdateWeight={onUpdateWeight}
                    onRemoveCriterion={onRemoveCriterion}
                  />
                );
              })}
            </div>
          )}

          {/* Add Criterion Inline Form */}
          {isAddingCriterion ? (
            <WizardAddCriterionForm
              newCriterionTitle={newCriterionTitle}
              setNewCriterionTitle={setNewCriterionTitle}
              newCriterionDesc={newCriterionDesc}
              setNewCriterionDesc={setNewCriterionDesc}
              newCriterionCategory={newCriterionCategory}
              setNewCriterionCategory={setNewCriterionCategory}
              onAddCriterion={onAddCriterion}
              onCancelAdd={() => {
                setIsAddingCriterion(false);
                setNewCriterionTitle("");
                setNewCriterionDesc("");
              }}
            />
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <AppButton
                type="button"
                variant="outline"
                icon={Plus}
                disabled={criteria.length >= MAX_JOB_SCORING_CRITERIA}
                onClick={() => setIsAddingCriterion(true)}
                className="border-dashed w-full sm:w-auto"
              >
                {t("jobs.wizard.addCriterionAction")}
              </AppButton>
              {criteria.length >= MAX_JOB_SCORING_CRITERIA && (
                <span className="text-xs text-amber-600 dark:text-amber-400">
                  {t("validation.scoringMaxCriteria", {
                    max: MAX_JOB_SCORING_CRITERIA,
                  })}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Sticky Sidebar: Weight Summary & Auto-Score */}
        <aside className="xl:col-span-4 space-y-4 xl:sticky xl:top-6">
          <div className="rounded-xl border border-border bg-card text-card-foreground p-4 sm:p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-foreground tabular-nums">
                {criteria.length} {t("jobs.wizard.criteriaConfiguredCount")}
              </span>
              {criteria.length > 0 && (
                <button
                  type="button"
                  onClick={() => setIsClearConfirmOpen(true)}
                  className="text-xs font-medium text-destructive hover:underline cursor-pointer shrink-0"
                >
                  {t("jobs.wizard.clearAllCriteria")}
                </button>
              )}
            </div>

            {criteria.length > 0 && (
              <div className="space-y-3">
                <div
                  className="h-2 w-full rounded-full overflow-hidden flex gap-0.5 bg-muted"
                  aria-hidden="true"
                >
                  {criteria.map((crit, idx) => {
                    const rawWeight =
                      totalWeight > 0 ? Math.max(0, crit.weight) : 1;
                    if (rawWeight <= 0) return null;
                    return (
                      <div
                        key={crit.id}
                        style={{ flexGrow: rawWeight }}
                        className={
                          WEIGHT_SEGMENT_COLORS[
                            idx % WEIGHT_SEGMENT_COLORS.length
                          ]
                        }
                      />
                    );
                  })}
                </div>

                <ul className="space-y-1.5">
                  {criteria.map((crit, idx) => {
                    const sharePct =
                      totalWeight > 0
                        ? Math.round(
                            (Math.max(0, crit.weight) / totalWeight) * 100,
                          )
                        : Math.round(100 / criteria.length);
                    return (
                      <li
                        key={crit.id}
                        className="flex items-center justify-between gap-2 text-xs min-w-0"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`h-2 w-2 rounded-full shrink-0 ${
                              WEIGHT_SEGMENT_COLORS[
                                idx % WEIGHT_SEGMENT_COLORS.length
                              ]
                            }`}
                          />
                          <span className="truncate text-muted-foreground">
                            {crit.title}
                          </span>
                        </div>
                        <span className="font-mono tabular-nums font-medium text-foreground shrink-0">
                          {sharePct}%
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            <div className="pt-4 border-t border-border flex items-start justify-between gap-4">
              <label
                htmlFor="auto-score-applicants-toggle"
                className="space-y-1 cursor-pointer flex-1 min-w-0"
              >
                <span
                  id="auto-score-applicants-label"
                  className="text-xs font-semibold text-foreground block"
                >
                  {t("jobs.wizard.autoScoreTitle")}
                </span>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  {t("jobs.wizard.autoScoreDesc")}
                </p>
              </label>
              <ToggleSwitch
                id="auto-score-applicants-toggle"
                checked={autoScoreApplicants}
                onCheckedChange={setAutoScoreApplicants}
                ariaLabelledBy="auto-score-applicants-label"
                className="mt-0.5 shrink-0"
              />
            </div>
          </div>
        </aside>
      </div>

      {/* Bottom Step 3 Actions */}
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
          {mode === "create" && onSkip && (
            <AppButton type="button" variant="ghost" onClick={onSkip}>
              {t("jobs.wizard.skipForNow")}
            </AppButton>
          )}
          <AppButton type="button" onClick={onContinue}>
            {t("common.next")}
          </AppButton>
        </div>
      </div>

      <ConfirmDestructiveModal
        isOpen={isReplaceConfirmOpen}
        onClose={() => setIsReplaceConfirmOpen(false)}
        onConfirm={executeGenerateWithAi}
        title={t("jobs.wizard.aiScoringReplaceTitle")}
        description={t("jobs.wizard.aiScoringReplaceDesc")}
        confirmButtonLabel={t("jobs.wizard.aiScoringReplaceAction")}
        cancelButtonLabel={t("common.cancel")}
        isLoading={generateMutation.isPending}
        variant="danger"
      />

      <ConfirmDestructiveModal
        isOpen={isClearConfirmOpen}
        onClose={() => setIsClearConfirmOpen(false)}
        onConfirm={() => {
          onClearCriteria();
          setIsClearConfirmOpen(false);
        }}
        title={t("jobs.wizard.clearCriteriaConfirmTitle")}
        description={t("jobs.wizard.clearCriteriaConfirmDesc", {
          count: criteria.length,
        })}
        confirmButtonLabel={t("jobs.wizard.clearCriteriaConfirmAction")}
        cancelButtonLabel={t("common.cancel")}
        variant="danger"
      />
    </div>
  );
}
