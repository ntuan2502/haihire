"use client";

import {
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import type {
  AiConnectionResponse,
  AiProxyMode,
  AiRouteTarget,
} from "@haihire/shared";
import { CustomSelect } from "@/components/shared";
import { useI18n } from "@/i18n";
import {
  buildProviderModelOptions,
  getAiProviderShortLabel,
  getConnectionHealthIssue,
} from "./ai-provider-ui";
import {
  ConnectionIssueBadge,
  SortableTargetRow,
} from "./ai-route-sortable-target-row";

export interface AiRouteTargetPoolProps {
  poolId: string;
  mode: AiProxyMode;
  targets: AiRouteTarget[];
  connections: AiConnectionResponse[];
  disabled?: boolean;
  onChange: (next: AiRouteTarget[]) => void;
}

export function AiRouteTargetPool({
  poolId,
  mode,
  targets,
  connections,
  disabled = false,
  onChange,
}: AiRouteTargetPoolProps) {
  const { t } = useI18n();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 200, tolerance: 5 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const selectedIds = new Set(targets.map((tgt) => tgt.connectionId));
  const availableToAdd = connections.filter((c) => !selectedIds.has(c.id));

  if (mode === "SINGLE") {
    const first = targets[0] ?? null;
    const singleOptions = [
      {
        value: "",
        label: t("settings.integrations.ai.selectConnectionPlaceholder"),
      },
      ...connections.map((c) => ({
        value: c.id,
        label: `${c.name} · ${getAiProviderShortLabel(c.provider, t)} · ${c.defaultModelId}`,
      })),
    ];
    const selectedConn = first
      ? connections.find((c) => c.id === first.connectionId)
      : null;
    const modelOptions = selectedConn
      ? [
          {
            value: "",
            label: `${t("settings.integrations.ai.useConnectionDefaultModel")} · ${selectedConn.defaultModelId}`,
          },
          ...buildProviderModelOptions(
            selectedConn.provider,
            t,
            first?.modelId,
          ),
        ]
      : [];

    return (
      <div className="space-y-3">
        <CustomSelect
          id={`${poolId}-single-conn`}
          disabled={disabled}
          value={first?.connectionId || ""}
          onChange={(val) => {
            if (disabled) return;
            if (!val) {
              onChange([]);
              return;
            }
            onChange([{ connectionId: val, modelId: null, weight: 1 }]);
          }}
          options={singleOptions}
          aria-label={t("settings.integrations.ai.selectConnectionPlaceholder")}
          className="w-full"
        />

        {selectedConn && first && (
          <div className="space-y-2">
            {getConnectionHealthIssue(selectedConn) && (
              <div className="flex items-center gap-2">
                <ConnectionIssueBadge conn={selectedConn} />
              </div>
            )}
            <CustomSelect
              id={`${poolId}-single-model`}
              searchable
              disabled={disabled}
              value={first.modelId || ""}
              onChange={(val) => {
                if (disabled) return;
                onChange([
                  {
                    ...first,
                    modelId: val ? val : null,
                  },
                ]);
              }}
              options={modelOptions}
              aria-label={t("settings.integrations.ai.modelOverrideLabel")}
              className="w-full"
            />
          </div>
        )}
      </div>
    );
  }

  const canDrag = targets.length > 1;

  const handleDragEnd = (event: DragEndEvent) => {
    if (disabled) return;
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = targets.findIndex(
      (item) => item.connectionId === String(active.id),
    );
    const newIndex = targets.findIndex(
      (item) => item.connectionId === String(over.id),
    );
    if (oldIndex === -1 || newIndex === -1) return;
    onChange(arrayMove(targets, oldIndex, newIndex));
  };

  const handleMove = (index: number, delta: -1 | 1) => {
    if (disabled) return;
    const nextIndex = index + delta;
    if (nextIndex < 0 || nextIndex >= targets.length) return;
    onChange(arrayMove(targets, index, nextIndex));
  };

  const addOptions = [
    {
      value: "",
      label: t("settings.integrations.ai.addTargetLabel"),
    },
    ...availableToAdd.map((c) => ({
      value: c.id,
      label: `${c.name} · ${getAiProviderShortLabel(c.provider, t)}`,
    })),
  ];

  return (
    <div className="space-y-2.5">
      {targets.length === 0 ? (
        <div className="min-h-9 flex items-center rounded-lg border border-dashed border-border bg-muted/20 px-3 py-1.5 text-xs text-muted-foreground italic">
          {t("settings.integrations.ai.noTargetsHint")}
        </div>
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={handleDragEnd}
        >
          <SortableContext
            items={targets.map((tgt) => tgt.connectionId)}
            strategy={verticalListSortingStrategy}
          >
            <div className="space-y-2">
              {targets.map((tgt, idx) => (
                <SortableTargetRow
                  key={`${poolId}-${tgt.connectionId}`}
                  rowKey={`${poolId}-${tgt.connectionId}`}
                  mode={mode}
                  target={tgt}
                  index={idx}
                  totalTargets={targets.length}
                  canDrag={canDrag}
                  disabled={disabled}
                  connections={connections}
                  onChange={(nextTarget) => {
                    if (disabled) return;
                    const copy = [...targets];
                    copy[idx] = nextTarget;
                    onChange(copy);
                  }}
                  onMove={(delta) => handleMove(idx, delta)}
                  onRemove={() => {
                    if (disabled) return;
                    onChange(targets.filter((_, i) => i !== idx));
                  }}
                />
              ))}
            </div>
          </SortableContext>
        </DndContext>
      )}

      {availableToAdd.length > 0 && (
        <CustomSelect
          id={`${poolId}-add-target`}
          disabled={disabled}
          value=""
          onChange={(val) => {
            if (disabled || !val) return;
            onChange([
              ...targets,
              { connectionId: val, modelId: null, weight: 1 },
            ]);
          }}
          options={addOptions}
          aria-label={t("settings.integrations.ai.addTargetLabel")}
          className="w-full"
        />
      )}
    </div>
  );
}
