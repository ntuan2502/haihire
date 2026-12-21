"use client";

import { Calendar, Clock } from "lucide-react";
import { useLocalization } from "@/components/providers";
import { useI18n } from "@/i18n";

export interface CandidateProfileMetaGridProps {
  firstName?: string | null;
  lastName?: string | null;
  genderLabel: string;
  dob?: string | null;
  createdAtLabel: string;
  updatedAtLabel: string;
}

/**
 * Compact 2-to-3 column personal metadata grid merged inside Candidate Detail
 * and Candidate Drawer header cards, omitting fields already visible in the header.
 */
export function CandidateProfileMetaGrid({
  firstName,
  lastName,
  genderLabel,
  dob,
  createdAtLabel,
  updatedAtLabel,
}: CandidateProfileMetaGridProps) {
  const { t } = useI18n();
  const { localization } = useLocalization();
  const isLastFirst = localization.nameDisplayOrder === "LAST_FIRST";

  const nameItems = isLastFirst
    ? [
        {
          key: "lastName",
          label: t("candidates.lastName"),
          value: lastName || "—",
        },
        {
          key: "firstName",
          label: t("candidates.firstName"),
          value: firstName || "—",
        },
      ]
    : [
        {
          key: "firstName",
          label: t("candidates.firstName"),
          value: firstName || "—",
        },
        {
          key: "lastName",
          label: t("candidates.lastName"),
          value: lastName || "—",
        },
      ];

  return (
    <div className="border-t border-border pt-4 grid grid-cols-2 @lg:grid-cols-3 gap-x-6 gap-y-3.5 text-xs">
      {nameItems.map((item) => (
        <div key={item.key} className="min-w-0">
          <span className="text-muted-foreground text-xs block">
            {item.label}
          </span>
          <span className="font-semibold text-foreground mt-0.5 block truncate">
            {item.value}
          </span>
        </div>
      ))}

      <div className="min-w-0">
        <span className="text-muted-foreground text-xs block">
          {t("candidates.gender")}
        </span>
        <span className="font-semibold text-foreground mt-0.5 block">
          {genderLabel}
        </span>
      </div>

      <div className="min-w-0">
        <span className="text-muted-foreground text-xs block">
          {t("candidates.dateOfBirth")}
        </span>
        <span className="font-semibold text-foreground mt-0.5 block tabular-nums">
          {dob || "—"}
        </span>
      </div>

      <div className="min-w-0">
        <span className="text-muted-foreground text-xs flex items-center gap-1">
          <Calendar className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span>{t("candidates.columns.added")}</span>
        </span>
        <span className="font-semibold text-foreground mt-0.5 block tabular-nums">
          {createdAtLabel}
        </span>
      </div>

      <div className="min-w-0">
        <span className="text-muted-foreground text-xs flex items-center gap-1">
          <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span>{t("common.updated")}</span>
        </span>
        <span className="font-semibold text-foreground mt-0.5 block tabular-nums">
          {updatedAtLabel}
        </span>
      </div>
    </div>
  );
}
