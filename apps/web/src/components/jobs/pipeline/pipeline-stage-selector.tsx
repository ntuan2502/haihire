"use client";

import { useState, type ReactNode } from "react";
import { useHorizontalScroll } from "@/hooks/use-horizontal-scroll";
import type { ApplicationStage } from "@/types";
import type { StageConfig } from "@/lib/stages";

interface PipelineStageSelectorProps {
  stages: StageConfig[];
  stageCounts: Record<string, number>;
  selectedStage: ApplicationStage;
  onSelectStage: (stage: ApplicationStage) => void;
  onDropCandidate?: (
    candidateId: string,
    fromStage: ApplicationStage,
    toStage: ApplicationStage,
  ) => void;
  extraActions?: ReactNode;
}

export function PipelineStageSelector({
  stages,
  stageCounts,
  selectedStage,
  onSelectStage,
  onDropCandidate,
  extraActions,
}: PipelineStageSelectorProps) {
  const [dragOverStage, setDragOverStage] = useState<ApplicationStage | null>(
    null,
  );
  const {
    ref: scrollRef,
    canScrollLeft,
    canScrollRight,
    updateScrollState,
  } = useHorizontalScroll<HTMLDivElement>();

  return (
    <div className="shrink-0 border-b border-border bg-card/80 backdrop-blur-xs px-4 py-1.5 sm:px-6 flex flex-wrap xl:flex-nowrap items-center justify-between gap-2 sm:gap-3 z-10">
      {/* Stage Pills */}
      <div className="relative flex-1 min-w-0">
        <div
          ref={scrollRef}
          onScroll={updateScrollState}
          className="flex items-center gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {stages.map((stage) => {
            const count = stageCounts[stage.id] || 0;
            const isSelected = selectedStage === stage.id;
            const isDragOver = dragOverStage === stage.id;
            return (
              <button
                key={stage.id}
                data-testid={`stage-pill-${stage.id}`}
                type="button"
                aria-pressed={isSelected}
                onClick={() => onSelectStage(stage.id)}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "move";
                  if (dragOverStage !== stage.id) {
                    setDragOverStage(stage.id);
                  }
                }}
                onDragLeave={() => {
                  setDragOverStage((prev) => (prev === stage.id ? null : prev));
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOverStage(null);
                  try {
                    const raw = e.dataTransfer.getData("application/json");
                    if (!raw) return;
                    const parsed = JSON.parse(raw);
                    if (parsed.id && parsed.stage && onDropCandidate) {
                      onDropCandidate(parsed.id, parsed.stage, stage.id);
                    }
                  } catch {
                    // Ignore
                  }
                }}
                className={`px-2.5 py-1 rounded-full text-xs font-semibold flex items-center gap-1.5 border transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 ${
                  isSelected
                    ? stage.activePill
                    : isDragOver
                      ? "border-primary/60 bg-accent text-accent-foreground ring-2 ring-primary/30"
                      : "border-border bg-background text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                }`}
              >
                <span className={`h-2 w-2 rounded-full ${stage.dotColor}`} />
                <span>{stage.label}</span>
                <span
                  className={`text-xs font-mono tabular-nums font-semibold ${
                    isSelected ? "opacity-100" : "opacity-75"
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
        {canScrollLeft && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 w-6 bg-gradient-to-r from-card to-transparent"
          />
        )}
        {canScrollRight && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0 w-6 bg-gradient-to-l from-card to-transparent"
          />
        )}
      </div>

      {extraActions && (
        <div className="flex items-center gap-2 shrink-0 ml-auto">
          {extraActions}
        </div>
      )}
    </div>
  );
}
