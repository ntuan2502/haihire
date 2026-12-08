"use client";

import { useId, useState } from "react";
import { useI18n } from "@/i18n";
import type { TimeSeriesPoint } from "@haihire/shared";
import { formatDayMonth } from "@/lib/utils";
import { TrendingUp } from "lucide-react";

interface LinkTrendCardProps {
  data: TimeSeriesPoint[];
}

export function LinkTrendCard({ data }: LinkTrendCardProps) {
  const { t } = useI18n();
  const gradientId = useId();
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const hasData = data.length > 0 && data.some((d) => d.count > 0);

  const height = 140;
  const width = 600;
  const paddingLeft = 36;
  const paddingRight = 16;
  const paddingTop = 14;
  const paddingBottom = 22;

  const maxVal = Math.max(1, ...data.map((d) => d.count));
  const midVal = Math.round(maxVal / 2);
  const chartWidth = width - paddingLeft - paddingRight;
  const chartHeight = height - paddingTop - paddingBottom;

  const points = data.map((d, index) => {
    const x =
      data.length === 1
        ? paddingLeft + chartWidth / 2
        : paddingLeft + (index / (data.length - 1)) * chartWidth;
    const y = paddingTop + chartHeight - (d.count / maxVal) * chartHeight;
    return { x, y, ...d };
  });

  const pathD =
    points.length > 0
      ? `M ${points[0].x} ${points[0].y} ` +
        points
          .slice(1)
          .map((p) => `L ${p.x} ${p.y}`)
          .join(" ")
      : "";

  const baselineY = paddingTop + chartHeight;
  const areaD =
    points.length > 0
      ? `${pathD} L ${points[points.length - 1].x} ${baselineY} L ${points[0].x} ${baselineY} Z`
      : "";

  const yTicks =
    maxVal > 1
      ? [
          { value: maxVal, y: paddingTop },
          { value: midVal, y: paddingTop + chartHeight / 2 },
          { value: 0, y: baselineY },
        ]
      : [
          { value: maxVal, y: paddingTop },
          { value: 0, y: baselineY },
        ];

  const activePoint =
    activeIndex !== null && points[activeIndex] ? points[activeIndex] : null;

  return (
    <div className="rounded-xl bg-card text-card-foreground border border-border shadow-2xs p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="h-7 w-7 rounded-lg bg-primary/10 flex items-center justify-center text-primary shrink-0">
            <TrendingUp className="h-4 w-4" aria-hidden="true" />
          </div>
          <h3 className="text-sm font-bold text-foreground">
            {t("sourcing.details.trendTitle")}
          </h3>
        </div>

        {activePoint && (
          <span className="inline-flex items-center gap-1.5 rounded-md bg-muted px-2 py-0.5 text-[11px] font-medium text-foreground tabular-nums">
            <span className="text-muted-foreground">
              {formatDayMonth(activePoint.date)}:
            </span>
            <span className="font-bold">{activePoint.count}</span>
          </span>
        )}
      </div>

      {!hasData ? (
        <div className="py-8 text-center text-xs text-muted-foreground">
          {t("sourcing.details.trendNoData")}
        </div>
      ) : (
        <div className="w-full space-y-1">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full h-auto max-h-40 overflow-visible select-none"
            role="img"
            aria-label={t("sourcing.details.trendTitle")}
          >
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop
                  offset="0%"
                  stopColor="var(--primary)"
                  stopOpacity="0.25"
                />
                <stop
                  offset="100%"
                  stopColor="var(--primary)"
                  stopOpacity="0.0"
                />
              </linearGradient>
            </defs>

            {yTicks.map((tick) => (
              <g key={tick.value}>
                <line
                  x1={paddingLeft}
                  y1={tick.y}
                  x2={width - paddingRight}
                  y2={tick.y}
                  stroke="currentColor"
                  strokeDasharray={tick.value === 0 ? undefined : "3 3"}
                  className={
                    tick.value === 0
                      ? "text-border stroke-[1]"
                      : "text-border/60 stroke-[1]"
                  }
                />
                <text
                  x={paddingLeft - 8}
                  y={tick.y + 3}
                  textAnchor="end"
                  className="fill-muted-foreground text-[10px] font-mono tabular-nums"
                >
                  {tick.value}
                </text>
              </g>
            ))}

            {areaD && <path d={areaD} fill={`url(#${gradientId})`} />}

            {pathD && (
              <path
                d={pathD}
                fill="none"
                stroke="var(--primary)"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}

            {points.map((p, idx) => {
              const isSelected = activeIndex === idx;
              const formattedDate = formatDayMonth(p.date);
              return (
                <g
                  key={p.date}
                  tabIndex={0}
                  role="button"
                  aria-label={`${formattedDate}: ${p.count}`}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onMouseLeave={() => setActiveIndex(null)}
                  onFocus={() => setActiveIndex(idx)}
                  onBlur={() => setActiveIndex(null)}
                  className="cursor-pointer focus:outline-none"
                >
                  <title>{`${formattedDate}: ${p.count}`}</title>
                  <circle cx={p.x} cy={p.y} r="10" fill="transparent" />
                  <circle
                    cx={p.x}
                    cy={p.y}
                    r={isSelected ? "5" : p.count > 0 ? "3.5" : "2"}
                    className={
                      p.count > 0 || isSelected
                        ? "fill-primary stroke-card stroke-2 transition-all"
                        : "fill-primary/50"
                    }
                  />
                </g>
              );
            })}
          </svg>

          {points.length > 1 && (
            <div className="flex justify-between pl-9 pr-3 text-[10px] font-medium text-muted-foreground tabular-nums">
              <span>{formatDayMonth(points[0].date)}</span>
              {points.length > 2 && (
                <span>
                  {formatDayMonth(points[Math.floor(points.length / 2)].date)}
                </span>
              )}
              <span>{formatDayMonth(points[points.length - 1].date)}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
