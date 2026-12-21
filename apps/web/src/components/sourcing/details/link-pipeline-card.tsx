"use client";

import { useI18n } from "@/i18n";
import type { PipelineStageBreakdown } from "@haihire/shared";
import { useStageInfo } from "@/lib/stages";
import type { ApplicationStage } from "@/types";
import { GitCommit } from "lucide-react";
import { SectionCard } from "@/components/shared";

interface LinkPipelineCardProps {
  breakdown: PipelineStageBreakdown[];
  totalApplications: number;
}

function PipelineStageRow({ item }: { item: PipelineStageBreakdown }) {
  // Normalize stage string if it's "NEW" to "APPLIED"
  const normalizedStage = (
    item.stage === "NEW" ? "APPLIED" : item.stage
  ) as ApplicationStage;
  const stageInfo = useStageInfo(normalizedStage);

  return (
    <div className="space-y-1.5 py-1">
      <div className="flex items-center justify-between text-xs">
        <div className="flex items-center gap-2">
          <span className={`h-2 w-2 rounded-full ${stageInfo.dotColor}`} />
          <span className="font-semibold text-foreground">
            {stageInfo.label}
          </span>
        </div>
        <div className="flex items-center gap-3 tabular-nums">
          <span className="text-muted-foreground font-medium">
            {item.percentage}%
          </span>
          <span className="font-bold text-foreground min-w-6 text-right">
            {item.count}
          </span>
        </div>
      </div>

      {/* Progress Track */}
      <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
        <div
          className={`h-full rounded-full transition-[width] duration-500 ${
            item.count > 0 ? stageInfo.barColor : "bg-transparent"
          }`}
          style={{ width: `${Math.min(100, Math.max(0, item.percentage))}%` }}
        />
      </div>
    </div>
  );
}

export function LinkPipelineCard({
  breakdown,
  totalApplications,
}: LinkPipelineCardProps) {
  const { t } = useI18n();

  return (
    <SectionCard
      icon={GitCommit}
      title={t("sourcing.details.pipelineTitle")}
      padding="sm"
      className="sm:p-5"
      actions={
        <span className="text-xs font-semibold text-muted-foreground">
          {t("sourcing.details.pipelineTotal", { count: totalApplications })}
        </span>
      }
    >
      {/* Stage list */}
      <div className="space-y-2.5 divide-y divide-border">
        {breakdown.map((item) => (
          <PipelineStageRow key={item.stage} item={item} />
        ))}
      </div>
    </SectionCard>
  );
}
