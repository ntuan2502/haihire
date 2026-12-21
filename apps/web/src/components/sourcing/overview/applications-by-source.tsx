"use client";

import { useI18n } from "@/i18n";
import type { ChannelBreakdownItem } from "@haihire/shared";
import { getChannelColor } from "../channel-badge";
import { getChannelLabel } from "../sourcing-utils";
import { BarChart3 } from "lucide-react";
import { SectionCard } from "@/components/shared";

interface ApplicationsBySourceProps {
  data: ChannelBreakdownItem[];
  totalApplications: number;
}

export function ApplicationsBySource({
  data,
  totalApplications,
}: ApplicationsBySourceProps) {
  const { t } = useI18n();

  return (
    <SectionCard
      icon={BarChart3}
      title={t("sourcing.overview.applicationsBySource")}
      actions={
        <span className="text-xs font-semibold text-muted-foreground tabular-nums">
          {t("sourcing.overview.totalApplications", {
            total: totalApplications,
          })}
        </span>
      }
      contentClassName="space-y-5"
    >
      {data.length === 0 ? (
        <div className="py-8 text-center text-xs text-muted-foreground">
          {t("sourcing.overview.noApplicationsYet")}
        </div>
      ) : (
        <div className="space-y-4">
          {data.map((item) => {
            const channelName = getChannelLabel(t, item.channel);
            const dotColor = getChannelColor(item.channel);
            const barWidth =
              item.count > 0 ? Math.min(100, Math.max(item.percentage, 2)) : 0;

            return (
              <div key={item.channel} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`h-2 w-2 rounded-full shrink-0 ${dotColor}`}
                    />
                    <span className="font-semibold text-foreground truncate">
                      {channelName}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 text-muted-foreground font-medium shrink-0 tabular-nums">
                    <span className="text-muted-foreground">
                      {item.percentage}%
                    </span>
                    <span className="font-bold text-foreground min-w-[20px] text-right">
                      {item.count}
                    </span>
                  </div>
                </div>

                <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                  <div
                    className={`h-full rounded-full ${dotColor}`}
                    style={{ width: `${barWidth}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </SectionCard>
  );
}
