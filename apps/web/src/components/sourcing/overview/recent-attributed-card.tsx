"use client";

import { useI18n } from "@/i18n";
import type { RecentAttributedCandidateItem } from "@haihire/shared";
import { ChannelBadge } from "../channel-badge";
import { Clock } from "lucide-react";
import { getCandidateDisplayName } from "@/lib/utils";
import { SectionCard } from "@/components/shared";
import Link from "next/link";

interface RecentAttributedCardProps {
  candidates: RecentAttributedCandidateItem[];
  onViewAll?: () => void;
}

export function RecentAttributedCard({
  candidates,
  onViewAll,
}: RecentAttributedCardProps) {
  const { t } = useI18n();

  return (
    <SectionCard
      icon={Clock}
      title={t("sourcing.overview.recentAttributed")}
      actions={
        onViewAll && (
          <button
            type="button"
            onClick={onViewAll}
            className="text-xs font-semibold text-primary hover:underline cursor-pointer"
          >
            {t("common.viewAll")}
          </button>
        )
      }
    >
      {/* Candidates List */}
      {candidates.length === 0 ? (
        <div className="py-6 text-center text-xs text-muted-foreground">
          {t("sourcing.overview.noRecentCandidates")}
        </div>
      ) : (
        <div className="divide-y divide-border">
          {candidates.map((cand) => {
            const displayName = getCandidateDisplayName(cand);

            return (
              <div
                key={cand.applicationId}
                className="py-3 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 sm:gap-3"
              >
                <div className="min-w-0 flex-1">
                  <Link
                    href={`/candidates/${cand.candidateId}`}
                    className="text-xs font-bold text-foreground hover:text-primary transition-colors line-clamp-2 sm:line-clamp-1 break-words block"
                  >
                    {displayName}
                  </Link>
                  <p className="text-xs text-muted-foreground line-clamp-2 sm:line-clamp-1 break-words">
                    {cand.jobTitle}
                  </p>
                </div>

                <div className="shrink-0">
                  <ChannelBadge channel={cand.source} size="sm" />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </SectionCard>
  );
}
