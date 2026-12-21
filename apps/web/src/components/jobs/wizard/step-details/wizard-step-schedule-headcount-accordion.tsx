"use client";

import { ChevronDown, ChevronRight } from "lucide-react";
import { JOB_OPENINGS_MIN } from "@haihire/shared";
import { FieldError } from "@/components/shared";
import { Input } from "@/components/ui/input";
import { useI18n } from "@/i18n";
import { cn } from "cn";
import type { Step1TouchedState } from "../wizard-step-details";

interface WizardStepScheduleHeadcountAccordionProps {
  scheduleOpen: boolean;
  setScheduleOpen: (val: boolean) => void;
  applicationDeadline: string;
  setApplicationDeadline: (val: string) => void;
  startDate: string;
  setStartDate: (val: string) => void;
  openings: string;
  setOpenings: (val: string) => void;
  showOpeningsError: boolean;
  showStartDateError: boolean;
  setTouched: React.Dispatch<React.SetStateAction<Step1TouchedState>>;
}

export function WizardStepScheduleHeadcountAccordion({
  scheduleOpen,
  setScheduleOpen,
  applicationDeadline,
  setApplicationDeadline,
  startDate,
  setStartDate,
  openings,
  setOpenings,
  showOpeningsError,
  showStartDateError,
  setTouched,
}: WizardStepScheduleHeadcountAccordionProps) {
  const { t } = useI18n();

  return (
    <div className="rounded-xl border border-border bg-card text-card-foreground shadow-xs transition-colors">
      <button
        type="button"
        aria-expanded={scheduleOpen}
        onClick={() => setScheduleOpen(!scheduleOpen)}
        className={cn(
          "w-full flex items-center justify-between p-4 text-left cursor-pointer hover:bg-accent/40 transition-colors",
          !scheduleOpen ? "rounded-xl" : "rounded-t-xl",
        )}
      >
        <div className="flex items-center gap-2 min-w-0">
          {scheduleOpen ? (
            <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
          ) : (
            <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
          )}
          <span className="text-xs font-semibold text-foreground">
            {t("jobs.wizard.scheduleHeadcountTitle")}
          </span>
          <span className="text-xs font-normal text-muted-foreground shrink-0">
            ({t("jobs.wizard.compensationOptional")})
          </span>
        </div>
      </button>

      {!scheduleOpen ? (
        <div className="px-4 pb-4 pt-0 text-xs text-muted-foreground">
          {t("jobs.wizard.scheduleHeadcountHintClosed")}
        </div>
      ) : (
        <div className="px-4 pb-5 pt-4 space-y-4 border-t border-border">
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2 gap-3.5">
            <div>
              <label
                htmlFor="job-application-deadline"
                className="block text-xs font-medium text-foreground mb-1"
              >
                {t("jobs.wizard.applicationDeadlineLabel")}
              </label>
              <Input
                id="job-application-deadline"
                type="date"
                value={applicationDeadline}
                onChange={(e) => setApplicationDeadline(e.target.value)}
                className="bg-background"
              />
              <p className="text-xs text-muted-foreground mt-1">
                {t("jobs.wizard.applicationDeadlineHint")}
              </p>
            </div>

            <div>
              <label
                htmlFor="job-start-date"
                className="block text-xs font-medium text-foreground mb-1"
              >
                {t("jobs.wizard.startDateLabel")}
              </label>
              <Input
                id="job-start-date"
                type="date"
                value={startDate}
                aria-invalid={showStartDateError}
                aria-describedby={
                  showStartDateError ? "job-start-date-error" : undefined
                }
                onChange={(e) => setStartDate(e.target.value)}
                className={cn(
                  "bg-background",
                  showStartDateError &&
                    "border-destructive focus-visible:border-destructive focus-visible:ring-destructive/20",
                )}
              />
              {showStartDateError ? (
                <FieldError
                  id="job-start-date-error"
                  message={t("jobs.wizard.startDateBeforeDeadlineError")}
                  className="mt-1"
                />
              ) : (
                <p className="text-xs text-muted-foreground mt-1">
                  {t("jobs.wizard.startDateHint")}
                </p>
              )}
            </div>
          </div>

          <div className="sm:max-w-xs xl:max-w-none">
            <label
              htmlFor="job-openings"
              className="block text-xs font-medium text-foreground mb-1"
            >
              {t("jobs.wizard.openingsLabel")}
            </label>
            <Input
              id="job-openings"
              type="number"
              min={JOB_OPENINGS_MIN}
              max={10000}
              step={1}
              value={openings}
              aria-invalid={showOpeningsError}
              aria-describedby={
                showOpeningsError ? "job-openings-error" : undefined
              }
              onChange={(e) => setOpenings(e.target.value)}
              onBlur={() => setTouched((prev) => ({ ...prev, openings: true }))}
              className={cn(
                "bg-background",
                showOpeningsError &&
                  "border-destructive focus-visible:border-destructive focus-visible:ring-destructive/20",
              )}
            />
            {showOpeningsError ? (
              <FieldError
                id="job-openings-error"
                message={t("jobs.wizard.openingsError", {
                  min: JOB_OPENINGS_MIN,
                })}
                className="mt-1"
              />
            ) : (
              <p className="text-xs text-muted-foreground mt-1">
                {t("jobs.wizard.openingsHint")}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
