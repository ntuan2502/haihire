"use client";

import type { ComponentType } from "react";
import { cn } from "cn";
import {
  Activity,
  BarChart3,
  Briefcase,
  CalendarCheck,
  CalendarSync,
  CheckCircle2,
  CircleDashed,
  Clock3,
  Cpu,
  FileSignature,
  Globe2,
  History,
  Inbox,
  Kanban,
  Mail,
  Scale,
  ShieldCheck,
  Sparkles,
  UploadCloud,
  UserCheck,
} from "lucide-react";
import { useI18n } from "@/i18n";
import {
  ROADMAP_PILLARS,
  type RoadmapIconName,
  type RoadmapItem,
  type RoadmapStatus,
} from "./roadmap-data";

const ITEM_ICONS: Record<
  RoadmapIconName,
  ComponentType<{ className?: string }>
> = {
  shield_check: ShieldCheck,
  briefcase: Briefcase,
  kanban: Kanban,
  cpu: Cpu,
  calendar_check: CalendarCheck,
  upload_cloud: UploadCloud,
  mail: Mail,
  history: History,
  scale: Scale,
  user_check: UserCheck,
  globe: Globe2,
  calendar_sync: CalendarSync,
  file_signature: FileSignature,
  bar_chart: BarChart3,
  inbox: Inbox,
  sparkles: Sparkles,
  activity: Activity,
};

const STATUS_BADGE_STYLES: Record<
  RoadmapStatus,
  {
    badgeClass: string;
    labelKey: string;
    Icon: ComponentType<{ className?: string }>;
  }
> = {
  shipped: {
    badgeClass:
      "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
    labelKey: "roadmap.statuses.shipped",
    Icon: CheckCircle2,
  },
  in_progress: {
    badgeClass:
      "border-amber-500/25 bg-amber-500/10 text-amber-700 dark:text-amber-400",
    labelKey: "roadmap.statuses.inProgress",
    Icon: Clock3,
  },
  planned: {
    badgeClass: "border-border bg-secondary text-secondary-foreground",
    labelKey: "roadmap.statuses.planned",
    Icon: CircleDashed,
  },
};

const PILLAR_LABEL_MAP = new Map(
  ROADMAP_PILLARS.map((pillar) => [pillar.id, pillar.labelKey]),
);

export interface RoadmapCardProps {
  item: RoadmapItem;
}

export function RoadmapCard({ item }: RoadmapCardProps) {
  const { t } = useI18n();
  const ItemIcon = ITEM_ICONS[item.icon];
  const statusMeta = STATUS_BADGE_STYLES[item.status];
  const StatusIcon = statusMeta.Icon;
  const pillarLabelKey =
    PILLAR_LABEL_MAP.get(item.pillar) ?? "roadmap.pillars.coreAts";

  return (
    <article className="flex flex-col justify-between rounded-xl border border-border bg-card p-5 sm:p-6 text-card-foreground hover:border-foreground/20 transition-colors">
      <div>
        <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
          <div className="p-2 rounded-lg bg-secondary text-foreground border border-border shrink-0">
            <ItemIcon className="h-4 w-4 stroke-[1.75]" aria-hidden="true" />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-mono text-muted-foreground">
              {t(item.tagKey)}
            </span>
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium",
                statusMeta.badgeClass,
              )}
            >
              <StatusIcon className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>{t(statusMeta.labelKey)}</span>
            </span>
          </div>
        </div>

        <h3 className="text-base sm:text-lg font-medium text-foreground leading-snug mb-2">
          {t(item.titleKey)}
        </h3>

        <p className="text-sm text-muted-foreground leading-relaxed font-normal">
          {t(item.descriptionKey)}
        </p>
      </div>

      <div className="mt-5 pt-3.5 border-t border-border/70 flex items-center justify-between gap-2">
        <span className="inline-flex items-center rounded-md bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
          {t(pillarLabelKey)}
        </span>
      </div>
    </article>
  );
}
