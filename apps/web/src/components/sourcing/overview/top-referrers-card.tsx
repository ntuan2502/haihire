"use client";

import { useI18n } from "@/i18n";
import type { TopReferrerItem } from "@haihire/shared";
import { ReferrersCard } from "../referrers-card";

interface TopReferrersCardProps {
  referrers: TopReferrerItem[];
}

export function TopReferrersCard({ referrers }: TopReferrersCardProps) {
  const { t } = useI18n();

  return (
    <ReferrersCard
      referrers={referrers}
      title={t("sourcing.overview.topReferrers")}
      emptyText={t("sourcing.overview.noReferrersYet")}
      iconVariant="plain"
    />
  );
}
