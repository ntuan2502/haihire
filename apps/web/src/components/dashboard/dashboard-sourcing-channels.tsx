"use client";

import Link from "next/link";
import { ArrowRight, Radio } from "lucide-react";
import { StatusBadge } from "@/components/shared";
import { Skeleton } from "@/components/ui/skeleton";
import { getChannelColor } from "@/components/sourcing/channel-badge";
import { getChannelLabel } from "@/components/sourcing/sourcing-utils";
import { useI18n } from "@/i18n";
import type { SourcingStats } from "@haihire/shared";

interface DashboardSourcingChannelsProps {
  stats?: SourcingStats;
  isLoading?: boolean;
  days?: number;
}

export function DashboardSourcingChannels({
  stats,
  isLoading = false,
  days = 30,
}: DashboardSourcingChannelsProps) {
  const { t } = useI18n();

  const sortedChannels = [...(stats?.channelBreakdown ?? [])].sort(
    (a, b) => b.count - a.count,
  );
  const topChannels = sortedChannels.slice(0, 5);
  const otherChannels = sortedChannels.slice(5);
  const otherCount = otherChannels.reduce((sum, item) => sum + item.count, 0);
  const totalSourcingApps = stats?.totalApplications ?? 0;
  const otherPercentage =
    totalSourcingApps > 0
      ? Math.round((otherCount / totalSourcingApps) * 100)
      : 0;
  const attributionRate = stats ? Math.round(stats.attributionRate) : 0;

  return (
    <div className="flex flex-col rounded-xl border border-border bg-card p-4 sm:p-5 text-card-foreground shadow-xs space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 pb-3 border-b border-border">
        <div className="order-1 flex items-center gap-2 min-w-0 flex-1 sm:flex-initial">
          <Radio
            className="h-4 w-4 text-muted-foreground shrink-0"
            aria-hidden="true"
          />
          <h2 className="text-sm font-bold text-foreground truncate">
            {t("dashboard.sourcingTitle", { days })}
          </h2>
          {!isLoading && totalSourcingApps > 0 && (
            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold tabular-nums bg-secondary text-secondary-foreground border border-border shrink-0">
              {totalSourcingApps}
            </span>
          )}
        </div>
        {!isLoading && stats && totalSourcingApps > 0 && (
          <div className="order-3 basis-full sm:order-2 sm:basis-auto">
            <StatusBadge tone="primary" className="tabular-nums">
              {t("dashboard.sourcingTrackedRate", { rate: attributionRate })}
            </StatusBadge>
          </div>
        )}
        <Link
          href="/source-tracking"
          title={t("common.viewAll")}
          className="order-2 ml-auto sm:order-3 text-xs font-semibold text-primary hover:underline inline-flex items-center gap-1 transition-colors shrink-0 p-1 -mr-1 sm:p-0 sm:mr-0"
        >
          <ArrowRight
            className="h-3.5 w-3.5 sm:h-3 sm:w-3"
            aria-hidden="true"
          />
          <span className="sr-only sm:not-sr-only">{t("common.viewAll")}</span>
        </Link>
      </div>

      {/* Content */}
      {isLoading ? (
        <div className="space-y-3 py-1">
          {[1, 2, 3, 4, 5].map((item) => (
            <div key={item} className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Skeleton className="h-3.5 w-28" />
                <Skeleton className="h-3.5 w-14" />
              </div>
              <Skeleton className="h-2 w-full rounded-full" />
            </div>
          ))}
        </div>
      ) : topChannels.length === 0 ? (
        <div className="flex flex-1 items-center justify-center py-8 text-xs text-muted-foreground text-center">
          {t("dashboard.sourcingEmpty", { days })}
        </div>
      ) : (
        <div className="space-y-3.5">
          {topChannels.map((item) => {
            const channelName = getChannelLabel(t, item.channel);
            const dotColor = getChannelColor(item.channel);
            const barWidth =
              item.count > 0 ? Math.min(100, Math.max(item.percentage, 3)) : 0;

            return (
              <Link
                key={item.channel}
                href={`/source-tracking?tab=attribution&source=${item.channel}`}
                className="block group space-y-1.5 rounded-lg p-1 -mx-1 hover:bg-accent/40 transition-colors"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`h-2 w-2 rounded-full shrink-0 ${dotColor}`}
                    />
                    <span className="font-semibold text-foreground group-hover:text-primary transition-colors truncate">
                      {channelName}
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5 text-muted-foreground shrink-0 tabular-nums">
                    <span>{item.percentage}%</span>
                    <span className="font-bold font-mono text-foreground min-w-[24px] text-right">
                      {item.count}
                    </span>
                  </div>
                </div>

                <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                  <div
                    className={`h-full rounded-full ${dotColor}`}
                    style={{ width: `${barWidth}%` }}
                  />
                </div>
              </Link>
            );
          })}
          {otherCount > 0 && (
            <Link
              href="/source-tracking?tab=attribution"
              className="pt-2 border-t border-border/60 flex items-center justify-between gap-2 text-xs text-muted-foreground hover:text-foreground transition-colors"
            >
              <span className="truncate">
                {t("dashboard.sourcingOtherChannels", {
                  count: otherChannels.length,
                })}
              </span>
              <div className="flex items-center gap-2.5 shrink-0 tabular-nums">
                <span>{otherPercentage}%</span>
                <span className="font-mono font-semibold min-w-[24px] text-right">
                  {otherCount}
                </span>
              </div>
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
