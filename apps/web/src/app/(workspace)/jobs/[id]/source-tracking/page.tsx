"use client";

import { useMemo, Suspense } from "react";
import { useParams } from "next/navigation";
import { useCopyToClipboard } from "@/hooks/use-copy-to-clipboard";
import {
  useHasPermission,
  usePermissionState,
} from "@/hooks/use-has-permission";
import { useI18n } from "@/i18n";
import { useJob, useTrackingLinksQuery } from "@/hooks/use-queries";
import { useTrackingLinkActions } from "@/hooks/use-tracking-link-actions";
import { useTableParams } from "@/hooks/use-table-params";
import { buildCareerJobPath } from "@/lib/jobs";
import { toast } from "@/lib/toast";
import {
  TrackingLinksTab,
  CreateLinkModal,
  EditLinkModal,
} from "@/components/sourcing";
import {
  AppButton,
  LoadingSpinner,
  MetricCard,
  SearchInput,
  StatusState,
} from "@/components/shared";
import {
  Check,
  Copy,
  ExternalLink,
  FileText,
  Link2,
  MousePointerClick,
  Plus,
  TrendingUp,
} from "lucide-react";

function JobTrackingPageContent() {
  const params = useParams();
  const rawJobId = params?.id;
  const jobId = Array.isArray(rawJobId) ? rawJobId[0] : (rawJobId as string);

  const { t } = useI18n();
  const { copied, copy } = useCopyToClipboard({ resetDelayMs: 1800 });

  const { allowed: canViewSourcing, isLoading: viewPermLoading } =
    usePermissionState("sourcing:view");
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
  } = useTableParams();

  const {
    orgSlug,
    isCreateModalOpen,
    setIsCreateModalOpen,
    editingLink,
    setEditingLink,
    handleToggleStatus,
    handleDeleteLink,
  } = useTrackingLinkActions();

  const { data: job, isLoading: jobLoading } = useJob(jobId);

  const modalJobs = useMemo(
    () => (job ? [{ id: job.id, title: job.title }] : []),
    [job],
  );

  const { data: linksData, isLoading: linksLoading } = useTrackingLinksQuery(
    {
      page: currentPage,
      limit: rowsPerPage,
      search: search.trim() || undefined,
      jobId,
    },
    { enabled: canViewSourcing },
  );

  const linkMetrics = useMemo(() => {
    const items = linksData?.data ?? [];
    const activeLinksCount = items.filter((l) => l.isActive).length;
    const totalClicks = items.reduce((s, l) => s + (l.clicksCount ?? 0), 0);
    const totalApps = items.reduce((s, l) => s + (l.applicationsCount ?? 0), 0);
    const overallCvr =
      totalClicks > 0
        ? Number(((totalApps / totalClicks) * 100).toFixed(1))
        : 0;
    return {
      activeLinksCount,
      totalClicks,
      totalApps,
      overallCvr,
    };
  }, [linksData?.data]);

  if (viewPermLoading) {
    return <LoadingSpinner />;
  }

  if (!canViewSourcing) {
    return (
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10">
        <StatusState
          status="403"
          variant="card"
          actionLabel={t("common.dashboard")}
          actionHref="/dashboard"
          className="w-full max-w-lg"
        />
      </div>
    );
  }

  if (jobLoading || (linksLoading && !linksData)) {
    return <LoadingSpinner />;
  }

  if (!job) return null;

  const resolvedOrgSlug = job.organization?.slug || orgSlug;
  const publicJobPath = resolvedOrgSlug
    ? buildCareerJobPath(resolvedOrgSlug, job)
    : "";

  const handleCopyDirectLink = async () => {
    if (!publicJobPath) return;
    const url =
      typeof window !== "undefined"
        ? `${window.location.origin}${publicJobPath}`
        : publicJobPath;
    const ok = await copy(url);
    if (ok) {
      toast.success(t("jobs.linkCopiedToast"));
    }
  };

  return (
    <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 w-full space-y-4">
      {/* 4 Compact Job-Scoped Link KPIs */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
        <MetricCard
          variant="compact"
          icon={Link2}
          color="blue"
          label={t("sourcing.stats.activeLinks")}
          value={linkMetrics.activeLinksCount}
        />
        <MetricCard
          variant="compact"
          icon={MousePointerClick}
          color="indigo"
          label={t("sourcing.links.clicks")}
          value={linkMetrics.totalClicks}
        />
        <MetricCard
          variant="compact"
          icon={FileText}
          color="slate"
          label={t("sourcing.links.apps")}
          value={linkMetrics.totalApps}
        />
        <MetricCard
          variant="compact"
          icon={TrendingUp}
          color="emerald"
          label={t("sourcing.links.cvr")}
          value={`${linkMetrics.overallCvr}%`}
        />
      </div>

      {/* Direct Career Application Link Quick-Copy Banner */}
      {publicJobPath && (
        <div className="rounded-xl border border-border bg-card text-card-foreground px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="min-w-0 space-y-0.5">
            <p className="text-xs font-semibold text-foreground">
              {t("jobs.directApplyLinkLabel")}
            </p>
            <p className="text-xs text-muted-foreground">
              {t("jobs.directApplyLinkDesc")}
            </p>
            <p className="text-xs font-mono text-muted-foreground truncate pt-0.5">
              {publicJobPath}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <AppButton
              type="button"
              variant="outline"
              icon={copied ? Check : Copy}
              onClick={() => {
                void handleCopyDirectLink();
              }}
            >
              {copied ? t("common.copied") : t("sourcing.links.copyLink")}
            </AppButton>
            <AppButton
              href={publicJobPath}
              target="_blank"
              rel="noopener noreferrer"
              prefetch={false}
              variant="ghost"
              size="icon"
              icon={ExternalLink}
              title={t("jobs.viewPublicPage")}
              aria-label={`${t("jobs.viewPublicPage")}: ${job.title}`}
              className="text-muted-foreground hover:text-foreground"
            />
          </div>
        </div>
      )}

      <div className="flex items-center justify-between gap-2 sm:gap-3">
        <div className="flex-1 min-w-0 sm:max-w-sm">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder={t("sourcing.links.searchPlaceholder")}
            aria-label={t("sourcing.links.searchPlaceholder")}
          />
        </div>

        {canCreateLink && (
          <AppButton
            type="button"
            icon={Plus}
            responsiveIconOnly
            onClick={() => setIsCreateModalOpen(true)}
            className="shrink-0"
          >
            {t("sourcing.newLink")}
          </AppButton>
        )}
      </div>

      <TrackingLinksTab
        data={linksData}
        isLoading={linksLoading}
        page={currentPage}
        pageSize={rowsPerPage}
        onPageChange={(p) => setCurrentPage(p)}
        onPageSizeChange={(newSize) => setRowsPerPage(newSize)}
        orgSlug={resolvedOrgSlug}
        hideJobColumn
        onToggleStatus={canUpdateLink ? handleToggleStatus : undefined}
        onDeleteLink={canDeleteLink ? handleDeleteLink : undefined}
        onEditLink={canUpdateLink ? (link) => setEditingLink(link) : undefined}
      />

      <CreateLinkModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        jobs={modalJobs}
        defaultJobId={job.id}
        lockJob={true}
      />

      {editingLink && (
        <EditLinkModal
          isOpen={Boolean(editingLink)}
          onClose={() => setEditingLink(null)}
          link={editingLink}
          jobs={modalJobs}
          defaultJobId={job.id}
          lockJob={true}
        />
      )}
    </div>
  );
}

export default function JobTrackingPage() {
  return (
    <Suspense fallback={<LoadingSpinner />}>
      <JobTrackingPageContent />
    </Suspense>
  );
}
