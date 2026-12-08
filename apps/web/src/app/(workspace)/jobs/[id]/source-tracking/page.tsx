"use client";

import { useMemo, Suspense } from "react";
import { useParams } from "next/navigation";
import { useAuth } from "@/context/auth-context";
import { useHasPermission } from "@/hooks/use-has-permission";
import { useI18n } from "@/i18n";
import { useJob, useAllJobs, useTrackingLinksQuery } from "@/hooks/use-queries";
import { useTrackingLinkActions } from "@/hooks/use-tracking-link-actions";
import { useTableParams } from "@/hooks/use-table-params";
import {
  TrackingLinksTab,
  CreateLinkModal,
  EditLinkModal,
} from "@/components/sourcing";
import {
  AppButton,
  SearchInput,
  LoadingSpinner,
  StatusState,
} from "@/components/shared";
import { Plus } from "lucide-react";

function JobTrackingPageContent() {
  const params = useParams();
  const rawJobId = params?.id;
  const jobId = Array.isArray(rawJobId) ? rawJobId[0] : (rawJobId as string);

  const { user } = useAuth();
  const { t } = useI18n();

  const canViewSourcing = useHasPermission("sourcing:view");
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
  const { data: rawJobs = [] } = useAllJobs(user?.organizationId);
  const jobsList = useMemo(
    () => rawJobs.map((j) => ({ id: j.id, title: j.title })),
    [rawJobs],
  );

  const modalJobs = useMemo(() => {
    if (!job) return jobsList;
    const exists = jobsList.some((j) => j.id === job.id);
    return exists ? jobsList : [{ id: job.id, title: job.title }, ...jobsList];
  }, [jobsList, job]);

  const { data: linksData, isLoading: linksLoading } = useTrackingLinksQuery({
    page: currentPage,
    limit: rowsPerPage,
    search: search.trim() || undefined,
    jobId,
  });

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

  return (
    <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 w-full space-y-4">
      <div className="flex items-center justify-between gap-2 sm:gap-3">
        <div className="flex-1 min-w-0 sm:max-w-sm">
          <SearchInput
            value={search}
            onChange={(val) => {
              setSearch(val);
              setCurrentPage(1);
            }}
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
        orgSlug={orgSlug}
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
