"use client";

import { useI18n } from "@/i18n";
import type { TopReferrerItem } from "@haihire/shared";
import { ReferrersCard } from "../referrers-card";

interface LinkReferrersCardProps {
  referrers: TopReferrerItem[];
}

export function LinkReferrersCard({ referrers }: LinkReferrersCardProps) {
  const { t } = useI18n();

  return (
    <ReferrersCard
      referrers={referrers}
      title={t("sourcing.details.referrersTitle")}
      emptyText={t("sourcing.details.referrersNoData")}
      iconVariant="tinted"
      domainMono
    />
  );
}
