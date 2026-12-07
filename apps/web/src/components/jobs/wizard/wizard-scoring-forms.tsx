"use client";

import { Plus, Trash2 } from "lucide-react";
import {
  AI_SCORING_CRITERION_DESC_MAX_LENGTH,
  AI_SCORING_CRITERION_TITLE_MAX_LENGTH,
  AI_SCORING_CRITERION_WEIGHT_MAX,
  AI_SCORING_CRITERION_WEIGHT_MIN,
} from "@haihire/shared";
import { AppButton, CustomSelect, FieldFooter } from "@/components/shared";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useI18n } from "@/i18n";
import type { ScoringCriterion } from "./types";

export function WizardScoringCriterionCard({
  criterion,
  sharePct,
  onUpdateWeight,
  onRemoveCriterion,
}: {
  criterion: ScoringCriterion;
  sharePct: number;
  onUpdateWeight: (id: string, weight: number) => void;
  onRemoveCriterion: (id: string) => void;
}) {
  const { t } = useI18n();

  const categoryLabel =
    criterion.category === "Experience"
      ? t("jobs.wizard.categories.experience")
      : criterion.category === "Technical"
        ? t("jobs.wizard.categories.technical")
        : criterion.category === "Soft Skills"
          ? t("jobs.wizard.categories.softSkills")
          : t("jobs.wizard.categories.custom");

  const badgeClass =
    criterion.category === "Experience"
      ? "bg-purple-50 text-purple-600 dark:bg-purple-950/60 dark:text-purple-400"
      : criterion.category === "Technical"
        ? "bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300"
        : criterion.category === "Soft Skills"
          ? "bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400"
          : "bg-secondary text-secondary-foreground";

  return (
    <div className="rounded-xl border border-border bg-card text-card-foreground p-4 sm:p-5 shadow-xs space-y-4 hover:border-ring/40 transition-colors">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          <h3 className="text-sm font-semibold text-foreground">
            {criterion.title}
          </h3>
          <span
            className={`px-2 py-0.5 rounded-md text-[10px] font-semibold ${badgeClass}`}
          >
            {categoryLabel}
          </span>
        </div>

        <button
          type="button"
          onClick={() => onRemoveCriterion(criterion.id)}
          className="text-muted-foreground hover:text-destructive p-1 rounded-sm transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          title={t("jobs.wizard.deleteCriterion")}
          aria-label={`${t("jobs.wizard.deleteCriterion")}: ${criterion.title}`}
        >
          <Trash2 className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <p className="text-xs text-muted-foreground leading-relaxed">
        {criterion.description}
      </p>

      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs font-medium text-foreground">
          <span>{t("jobs.wizard.weightLabel")}</span>
          <span className="font-semibold font-mono tabular-nums text-foreground">
            {criterion.weight} ({sharePct}%)
          </span>
        </div>

        <div className="flex items-center gap-3">
          <input
            id={`criterion-weight-${criterion.id}`}
            name={`weight-${criterion.id}`}
            aria-label={`${t("jobs.wizard.weightLabel")} - ${criterion.title}`}
            type="range"
            min={AI_SCORING_CRITERION_WEIGHT_MIN}
            max={AI_SCORING_CRITERION_WEIGHT_MAX}
            step="5"
            value={criterion.weight}
            onChange={(e) =>
              onUpdateWeight(criterion.id, Number(e.target.value))
            }
            className="w-full h-1.5 bg-muted rounded-lg appearance-none cursor-pointer accent-primary"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-muted-foreground pt-1 border-t border-border">
        <span>
          {t("jobs.wizard.maxScoreLabel")}: {criterion.maxScore}
        </span>
        <span className="font-mono bg-muted px-1.5 py-0.5 rounded text-[10px] text-foreground max-w-full break-all">
          {t("jobs.wizard.keyLabel")}: {criterion.key}
        </span>
      </div>
    </div>
  );
}

