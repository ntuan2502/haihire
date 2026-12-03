"use client";

import { CheckCircle2 } from "lucide-react";
import { AppButton } from "@/components/shared";
import { useI18n } from "@/i18n";
import { formatSuccessCandidateName } from "./job-apply-helpers";

interface JobApplySuccessStateProps {
  firstName: string;
  lastName: string;
  nameDisplayOrder: "LAST_FIRST" | "FIRST_LAST";
  jobTitle: string;
  orgName: string;
  onViewOtherJobs: () => void;
}

export function JobApplySuccessState({
  firstName,
  lastName,
  nameDisplayOrder,
  jobTitle,
  orgName,
  onViewOtherJobs,
}: JobApplySuccessStateProps) {
  const { t } = useI18n();

  return (
    <div className="py-10 text-center space-y-4">
      <div className="h-14 w-14 rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
        <CheckCircle2 className="h-7 w-7" aria-hidden="true" />
      </div>
      <div className="space-y-1.5">
        <h3 className="text-base font-bold text-foreground">
          {t("careers.submitSuccessTitle")}
        </h3>
        <p className="text-xs sm:text-sm text-muted-foreground max-w-md mx-auto leading-relaxed">
          {t("careers.submitSuccessDesc", {
            name: formatSuccessCandidateName(
              firstName,
              lastName,
              nameDisplayOrder,
            ),
            jobTitle,
            orgName,
          })}
        </p>
      </div>
      <AppButton
        type="button"
        onClick={onViewOtherJobs}
        className="mt-2 font-semibold"
        variant="outline"
      >
        {t("careers.viewOtherJobs")}
      </AppButton>
    </div>
  );
}
