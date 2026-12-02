"use client";

import { Check } from "lucide-react";
import { useI18n } from "@/i18n";
import { cn } from "@/lib/utils";

export type CandidateImportStep = 1 | 2 | 3 | 4;

export interface ImportStepperProps {
  currentStep: CandidateImportStep;
}

export function ImportStepper({ currentStep }: ImportStepperProps) {
  const { t } = useI18n();

  const steps: Array<{ step: CandidateImportStep; label: string }> = [
    { step: 1, label: t("candidates.import.steps.upload") },
    { step: 2, label: t("candidates.import.steps.map") },
    { step: 3, label: t("candidates.import.steps.review") },
    { step: 4, label: t("candidates.import.steps.done") },
  ];

  return (
    <nav aria-label={t("candidates.import.title")} className="w-full">
      <ol className="flex flex-wrap items-center gap-2 sm:gap-3">
        {steps.map((item, idx) => {
          const isCompleted = item.step < currentStep;
          const isActive = item.step === currentStep;

          return (
            <li key={item.step} className="flex items-center gap-2 sm:gap-3">
              <div className="flex items-center gap-2">
                <span
                  aria-current={isActive ? "step" : undefined}
                  className={cn(
                    "flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold border transition-colors shrink-0",
                    isCompleted
                      ? "border-emerald-600 bg-emerald-600 text-white"
                      : isActive
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-border bg-muted/60 text-muted-foreground",
                  )}
                >
                  {isCompleted ? (
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    item.step
                  )}
                </span>
                <span
                  className={cn(
                    "text-xs font-medium whitespace-nowrap",
                    isActive
                      ? "text-foreground font-semibold"
                      : isCompleted
                        ? "text-foreground"
                        : "text-muted-foreground",
                  )}
                >
                  {item.label}
                </span>
              </div>
              {idx < steps.length - 1 && (
                <div
                  aria-hidden="true"
                  className={cn(
                    "hidden sm:block h-px w-8 md:w-12 transition-colors",
                    isCompleted ? "bg-emerald-500" : "bg-border",
                  )}
                />
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