export function WizardAddCriterionForm({
  newCriterionTitle,
  setNewCriterionTitle,
  newCriterionDesc,
  setNewCriterionDesc,
  newCriterionCategory,
  setNewCriterionCategory,
  onAddCriterion,
  onCancelAdd,
}: {
  newCriterionTitle: string;
  setNewCriterionTitle: (s: string) => void;
  newCriterionDesc: string;
  setNewCriterionDesc: (s: string) => void;
  newCriterionCategory: "Experience" | "Technical" | "Soft Skills" | "Custom";
  setNewCriterionCategory: (
    c: "Experience" | "Technical" | "Soft Skills" | "Custom",
  ) => void;
  onAddCriterion: () => void;
  onCancelAdd: () => void;
}) {
  const { t } = useI18n();

  return (
    <div className="p-4 sm:p-5 rounded-xl border border-border bg-muted/30 space-y-4">
      <h4 className="text-xs font-medium text-foreground">
        {t("jobs.wizard.addCustomCriterionTitle")}
      </h4>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="sm:col-span-2">
          <label
            htmlFor="wizard-criterion-title"
            className="block text-[11px] font-medium text-foreground mb-1"
          >
            {t("jobs.wizard.criterionTitleLabel")}
          </label>
          <Input
            id="wizard-criterion-title"
            type="text"
            maxLength={AI_SCORING_CRITERION_TITLE_MAX_LENGTH}
            placeholder={t("jobs.wizard.placeholders.criterionTitle")}
            value={newCriterionTitle}
            onChange={(e) => setNewCriterionTitle(e.target.value)}
            className="h-9 text-xs bg-background"
            autoFocus
          />
        </div>
        <div>
          <label
            htmlFor="wizard-criterion-category-trigger"
            className="block text-[11px] font-medium text-foreground mb-1"
          >
            {t("jobs.wizard.categoryLabel")}
          </label>
          <CustomSelect
            id="wizard-criterion-category"
            aria-label={t("jobs.wizard.categoryLabel")}
            value={newCriterionCategory}
            onChange={(val) =>
              setNewCriterionCategory(
                val as "Experience" | "Technical" | "Soft Skills" | "Custom",
              )
            }
            options={[
              {
                value: "Experience",
                label: t("jobs.wizard.categories.experience"),
              },
              {
                value: "Technical",
                label: t("jobs.wizard.categories.technical"),
              },
              {
                value: "Soft Skills",
                label: t("jobs.wizard.categories.softSkills"),
              },
              {
                value: "Custom",
                label: t("jobs.wizard.categories.custom"),
              },
            ]}
            className="w-full"
            triggerClassName="w-full h-9 text-xs font-normal bg-background"
          />
        </div>
      </div>

      <div>
        <label
          htmlFor="wizard-criterion-desc"
          className="block text-[11px] font-medium text-foreground mb-1"
        >
          {t("jobs.wizard.evaluationDescLabel")}
        </label>
        <Textarea
          id="wizard-criterion-desc"
          maxLength={AI_SCORING_CRITERION_DESC_MAX_LENGTH}
          placeholder={t("jobs.wizard.placeholders.criterionDesc")}
          value={newCriterionDesc}
          onChange={(e) => setNewCriterionDesc(e.target.value)}
          rows={2}
          className="text-xs bg-background"
        />
        <FieldFooter
          count={newCriterionDesc.length}
          max={AI_SCORING_CRITERION_DESC_MAX_LENGTH}
        />
      </div>

      <div className="flex items-center justify-end gap-2 pt-1">
        <AppButton
          type="button"
          variant="ghost"
          size="sm"
          onClick={onCancelAdd}
        >
          {t("common.cancel")}
        </AppButton>
        <AppButton
          type="button"
          size="sm"
          icon={Plus}
          onClick={onAddCriterion}
          disabled={!newCriterionTitle.trim()}
        >
          {t("jobs.wizard.addCriterionAction")}
        </AppButton>
      </div>
    </div>
  );
}
