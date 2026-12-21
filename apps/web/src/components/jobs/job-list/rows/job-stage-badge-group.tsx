"use client";

import { useRouter } from "next/navigation";
import { useI18n } from "@/i18n";
import { usePipelineStages } from "@/lib/stages";
import { cn } from "@/lib/utils";
import type { JobStageCounts } from "../types";

export interface JobStageBadgeGroupProps {
  jobId: string;
  counts: JobStageCounts;
}

export function JobStageBadgeGroup({ jobId, counts }: JobStageBadgeGroupProps) {
  const router = useRouter();
  const { t } = useI18n();
  const pipelineStages = usePipelineStages();
  const totalPipeline = counts.total;

  if (totalPipeline === 0) {
    return (
      <span className="text-xs text-muted-foreground">
        {t("jobs.noApplicationsInJob")}
      </span>
    );
  }

  const nonZeroStages = pipelineStages.filter(
    (stage) => (counts.byStage[stage.id] || 0) > 0,
  );

  return (
    <div className="w-full max-w-xl space-y-1.5">
      {/* Row 1: Stacked Progress Bar + Total Count */}
      <div className="flex items-center gap-2.5">
        <div className="h-2 flex-1 rounded-full bg-muted flex overflow-hidden">
          {pipelineStages.map((stage) => {
            const count = counts.byStage[stage.id] || 0;
            const pct = totalPipeline > 0 ? (count / totalPipeline) * 100 : 0;
            if (pct <= 0) return null;
            return (
              <div
                key={stage.id}
                style={{ width: `${pct}%` }}
                className={`${stage.barColor} h-full transition-all`}
                title={`${stage.label}: ${count}`}
              />
            );
          })}
        </div>
        <span className="text-xs font-mono font-semibold text-foreground tabular-nums shrink-0">
          {t("dashboard.pipelineApplicationsCount", { count: totalPipeline })}
        </span>
      </div>

      {/* Row 2: Compact Non-Zero Stage Dots */}
      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
        {nonZeroStages.map((stage) => {
          const count = counts.byStage[stage.id] || 0;

          return (
            <button
              type="button"
              key={stage.id}
              onClick={(e) => {
                e.stopPropagation();
                router.push(`/jobs/${jobId}/pipeline?stage=${stage.id}`);
              }}
              className="inline-flex items-center gap-1 rounded px-1 py-0.5 text-xs transition-colors cursor-pointer hover:bg-accent/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              title={`${stage.label}: ${count}`}
              aria-label={`${stage.label}: ${count}`}
            >
              <span
                className={cn(
                  "h-1.5 w-1.5 rounded-full shrink-0",
                  stage.dotColor,
                )}
                aria-hidden="true"
              />
              <span className="text-muted-foreground">{stage.label}</span>
              <span className="font-mono font-semibold tabular-nums text-foreground shrink-0">
                {count}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
