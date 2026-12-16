"use client";

import { useMemo, useState, type ComponentType } from "react";
import { cn } from "cn";
import {
  ArrowRight,
  CheckCircle2,
  CircleDashed,
  Clock3,
  Compass,
} from "lucide-react";
import { AppButton, SegmentedTabs } from "@/components/shared";
import { useAuth } from "@/context/auth-context";
import { useI18n } from "@/i18n";
import { RoadmapCard } from "./roadmap-card";
import {
  getRoadmapCounts,
  ROADMAP_ITEMS,
  ROADMAP_PILLARS,
  ROADMAP_STATUS_ORDER,
  type RoadmapPillar,
  type RoadmapStatus,
} from "./roadmap-data";

type StatusFilter = "ALL" | RoadmapStatus;
type PillarFilter = "ALL" | RoadmapPillar;

const ROADMAP_PANEL_ID = "roadmap-results-panel";
const ROADMAP_TAB_ID_PREFIX = "roadmap-status-tab";
const PILLAR_OPTIONS: readonly { id: PillarFilter; labelKey: string }[] = [
  { id: "ALL", labelKey: "roadmap.allPillars" },
  ...ROADMAP_PILLARS,
];

const SECTION_META: Record<
  RoadmapStatus,
  {
    titleKey: string;
    descKey: string;
    Icon: ComponentType<{ className?: string }>;
    iconClass: string;
  }
> = {
  shipped: {
    titleKey: "roadmap.statuses.shipped",
    descKey: "roadmap.sections.shippedDesc",
    Icon: CheckCircle2,
    iconClass: "text-emerald-600 dark:text-emerald-400",
  },
  in_progress: {
    titleKey: "roadmap.statuses.inProgress",
    descKey: "roadmap.sections.inProgressDesc",
    Icon: Clock3,
    iconClass: "text-amber-600 dark:text-amber-400",
  },
  planned: {
    titleKey: "roadmap.statuses.planned",
    descKey: "roadmap.sections.plannedDesc",
    Icon: CircleDashed,
    iconClass: "text-muted-foreground",
  },
};

