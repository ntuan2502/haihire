"use client";

import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  User,
} from "lucide-react";
import { AppButton } from "@/components/shared";
import { getApplicationFormEntriesCount } from "@/components/applications/application-form-card";
import {
  ApplicationStageBar,
  ApplicationDetailHeader,
  ApplicationDetailTabs,
  ApplicationDetailTabContent,
} from "@/components/applications/detail";
import type {
  Application,
  ApplicationStage,
  CandidateDocument,
  Interview,
  Job,
} from "@/types";
import type { StageConfig } from "@/lib/stages";
import type { ScheduledInterviewInfo } from "@/lib/interviews";
import { formatDate, getCandidateDisplayName } from "@/lib/utils";
import { getJobTypeLabel } from "@/lib/jobs";
import { useHasPermission } from "@/hooks/use-has-permission";
import { useApplicationNotes } from "@/hooks/use-queries";
import { useI18n } from "@/i18n";
import { useLocalization } from "@/components/providers";

interface PipelineCandidateDetailProps {
  selectedCandidate: Application | null;
  currentStageConfig: StageConfig;
  mobileDetailOpen: boolean;
  onCloseMobileDetail: () => void;
  job: Job | null;
  canEdit: boolean;
  isMovingStage: boolean;
  isDeletingApp?: boolean;
  onMoveStage: (newStage: ApplicationStage) => void;
  currentIndex: number;
  totalCandidates: number;
  onPrevCandidate: () => void;
  onNextCandidate: () => void;
  candidateTab: string;
  onSelectTab: (tab: string) => void;
  candidateDocuments: CandidateDocument[];
  onPreviewDoc: (doc: CandidateDocument) => void;
  onDownloadDoc: (url: string, filename?: string, targetAppId?: string) => void;
  candidateInterviews: Interview[];
  onScheduleInterview: (interview?: ScheduledInterviewInfo) => void;
  onCancelInterview?: (interviewOrId?: ScheduledInterviewInfo | string) => void;
  onOpenSendEmail?: () => void;
  onDeleteApplication: () => void;
}

