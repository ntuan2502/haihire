"use client";

import { useI18n } from "@/i18n";
import { useIsBelowLg } from "@/hooks/use-below-lg";
import { useIsMobile } from "@/hooks/use-mobile";
import type { ConversionBySourceItem } from "@haihire/shared";
import { getChannelColor } from "../channel-badge";
import { getChannelLabel } from "../sourcing-utils";
import { TrendingUp } from "lucide-react";
import { SectionCard } from "@/components/shared";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface ConversionBySourceProps {
  data: ConversionBySourceItem[];
}

export function ConversionBySource({ data }: ConversionBySourceProps) {
  const { t } = useI18n();
  const isMobile = useIsMobile();
  const isBelowLg = useIsBelowLg();
  const useCardLayout = isMobile || isBelowLg;

  return (
    <SectionCard
      icon={TrendingUp}
      title={t("sourcing.overview.conversionBySource")}
    >
      {data.length === 0 ? (
        <div className="py-8 text-center text-xs text-muted-foreground">
          {t("sourcing.overview.noConversionData")}
        </div>
      ) : useCardLayout ? (
        <div className="divide-y divide-border">
          {data.map((item) => {
            const channelName = getChannelLabel(t, item.source);
            const dotColor = getChannelColor(item.source);
            const stageStats = [
              {
                key: "new",
                label: t("pipeline.stages.applied"),
                value: item.new,
              },
              {
                key: "screening",
                label: t("pipeline.stages.screening"),
                value: item.screening,
              },
              {
                key: "interview",
                label: t("pipeline.stages.interview"),
                value: item.interview,
              },
              {
                key: "offer",
                label: t("pipeline.stages.offer"),
                value: item.offer,
              },
              {
                key: "hired",
                label: t("pipeline.stages.hired"),
                value: item.hired,
              },
            ];

            return (
              <div
                key={item.source}
                className="py-3 first:pt-0 last:pb-0 space-y-2"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`h-2 w-2 rounded-full shrink-0 ${dotColor}`}
                    />
                    <span className="font-semibold text-foreground truncate">
                      {channelName}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0 tabular-nums">
                    <span className="text-muted-foreground">
                      {t("sourcing.overview.hireRate")}
                    </span>
                    <span
                      className={`font-bold ${
                        item.hireRate > 0
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-muted-foreground"
                      }`}
                    >
                      {item.hireRate}%
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-5 gap-1.5 rounded-lg bg-muted/40 px-2.5 py-2 text-center">
                  {stageStats.map((stage) => (
                    <div key={stage.key} className="min-w-0 space-y-0.5">
                      <p
                        title={stage.label}
                        className="text-xs text-muted-foreground truncate"
                      >
                        {stage.label}
                      </p>
                      <p
                        className={`text-xs tabular-nums ${
                          stage.key === "hired"
                            ? "font-bold text-foreground"
                            : "font-semibold text-foreground"
                        }`}
                      >
                        {stage.value}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <Table className="text-xs">
          <TableHeader className="bg-transparent">
            <TableRow>
              <TableHead className="pt-0 pb-3 pl-0 pr-1.5 2xl:pr-4">
                {t("sourcing.links.source")}
              </TableHead>
              <TableHead className="pt-0 pb-3 px-1 2xl:px-3 text-center whitespace-nowrap">
                {t("pipeline.stages.applied")}
              </TableHead>
              <TableHead className="pt-0 pb-3 px-1 2xl:px-3 text-center whitespace-nowrap">
                {t("pipeline.stages.screening")}
              </TableHead>
              <TableHead className="pt-0 pb-3 px-1 2xl:px-3 text-center whitespace-nowrap">
                {t("pipeline.stages.interview")}
              </TableHead>
              <TableHead className="pt-0 pb-3 px-1 2xl:px-3 text-center whitespace-nowrap">
                {t("pipeline.stages.offer")}
              </TableHead>
              <TableHead className="pt-0 pb-3 px-1 2xl:px-3 text-center whitespace-nowrap">
                {t("pipeline.stages.hired")}
              </TableHead>
              <TableHead className="pt-0 pb-3 pl-1 2xl:pl-3 pr-0 text-right whitespace-nowrap">
                {t("sourcing.overview.hireRate")}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className="font-medium">
            {data.map((item) => {
              const channelName = getChannelLabel(t, item.source);
              const dotColor = getChannelColor(item.source);

              return (
                <TableRow key={item.source}>
                  <TableCell className="py-3 pl-0 pr-1.5 2xl:pr-4 whitespace-nowrap">
                    <div className="flex items-center gap-1.5 2xl:gap-2 min-w-0">
                      <span
                        className={`h-2 w-2 rounded-full shrink-0 ${dotColor}`}
                      />
                      <span
                        title={channelName}
                        className="font-semibold text-foreground max-w-[78px] 2xl:max-w-none truncate"
                      >
                        {channelName}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell className="py-3 px-1 2xl:px-3 text-center text-muted-foreground tabular-nums whitespace-nowrap">
                    {item.new}
                  </TableCell>
                  <TableCell className="py-3 px-1 2xl:px-3 text-center text-muted-foreground tabular-nums whitespace-nowrap">
                    {item.screening}
                  </TableCell>
                  <TableCell className="py-3 px-1 2xl:px-3 text-center text-muted-foreground tabular-nums whitespace-nowrap">
                    {item.interview}
                  </TableCell>
                  <TableCell className="py-3 px-1 2xl:px-3 text-center text-muted-foreground tabular-nums whitespace-nowrap">
                    {item.offer}
                  </TableCell>
                  <TableCell className="py-3 px-1 2xl:px-3 text-center font-bold text-foreground tabular-nums whitespace-nowrap">
                    {item.hired}
                  </TableCell>
                  <TableCell className="py-3 pl-1 2xl:pl-3 pr-0 text-right tabular-nums whitespace-nowrap">
                    <span
                      className={`inline-block font-bold text-xs ${
                        item.hireRate > 0
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-muted-foreground"
                      }`}
                    >
                      {item.hireRate}%
                    </span>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
    </SectionCard>
  );
}