export function RoadmapView() {
  const { t } = useI18n();
  const { isAuthenticated, user } = useAuth();
  const [activeStatus, setActiveStatus] = useState<StatusFilter>("ALL");
  const [activePillar, setActivePillar] = useState<PillarFilter>("ALL");

  const totalCounts = useMemo(() => getRoadmapCounts(ROADMAP_ITEMS), []);

  const pillarScopedItems = useMemo(() => {
    if (activePillar === "ALL") return ROADMAP_ITEMS;
    return ROADMAP_ITEMS.filter((item) => item.pillar === activePillar);
  }, [activePillar]);

  const tabCounts = useMemo(
    () => getRoadmapCounts(pillarScopedItems),
    [pillarScopedItems],
  );

  const visibleItems = useMemo(() => {
    if (activeStatus === "ALL") return pillarScopedItems;
    return pillarScopedItems.filter((item) => item.status === activeStatus);
  }, [activeStatus, pillarScopedItems]);

  const visibleSections = useMemo(() => {
    const statusesToShow =
      activeStatus === "ALL" ? ROADMAP_STATUS_ORDER : [activeStatus];
    return statusesToShow
      .map((status) => ({
        status,
        items: visibleItems.filter((item) => item.status === status),
      }))
      .filter((section) => section.items.length > 0);
  }, [activeStatus, visibleItems]);

  const statusTabs = useMemo(
    () => [
      { id: "ALL" as const, label: t("common.all"), count: tabCounts.total },
      {
        id: "shipped" as const,
        label: t("roadmap.statuses.shipped"),
        count: tabCounts.shipped,
      },
      {
        id: "in_progress" as const,
        label: t("roadmap.statuses.inProgress"),
        count: tabCounts.inProgress,
      },
      {
        id: "planned" as const,
        label: t("roadmap.statuses.planned"),
        count: tabCounts.planned,
      },
    ],
    [t, tabCounts],
  );

  const handleResetFilters = () => {
    setActiveStatus("ALL");
    setActivePillar("ALL");
  };

  return (
    <div className="flex flex-col">
      {/* Hero Header & Live Summary Counts */}
      <section className="bg-background border-b border-border py-14 sm:py-20 px-4 sm:px-6 lg:px-8">
        <div className="max-w-5xl mx-auto text-center space-y-5">
          <p className="text-xs font-mono text-muted-foreground">
            {t("roadmap.eyebrow")}
          </p>

          <h1 className="text-3xl sm:text-5xl font-medium tracking-tight leading-[1.1] text-foreground text-balance">
            {t("roadmap.title")}
          </h1>

          <p className="text-sm sm:text-base text-muted-foreground max-w-2xl mx-auto leading-relaxed">
            {t("roadmap.subtitle")}
          </p>

          <div className="pt-4 grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 max-w-3xl mx-auto text-left">
            <div className="rounded-xl border border-border bg-card p-4">
              <div className="flex items-center justify-between text-xs text-muted-foreground mb-1">
                <span>{t("roadmap.summaryShipped")}</span>
                <CheckCircle2
                  className="h-4 w-4 text-emerald-600 dark:text-emerald-400"
                  aria-hidden="true"
                />
              </div>
              <p className="text-2xl font-semibold text-foreground tabular-nums">
                {totalCounts.shipped}
              </p>
            </div>

            <div className="rounded-xl border border-border bg-card p-4">
              <div className="flex items-center justify-between text-xs text-muted-foreground mb-1">
                <span>{t("roadmap.summaryInProgress")}</span>
                <Clock3
                  className="h-4 w-4 text-amber-600 dark:text-amber-400"
                  aria-hidden="true"
                />
              </div>
              <p className="text-2xl font-semibold text-foreground tabular-nums">
                {totalCounts.inProgress}
              </p>
            </div>

            <div className="rounded-xl border border-border bg-card p-4">
              <div className="flex items-center justify-between text-xs text-muted-foreground mb-1">
                <span>{t("roadmap.summaryPlanned")}</span>
                <CircleDashed
                  className="h-4 w-4 text-muted-foreground"
                  aria-hidden="true"
                />
              </div>
              <p className="text-2xl font-semibold text-foreground tabular-nums">
                {totalCounts.planned}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Filter Bar & Sections */}
      <section className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-12 sm:py-16 space-y-10">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-6 border-b border-border">
          <SegmentedTabs<StatusFilter>
            tabs={statusTabs}
            activeTab={activeStatus}
            onChange={setActiveStatus}
            panelId={ROADMAP_PANEL_ID}
            tabIdPrefix={ROADMAP_TAB_ID_PREFIX}
            className="flex-wrap h-auto py-1 sm:flex-nowrap sm:h-8 sm:py-0.5"
          />

          <div
            role="group"
            aria-label={t("roadmap.filterPillarAria")}
            className="flex flex-wrap items-center gap-2"
          >
            {PILLAR_OPTIONS.map((pillar) => {
              const isSelected = activePillar === pillar.id;
              return (
                <AppButton
                  key={pillar.id}
                  type="button"
                  size="xs"
                  variant={isSelected ? "default" : "outline"}
                  aria-pressed={isSelected}
                  onClick={() => setActivePillar(pillar.id)}
                  className={cn(
                    "rounded-full px-3",
                    isSelected
                      ? "border border-primary"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {t(pillar.labelKey)}
                </AppButton>
              );
            })}
          </div>
        </div>

        <div
          id={ROADMAP_PANEL_ID}
          role="tabpanel"
          tabIndex={0}
          aria-labelledby={`${ROADMAP_TAB_ID_PREFIX}-${activeStatus}`}
          className="rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          {visibleSections.length === 0 ? (
            <div className="rounded-xl border border-border bg-card p-10 text-center space-y-4">
              <div className="mx-auto w-fit rounded-full bg-muted p-3 text-muted-foreground">
                <Compass className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <h2 className="text-lg font-medium text-foreground">
                  {t("roadmap.emptyTitle")}
                </h2>
                <p className="text-sm text-muted-foreground max-w-md mx-auto">
                  {t("roadmap.emptyDesc")}
                </p>
              </div>
              <AppButton variant="outline" onClick={handleResetFilters}>
                {t("roadmap.resetFilters")}
              </AppButton>
            </div>
          ) : (
            <div className="space-y-12">
              {visibleSections.map(({ status, items }) => {
                const meta = SECTION_META[status];
                const SectionIcon = meta.Icon;
                return (
                  <section
                    key={status}
                    aria-labelledby={`roadmap-section-${status}`}
                    className="space-y-5"
                  >
                    <div className="flex flex-col gap-1.5">
                      <div className="flex items-center gap-2.5">
                        <SectionIcon
                          className={cn("h-5 w-5 shrink-0", meta.iconClass)}
                          aria-hidden="true"
                        />
                        <h2
                          id={`roadmap-section-${status}`}
                          className="text-xl sm:text-2xl font-medium text-foreground tracking-tight"
                        >
                          {t(meta.titleKey)}
                        </h2>
                        <span className="inline-flex items-center rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground tabular-nums">
                          {items.length}
                        </span>
                      </div>
                      <p className="text-sm text-muted-foreground">
                        {t(meta.descKey)}
                      </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
                      {items.map((item) => (
                        <RoadmapCard key={item.id} item={item} />
                      ))}
                    </div>
                  </section>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Bottom CTA Banner */}
      <section className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 pb-20">
        <div className="rounded-xl border border-border bg-card p-8 sm:p-12 text-center">
          <div className="max-w-2xl mx-auto flex flex-col items-center">
            <p className="text-xs font-mono text-muted-foreground mb-3">
              {t("roadmap.ctaEyebrow")}
            </p>
            <h2 className="text-2xl sm:text-3xl font-medium text-foreground tracking-tight">
              {t("roadmap.ctaTitle")}
            </h2>
            <p className="mt-3 text-sm sm:text-base text-muted-foreground leading-relaxed">
              {t("roadmap.ctaDesc")}
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              {isAuthenticated ? (
                <AppButton
                  href={
                    user?.organizationId ? "/dashboard" : "/auth/onboarding"
                  }
                  size="lg"
                  icon={ArrowRight}
                  className="rounded-lg px-6 h-11 font-medium"
                >
                  {t("landing.enterDashboard")}
                </AppButton>
              ) : (
                <AppButton
                  href="/auth/register"
                  prefetch={false}
                  size="lg"
                  icon={ArrowRight}
                  className="rounded-lg px-6 h-11 font-medium"
                >
                  {t("landing.ctaButton")}
                </AppButton>
              )}

              <AppButton
                href="/careers"
                variant="outline"
                size="lg"
                className="rounded-lg px-6 h-11 font-medium"
              >
                {t("roadmap.ctaExploreCareers")}
              </AppButton>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
