"use client";

import { Suspense, useMemo } from "react";
import { useAuth } from "@/context/auth-context";
import { useI18n } from "@/i18n";
import {
  useAllJobs,
  useSourcingStatsQuery,
  useTrackingLinksQuery,
  useAttributionLogQuery,
} from "@/hooks/use-queries";
import { useTrackingLinkActions } from "@/hooks/use-tracking-link-actions";
import { useTableParams } from "@/hooks/use-table-params";
import {
  SourcingStatsCards,
  OverviewTab,
  TrackingLinksTab,
  AttributionLogTab,
  CreateLinkModal,
  EditLinkModal,
  TimeRangeSelect,
  getChannelLabel,
} from "@/components/sourcing";
import {
  AppButton,
  SegmentedTabs,
  type TabItem,
  CustomSelect,
  SearchInput,
  LoadingSpinner,
  PageHeader,
  StatusState,
} from "@/components/shared";
import { Plus } from "lucide-react";
import { SourcingChannel, type TimeRangeFilter } from "@haihire/shared";
import {
  useHasPermission,
  usePermissionState,
} from "@/hooks/use-has-permission";

type TabKey = "overview" | "links" | "attribution";

function SourceTrackingContent() {
  const { user } = useAuth();
  const { t } = useI18n();

  const { allowed: canViewSourcing, isLoading: permLoading } =
    usePermissionState("sourcing:view");
  const canViewJobs = useHasPermission("job:view");
  const canCreateLink = useHasPermission("sourcing:create");
  const canUpdateLink = useHasPermission("sourcing:update");
  const canDeleteLink = useHasPermission("sourcing:delete");

  const {
    page: currentPage,
    limit: rowsPerPage,
    search,
    setSearch,
    setPage: setCurrentPage,
    setLimit: setRowsPerPage,
    getParam,
    setParams,
  } = useTableParams();

  const rawTab = getParam("tab", "overview");
  const activeTab: TabKey =
    rawTab === "links" || rawTab === "attribution" ? rawTab : "overview";

  const rawTime = getParam("timeRange", "30d");
  const timeRange: TimeRangeFilter =
    rawTime === "7d" || rawTime === "90d" || rawTime === "all"
      ? rawTime
      : "30d";

  const rawJobId = getParam("jobId", "");
  const selectedJobId = rawJobId && rawJobId !== "ALL" ? rawJobId : undefined;

  const rawSource = getParam("source", "");
  const selectedSource: SourcingChannel | undefined = (
    Object.values(SourcingChannel) as string[]
  ).includes(rawSource)
    ? (rawSource as SourcingChannel)
    : undefined;

  const {
    orgSlug,
    isCreateModalOpen,
    setIsCreateModalOpen,
    editingLink,
    setEditingLink,
    handleToggleStatus,
    handleDeleteLink,
  } = useTrackingLinkActions();

  const { data: rawJobs = [] } = useAllJobs(user?.organizationId, {
    enabled: canViewSourcing && canViewJobs,
  });
  const jobsList = useMemo(
    () => rawJobs.map((j) => ({ id: j.id, title: j.title })),
    [rawJobs],
  );

  const { data: stats, isLoading: statsLoading } = useSourcingStatsQuery(
    {
      timeRange,
      jobId: selectedJobId,
    },
    { enabled: canViewSourcing },
  );

  const { data: linksData, isLoading: linksLoading } = useTrackingLinksQuery(
    {
      page: activeTab === "links" ? currentPage : 1,
      limit: rowsPerPage,
      search: activeTab === "links" ? search.trim() || undefined : undefined,
      jobId: selectedJobId,
    },
    { enabled: canViewSourcing && activeTab === "links" },
  );

  const { data: attributionData, isLoading: attributionLoading } =
    useAttributionLogQuery(
      {
        page: activeTab === "attribution" ? currentPage : 1,
        limit: rowsPerPage,
        search:
          activeTab === "attribution" ? search.trim() || undefined : undefined,
        jobId: selectedJobId,
        source: selectedSource,
        timeRange,
      },
      { enabled: canViewSourcing && activeTab === "attribution" },
    );

  const hasLinksCount = linksData !== undefined || stats !== undefined;
  const hasAttributionCount =
    attributionData !== undefined || stats !== undefined;
  const linksCount = linksData?.total ?? stats?.totalLinksCount ?? 0;
  const attributionCount = attributionData?.total ?? stats?.trackedCount ?? 0;

  const tabItems: TabItem<TabKey>[] = useMemo(
    () => [
      { id: "overview", label: t("sourcing.tabs.overview") },
      {
        id: "links",
        label: t("sourcing.tabs.trackingLinks"),
        count: hasLinksCount ? linksCount : undefined,
      },
      {
        id: "attribution",
        label: t("sourcing.tabs.attributionLog"),
        count: hasAttributionCount ? attributionCount : undefined,
      },
    ],
    [t, hasLinksCount, linksCount, hasAttributionCount, attributionCount],
  );

  if (permLoading) {
    return <LoadingSpinner />;
  }

  if (!canViewSourcing) {
    return (
      <div className="flex-1 flex flex-col">
        <StatusState
          status="403"
          variant="page"
          actionLabel={t("common.dashboard")}
          actionHref="/dashboard"
        />
      </div>
    );
  }

  return (
    <div className="flex-1 w-full p-4 sm:p-6 space-y-4">
      <PageHeader
        title={t("sourcing.title")}
        badge={hasLinksCount ? linksCount : undefined}
        actions={
          canCreateLink ? (
            <AppButton
              type="button"
              icon={Plus}
              responsiveIconOnly
              onClick={() => setIsCreateModalOpen(true)}
              className="shrink-0"
            >
              {t("sourcing.newLink")}
            </AppButton>
          ) : undefined
        }
      />

      <div
        className={
          activeTab === "attribution"
            ? "flex flex-col 2xl:flex-row 2xl:items-center justify-between gap-3"
            : "flex flex-col xl:flex-row xl:items-center justify-between gap-3"
        }
      >
        <SegmentedTabs
          wrap
          tabs={tabItems}
          activeTab={activeTab}
          onChange={(newTab) => {
            if (newTab === activeTab) return;
            if (search) setSearch("");
            setParams({
              tab: newTab === "overview" ? null : newTab,
              source:
                newTab === "attribution" ? (selectedSource ?? null) : null,
              page: 1,
            });
          }}
        />

        <div
          className={
            activeTab === "attribution"
              ? "flex items-center gap-2 sm:gap-2.5 flex-wrap xl:flex-nowrap w-full 2xl:w-auto"
              : "flex items-center gap-2 sm:gap-2.5 flex-wrap w-full xl:w-auto"
          }
        >
          {activeTab !== "overview" && (
            <div
              className={
                activeTab === "attribution"
                  ? "w-full sm:flex-1 sm:min-w-[180px] 2xl:flex-initial 2xl:w-64"
                  : "w-full sm:w-64 md:w-72 sm:flex-initial"
              }
            >
              <SearchInput
                placeholder={
                  activeTab === "links"
                    ? t("sourcing.links.searchPlaceholder")
                    : t("sourcing.attribution.searchPlaceholder")
                }
                aria-label={
                  activeTab === "links"
                    ? t("sourcing.links.searchPlaceholder")
                    : t("sourcing.attribution.searchPlaceholder")
                }
                value={search}
                onChange={(val) => {
                  setSearch(val);
                  setCurrentPage(1);
                }}
              />
            </div>
          )}

          <CustomSelect
            id="sourcing-job-filter"
            size="sm"
            aria-label={t("sourcing.allJobs")}
            value={selectedJobId || "ALL"}
            onChange={(val) => {
              setParams({ jobId: val === "ALL" ? null : val, page: 1 });
            }}
            options={[
              { value: "ALL", label: t("sourcing.allJobs") },
              ...jobsList.map((j) => ({ value: j.id, label: j.title })),
            ]}
            placeholder={t("sourcing.allJobs")}
            className="flex-1 min-w-[140px] sm:flex-initial sm:w-44 shrink-0"
            triggerClassName="w-full font-medium bg-background"
          />

          {activeTab === "attribution" && (
            <CustomSelect
              id="sourcing-source-filter"
              size="sm"
              aria-label={t("sourcing.allSources")}
              value={selectedSource || "ALL"}
              onChange={(val) => {
                setParams({ source: val === "ALL" ? null : val, page: 1 });
              }}
              options={[
                { value: "ALL", label: t("sourcing.allSources") },
                ...Object.values(SourcingChannel).map((channel) => ({
                  value: channel,
                  label: getChannelLabel(t, channel),
                })),
              ]}
              placeholder={t("sourcing.allSources")}
              className="flex-1 min-w-[140px] sm:flex-initial sm:w-40 shrink-0"
              triggerClassName="w-full font-medium bg-background"
            />
          )}

          {activeTab !== "links" && (
            <TimeRangeSelect
              value={timeRange}
              onChange={(val) => {
                setParams({
                  timeRange: val === "30d" ? null : val,
                  page: 1,
                });
              }}
              className="flex-1 min-w-[120px] sm:flex-initial sm:w-32 shrink-0"
            />
          )}
        </div>
      </div>

      {activeTab === "overview" && (
        <div className="space-y-4 animate-in fade-in duration-200">
          {statsLoading && !stats ? (
            <LoadingSpinner />
          ) : (
            <>
              <SourcingStatsCards stats={stats} isLoading={statsLoading} />
              <OverviewTab
                stats={stats}
                isLoading={statsLoading}
                onNavigateToLinks={() => setParams({ tab: "links", page: 1 })}
                onNavigateToAttribution={() =>
                  setParams({ tab: "attribution", page: 1 })
                }
              />
            </>
          )}
        </div>
      )}

      {activeTab === "links" && (
        <div className="animate-in fade-in duration-200">
          <TrackingLinksTab
            data={linksData}
            isLoading={linksLoading}
            page={currentPage}
            pageSize={rowsPerPage}
            onPageChange={(p) => setCurrentPage(p)}
            onPageSizeChange={(newSize) => setRowsPerPage(newSize)}
            orgSlug={orgSlug}
            onToggleStatus={canUpdateLink ? handleToggleStatus : undefined}
            onDeleteLink={canDeleteLink ? handleDeleteLink : undefined}
            onEditLink={
              canUpdateLink ? (link) => setEditingLink(link) : undefined
            }
          />
        </div>
      )}

      {activeTab === "attribution" && (
        <div className="animate-in fade-in duration-200">
          <AttributionLogTab
            data={attributionData}
            isLoading={attributionLoading}
            page={currentPage}
            pageSize={rowsPerPage}
            onPageChange={(p) => setCurrentPage(p)}
            onPageSizeChange={(newSize) => setRowsPerPage(newSize)}
          />
        </div>
      )}

      <CreateLinkModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        jobs={jobsList}
      />

      {editingLink && (
        <EditLinkModal
          isOpen={Boolean(editingLink)}
          onClose={() => setEditingLink(null)}
          link={editingLink}
          jobs={jobsList}
        />
      )}
    </div>
  );
}

export default function SourceTrackingPage() {
  return (
    <Suspense fallback={<LoadingSpinner />}>
      <SourceTrackingContent />
    </Suspense>
  );
}
