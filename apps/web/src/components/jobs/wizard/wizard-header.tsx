"use client";

import { Fragment } from "react";
import Link from "next/link";
import { AppButton } from "@/components/shared";
import { useI18n } from "@/i18n";
import { cn } from "cn";
import { ArrowLeft, Eye, Check, CheckCircle2, Save } from "lucide-react";
import type { Job } from "@/types";
import type { StepId } from "./types";

interface WizardHeaderProps {
  mode: "create" | "edit";
  initialJob?: Job | null;
  currentStep: StepId;
  steps: Array<{ id: StepId; label: string }>;
  draftSavedAt: string | null;
  isSaving: boolean;
  isDirty?: boolean;
  isStep1Valid: boolean;
  onStepClick: (stepId: StepId) => void;
  onOpenPreview: () => void;
  onSaveJob: () => void;
}

export function WizardHeader({
  mode,
  currentStep,
  steps,
  draftSavedAt,
  isSaving,
  isDirty = true,
  isStep1Valid,
  onStepClick,
  onOpenPreview,
  onSaveJob,
}: WizardHeaderProps) {
  const { t } = useI18n();
  const currentStepIndex = Math.max(
    1,
    steps.findIndex((s) => s.id === currentStep) + 1,
  );

  return (
    <header
      className={cn(
        "sticky top-0 border-b border-border backdrop-blur-md px-4 sm:px-6 shrink-0",
        mode === "edit"
          ? "z-10 bg-muted/35 py-2"
          : "z-20 bg-card/95 py-2.5 sm:py-3",
      )}
    >
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-2 xl:gap-4 w-full">
        {/* Left: Back Link & Stepper */}
        <div className="flex items-center gap-x-4 gap-y-1.5 flex-wrap min-w-0 flex-1">
          {mode === "create" && (
            <Link
              href="/jobs"
              className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{t("jobs.title")}</span>
            </Link>
          )}

          {/* Stepper Wizard Bar (Desktop) */}
          <div className="hidden sm:flex items-center gap-x-2.5 gap-y-1.5 flex-wrap min-w-0">
            {steps.map((step, index) => {
              const displayNumber = index + 1;
              const isActive = step.id === currentStep;
              const isPassed = step.id < currentStep;

              return (
                <Fragment key={step.id}>
                  <button
                    type="button"
                    onClick={() => onStepClick(step.id)}
                    className={`flex items-center gap-2 text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isActive
                        ? "font-semibold text-foreground"
                        : isPassed
                          ? "font-medium text-muted-foreground"
                          : "font-normal text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <span
                      className={`flex h-5 w-5 items-center justify-center rounded-full text-xs font-semibold ${
                        isActive
                          ? "bg-primary text-primary-foreground"
                          : isPassed
                            ? "bg-emerald-600 dark:bg-emerald-500 text-white"
                            : "bg-muted text-muted-foreground"
                      }`}
                    >
                      {isPassed ? (
                        <CheckCircle2 className="h-3.5 w-3.5 stroke-[2.5]" />
                      ) : (
                        displayNumber
                      )}
                    </span>
                    <span>{step.label}</span>
                  </button>
                  {index < steps.length - 1 && (
                    <span
                      aria-hidden="true"
                      className="hidden 2xl:block h-px w-4 bg-border shrink-0"
                    />
                  )}
                </Fragment>
              );
            })}
          </div>

          {/* Stepper Wizard (Mobile Compact) */}
          <div className="flex sm:hidden items-center gap-2">
            <div className="flex items-center gap-1">
              {steps.map((s) => {
                const isCurrent = s.id === currentStep;
                const isPassed = s.id < currentStep;
                return (
                  <span
                    key={s.id}
                    className={cn(
                      "h-1.5 rounded-full transition-[width] duration-300",
                      isCurrent
                        ? "w-4 bg-primary"
                        : isPassed
                          ? "w-1.5 bg-emerald-600 dark:bg-emerald-500"
                          : "w-1.5 bg-muted",
                    )}
                  />
                );
              })}
            </div>
            <span className="text-xs font-semibold text-foreground">
              {currentStepIndex}/{steps.length}:{" "}
              {steps.find((s) => s.id === currentStep)?.label}
            </span>
          </div>
        </div>

        {/* Right: Preview & Save Controls */}
        <div className="flex items-center justify-end gap-2 shrink-0 flex-wrap sm:flex-nowrap">
          {mode === "create" && draftSavedAt && (
            <span className="text-xs text-muted-foreground hidden lg:flex items-center gap-1">
              <Check className="h-3 w-3 text-emerald-500" />
              <span>{t("jobs.wizard.autoSaved")}</span>
            </span>
          )}
          <AppButton
            type="button"
            variant="ghost"
            icon={Eye}
            responsiveIconOnly
            onClick={onOpenPreview}
            aria-label={t("jobs.wizard.candidatePreview")}
            title={t("jobs.wizard.candidatePreview")}
            className="text-muted-foreground hover:text-foreground"
          >
            {t("jobs.wizard.candidatePreview")}
          </AppButton>
          {mode === "edit" && (
            <AppButton
              type="button"
              icon={Save}
              pending={isSaving}
              onClick={onSaveJob}
              disabled={!isDirty || !isStep1Valid}
              className={
                currentStep === 4 ? "hidden sm:inline-flex" : undefined
              }
            >
              {isSaving ? t("common.saving") : t("common.saveChanges")}
            </AppButton>
          )}
        </div>
      </div>
    </header>
  );
}
