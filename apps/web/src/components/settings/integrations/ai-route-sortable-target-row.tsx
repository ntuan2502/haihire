"use client";

import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  AI_ROUTE_WEIGHT_MAX,
  AI_ROUTE_WEIGHT_MIN,
  type AiConnectionResponse,
  type AiProxyMode,
  type AiRouteTarget,
} from "@haihire/shared";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Clock,
  GripVertical,
  Trash2,
} from "lucide-react";
import { AppButton, CustomSelect } from "@/components/shared";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { useI18n } from "@/i18n";
import { cn } from "@/lib/utils";
import {
  buildProviderModelOptions,
  getAiProviderShortLabel,
  getConnectionHealthIssue,
} from "./ai-provider-ui";

export function ConnectionIssueBadge({ conn }: { conn: AiConnectionResponse }) {
  const { t } = useI18n();
  const issue = getConnectionHealthIssue(conn);
  if (!issue) return null;

  if (issue === "disabled") {
    return (
      <Badge variant="secondary" className="text-[10px] h-5 shrink-0">
        {t("settings.integrations.ai.disabledBadge")}
      </Badge>
    );
  }

  if (issue === "cooldown") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-300 shrink-0 tabular-nums">
        <Clock className="h-3 w-3" aria-hidden="true" />
        {t("settings.integrations.ai.cooldownBadge", {
          sec: conn.cooldownRemainingSec,
        })}
      </span>
    );
  }

  return (
    <span
      title={conn.lastError || undefined}
      className="inline-flex items-center gap-1 text-[10px] font-medium text-destructive shrink-0"
    >
      <AlertTriangle className="h-3 w-3" aria-hidden="true" />
      {t("settings.integrations.ai.statusError")}
    </span>
  );
}

export interface SortableTargetRowProps {
  rowKey: string;
  mode: AiProxyMode;
  target: AiRouteTarget;
  index: number;
  totalTargets: number;
  canDrag: boolean;
  disabled: boolean;
  connections: AiConnectionResponse[];
  onChange: (next: AiRouteTarget) => void;
  onMove: (delta: -1 | 1) => void;
  onRemove: () => void;
}

export function SortableTargetRow({
  rowKey,
  mode,
  target,
  index,
  totalTargets,
  canDrag,
  disabled,
  connections,
  onChange,
  onMove,
  onRemove,
}: SortableTargetRowProps) {
  const { t } = useI18n();
  const conn = connections.find((c) => c.id === target.connectionId);

  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: target.connectionId,
    disabled: disabled || !canDrag,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const modelOptions = conn
    ? [
        {
          value: "",
          label: `${t("settings.integrations.ai.useConnectionDefaultModel")} · ${conn.defaultModelId}`,
        },
        ...buildProviderModelOptions(conn.provider, t, target.modelId),
      ]
    : [];

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "rounded-lg border border-border bg-card p-2.5 space-y-2 transition-shadow",
        isDragging &&
          "opacity-75 shadow-md ring-1 ring-primary/40 z-10 relative",
      )}
    >
      {/* Top Line: Handle + Priority + Name + Short Provider + Warning + Move/Delete */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 min-w-0 flex-1">
          {canDrag && (
            <button
              type="button"
              disabled={disabled}
              aria-label={t("settings.integrations.ai.dragToReorderLabel")}
              title={t("settings.integrations.ai.dragToReorderLabel")}
              className="inline-flex h-7 w-5 shrink-0 items-center justify-center rounded text-muted-foreground hover:text-foreground hover:bg-muted/60 cursor-grab active:cursor-grabbing disabled:opacity-40 disabled:cursor-not-allowed"
              {...attributes}
              {...listeners}
            >
              <GripVertical className="h-4 w-4" aria-hidden="true" />
            </button>
          )}

          {mode === "FAILOVER" && (
            <Badge
              variant="outline"
              className="text-[10px] font-mono tabular-nums h-5 shrink-0"
            >
              #{index + 1}
            </Badge>
          )}

          <span className="text-xs font-medium text-foreground truncate">
            {conn ? conn.name : target.connectionId}
          </span>

          {conn && (
            <Badge
              variant="outline"
              className="text-[10px] font-medium h-5 shrink-0"
            >
              {getAiProviderShortLabel(conn.provider, t)}
            </Badge>
          )}

          {conn && <ConnectionIssueBadge conn={conn} />}
        </div>

        <div className="flex items-center gap-0.5 ml-auto shrink-0">
          {canDrag && (
            <>
              <AppButton
                type="button"
                variant="ghost"
                size="icon-sm"
                icon={ArrowUp}
                disabled={disabled || index === 0}
                onClick={() => onMove(-1)}
                aria-label={t("settings.integrations.ai.moveTargetUp")}
                title={t("settings.integrations.ai.moveTargetUp")}
                className="text-muted-foreground hover:text-foreground"
              />
              <AppButton
                type="button"
                variant="ghost"
                size="icon-sm"
                icon={ArrowDown}
                disabled={disabled || index >= totalTargets - 1}
                onClick={() => onMove(1)}
                aria-label={t("settings.integrations.ai.moveTargetDown")}
                title={t("settings.integrations.ai.moveTargetDown")}
                className="text-muted-foreground hover:text-foreground"
              />
            </>
          )}

          <AppButton
            type="button"
            variant="ghost"
            size="icon-sm"
            icon={Trash2}
            disabled={disabled}
            onClick={() => {
              if (!disabled) onRemove();
            }}
            aria-label={t("settings.integrations.ai.removeTargetLabel")}
            title={t("settings.integrations.ai.removeTargetLabel")}
            className="text-destructive hover:text-destructive hover:bg-destructive/10"
          />
        </div>
      </div>

      {/* Bottom Line: Model Override + Optional Weight */}
      {(conn || mode === "LOAD_BALANCE") && (
        <div
          className={cn(
            "flex flex-col sm:flex-row sm:items-center gap-2",
            canDrag && "sm:pl-7",
          )}
        >
          {conn && (
            <div className="flex-1 min-w-0">
              <CustomSelect
                id={`${rowKey}-model`}
                searchable
                disabled={disabled}
                value={target.modelId || ""}
                onChange={(val) => {
                  if (disabled) return;
                  onChange({
                    ...target,
                    modelId: val ? val : null,
                  });
                }}
                options={modelOptions}
                aria-label={t("settings.integrations.ai.modelOverrideLabel")}
                className="w-full"
              />
            </div>
          )}

          {mode === "LOAD_BALANCE" && (
            <div className="flex items-center gap-1.5 shrink-0">
              <label
                htmlFor={`${rowKey}-weight`}
                className="text-[11px] text-muted-foreground whitespace-nowrap"
              >
                {t("settings.integrations.ai.weightLabel")}
              </label>
              <Input
                id={`${rowKey}-weight`}
                type="number"
                min={AI_ROUTE_WEIGHT_MIN}
                max={AI_ROUTE_WEIGHT_MAX}
                disabled={disabled}
                value={target.weight}
                onChange={(e) => {
                  if (disabled) return;
                  const parsed = Number.parseInt(e.target.value, 10);
                  onChange({
                    ...target,
                    weight: Number.isFinite(parsed)
                      ? Math.max(
                          AI_ROUTE_WEIGHT_MIN,
                          Math.min(AI_ROUTE_WEIGHT_MAX, parsed),
                        )
                      : AI_ROUTE_WEIGHT_MIN,
                  });
                }}
                className="h-9 w-16 text-center tabular-nums"
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