export function PipelineCandidateDetail({
  selectedCandidate,
  currentStageConfig,
  mobileDetailOpen,
  onCloseMobileDetail,
  job,
  canEdit,
  isMovingStage,
  isDeletingApp = false,
  onMoveStage,
  currentIndex,
  totalCandidates,
  onPrevCandidate,
  onNextCandidate,
  candidateTab,
  onSelectTab,
  candidateDocuments,
  onPreviewDoc,
  onDownloadDoc,
  candidateInterviews,
  onScheduleInterview,
  onCancelInterview,
  onOpenSendEmail,
  onDeleteApplication,
}: PipelineCandidateDetailProps) {
  const { t, locale } = useI18n();
  const { localization } = useLocalization();
  const hasCreateInterview = useHasPermission("interview:create");
  const hasUpdateInterview = useHasPermission("interview:update");
  const hasDeleteInterview = useHasPermission("interview:delete");
  const effectiveCanEdit =
    canEdit || hasCreateInterview || hasUpdateInterview || hasDeleteInterview;
  const { data: fetchedNotes = [] } = useApplicationNotes(
    selectedCandidate?.id ?? null,
  );
  const resolvedNotesCount = fetchedNotes.length;

  if (!selectedCandidate) {
    return (
      <section
        className={`flex-1 min-h-0 h-full overflow-y-auto bg-background p-4 sm:p-6 ${
          mobileDetailOpen ? "block" : "hidden md:block"
        }`}
      >
        <div className="md:hidden pb-2">
          <AppButton
            type="button"
            variant="outline"
            size="icon"
            icon={ArrowLeft}
            onClick={onCloseMobileDetail}
            aria-label={t("pipeline.backToList")}
            title={t("pipeline.backToList")}
          />
        </div>
        <div className="h-full flex flex-col items-center justify-center p-8 text-center space-y-2">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-muted text-muted-foreground mb-2">
            <User className="h-6 w-6" />
          </div>
          <h3 className="text-sm font-semibold text-foreground">
            {t("pipeline.noCandidatesInStage", {
              stage: currentStageConfig.label,
            })}
          </h3>
          <p className="text-xs text-muted-foreground max-w-xs leading-relaxed">
            {t("pipeline.switchStageHint")}
          </p>
        </div>
      </section>
    );
  }

  const displayName = getCandidateDisplayName(selectedCandidate, localization);
  const candidateEmail =
    selectedCandidate.candidateEmail ||
    selectedCandidate.candidate?.email ||
    "";
  const candidatePhone =
    selectedCandidate.candidatePhone ||
    selectedCandidate.candidate?.phone ||
    undefined;
  const appliedDate = formatDate(selectedCandidate.createdAt, "numeric", {
    ...localization,
    defaultLanguage: locale,
  });

  return (
    <section
      className={`flex-1 min-h-0 h-full overflow-y-auto bg-background p-4 sm:p-6 ${
        mobileDetailOpen ? "block" : "hidden md:block"
      }`}
    >
      <div className="w-full max-w-5xl mx-auto space-y-4 pb-12">
        {/* Stage Action Pipeline Bar */}
        <ApplicationStageBar
          app={selectedCandidate}
          isUpdatingStage={isMovingStage}
          isDeleting={isDeletingApp}
          leadingAction={
            <AppButton
              type="button"
              variant="outline"
              size="icon"
              icon={ArrowLeft}
              onClick={onCloseMobileDetail}
              aria-label={t("pipeline.backToList")}
              title={t("pipeline.backToList")}
              className="md:hidden shrink-0"
            />
          }
          onSelectStage={onMoveStage}
          onOpenSendEmail={onOpenSendEmail}
          onOpenDeleteModal={onDeleteApplication}
        />

        {/* Candidate Info Header Card */}
        <ApplicationDetailHeader
          headingLevel="h2"
          candidateName={displayName}
          stage={selectedCandidate.stage}
          rejectionReason={selectedCandidate.rejectionReason}
          candidateEmail={candidateEmail}
          candidatePhone={candidatePhone}
          jobTitle={job?.title}
          jobTypeLabel={job?.type ? getJobTypeLabel(job.type, t) : undefined}
          appliedDate={appliedDate}
          onOpenSendEmail={onOpenSendEmail}
          extraActions={
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <AppButton
                type="button"
                variant="outline"
                size="icon"
                icon={ChevronLeft}
                onClick={onPrevCandidate}
                disabled={currentIndex <= 0}
                className="text-muted-foreground hover:text-foreground"
                aria-label={t("common.back")}
                title={t("common.back")}
              />

              <span className="px-1 text-xs font-semibold text-foreground tabular-nums whitespace-nowrap shrink-0">
                {currentIndex + 1} / {totalCandidates}
              </span>

              <AppButton
                type="button"
                variant="outline"
                size="icon"
                icon={ChevronRight}
                onClick={onNextCandidate}
                disabled={currentIndex >= totalCandidates - 1}
                className="text-muted-foreground hover:text-foreground"
                aria-label={t("common.next")}
                title={t("common.next")}
              />

              <AppButton
                href={
                  candidateTab && candidateTab !== "overview"
                    ? `/applications/${selectedCandidate.id}?tab=${candidateTab}`
                    : `/applications/${selectedCandidate.id}`
                }
                variant="outline"
                size="icon"
                icon={ExternalLink}
                className="text-muted-foreground hover:text-foreground"
                aria-label={t("applications.openFullPage")}
                title={t("applications.openFullPage")}
              />
            </div>
          }
        />

        {/* Sub-Navigation Tabs */}
        <ApplicationDetailTabs
          activeTab={candidateTab}
          onSelectTab={onSelectTab}
          formEntriesCount={getApplicationFormEntriesCount(selectedCandidate)}
          interviewsCount={candidateInterviews.length}
          documentsCount={candidateDocuments.length}
          notesCount={resolvedNotesCount}
          idPrefix="pipeline-candidate"
        />

        {/* Active Tab Body */}
        <ApplicationDetailTabContent
          activeTab={candidateTab}
          app={selectedCandidate}
          canEdit={effectiveCanEdit}
          candidateDocuments={candidateDocuments}
          candidateName={displayName}
          candidateEmail={candidateEmail}
          candidateInterviews={candidateInterviews}
          onPreviewDoc={onPreviewDoc}
          onDownloadDoc={onDownloadDoc}
          onScheduleInterview={onScheduleInterview}
          onCancelInterview={onCancelInterview}
          idPrefix="pipeline-candidate"
        />
      </div>
    </section>
  );
}
