"use client";

import type { ReactNode } from "react";
import { AiScoreCard } from "@/components/applications/ai-score-card";
import { ApplicationFormCard } from "@/components/applications/application-form-card";
import { CandidateInterviewsList } from "@/components/interviews/candidate-interviews-list";
import { ApplicationDocumentsSection } from "@/components/applications/application-documents-section";
import { ApplicationNotesStream } from "@/components/applications/application-notes-stream";
import { CandidateTimeline } from "@/components/timeline/candidate-timeline";
import { useHasPermission } from "@/hooks/use-has-permission";
import { useI18n } from "@/i18n";
import type { ActivityEvent } from "@/lib/email-templates";
import type { ScheduledInterviewInfo } from "@/lib/interviews";
import type { Application, CandidateDocument, Interview } from "@/types";

export interface ApplicationDetailTabContentProps {
  activeTab: string;
  layout?: "single" | "two-column";
  app: Application | null | undefined;
  canEdit: boolean;
  canScore?: boolean;
  candidateDocuments: CandidateDocument[];
  candidateName: string;
  candidateEmail: string;
  candidateInterviews?: Interview[];
  onPreviewDoc: (doc: CandidateDocument) => void;
  onDownloadDoc: (url: string, filename?: string, targetAppId?: string) => void;
  onScheduleInterview: (intv?: ScheduledInterviewInfo) => void;
  onCancelInterview?: (intvOrId?: ScheduledInterviewInfo | string) => void;
  customNotesContent?: ReactNode;
  timelineInitialEvents?: ActivityEvent[];
  idPrefix?: string;
}

/**
 * Shared tab body renderer for Overview, Interviews, Documents, Notes, and Timeline
 * across Application Detail and Pipeline Candidate Detail.
 */
export function ApplicationDetailTabContent({
  activeTab,
  layout = "single",
  app,
  canEdit,
  canScore,
  candidateDocuments,
  candidateName,
  candidateEmail,
  candidateInterviews,
  onPreviewDoc,
  onDownloadDoc,
  onScheduleInterview,
  onCancelInterview,
  customNotesContent,
  timelineInitialEvents,
  idPrefix = "application-detail",
}: ApplicationDetailTabContentProps) {
  const { t } = useI18n();
  const hasUpdateApplication = useHasPermission("application:update");
  const effectiveCanScore = canScore ?? hasUpdateApplication;

  const renderNotesSection = (collapsible = true) => {
    if (customNotesContent !== undefined) {
      return customNotesContent;
    }
    if (!app?.id) return null;
    return (
      <ApplicationNotesStream
        applicationId={app.id}
        collapsible={collapsible}
      />
    );
  };

  const renderInterviewsSection = (
    collapsible = true,
    collapseOlderRounds = false,
  ) => (
    <CandidateInterviewsList
      application={app}
      interviews={candidateInterviews}
      candidateName={candidateName}
      candidateEmail={candidateEmail}
      onSchedule={onScheduleInterview}
      onCancelInterview={onCancelInterview}
      canEdit={canEdit}
      title={t("applications.sections.interviews")}
      showSectionHeader={true}
      collapsible={collapsible}
      collapseOlderRounds={collapseOlderRounds}
    />
  );

  return (
    <div
      id={`${idPrefix}-tabpanel-${activeTab}`}
      role="tabpanel"
      aria-labelledby={`${idPrefix}-tab-${activeTab}`}
      className="space-y-4"
    >
      {activeTab === "overview" &&
        (layout === "two-column" ? (
          <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_380px] 2xl:grid-cols-[minmax(0,1fr)_440px] gap-4 items-start">
            <div className="space-y-4 min-w-0">
              {app && (
                <AiScoreCard
                  application={app}
                  canScore={effectiveCanScore}
                  variant="full"
                  collapsible
                />
              )}

              {app && (
                <ApplicationFormCard
                  application={app}
                  onPreviewDoc={onPreviewDoc}
                  onDownloadDoc={onDownloadDoc}
                  collapsible
                />
              )}

              {renderInterviewsSection(true, true)}
            </div>

            <div className="space-y-4 min-w-0 xl:sticky xl:top-4">
              <ApplicationDocumentsSection
                documents={candidateDocuments}
                appId={app?.id}
                onPreview={onPreviewDoc}
                onDownload={onDownloadDoc}
                collapsible
              />

              {renderNotesSection(true)}
            </div>
          </div>
        ) : (
          <>
            {app && (
              <AiScoreCard
                application={app}
                canScore={effectiveCanScore}
                variant="full"
                collapsible
              />
            )}

            {app && (
              <ApplicationFormCard
                application={app}
                onPreviewDoc={onPreviewDoc}
                onDownloadDoc={onDownloadDoc}
                collapsible
              />
            )}

            {renderInterviewsSection(true, true)}

            <ApplicationDocumentsSection
              documents={candidateDocuments}
              appId={app?.id}
              onPreview={onPreviewDoc}
              onDownload={onDownloadDoc}
              collapsible
            />

            {renderNotesSection(true)}
          </>
        ))}

      {activeTab === "ai-evaluation" && app && (
        <AiScoreCard
          application={app}
          canScore={effectiveCanScore}
          variant="full"
          collapsible={false}
        />
      )}

      {activeTab === "application-form" && app && (
        <ApplicationFormCard
          application={app}
          onPreviewDoc={onPreviewDoc}
          onDownloadDoc={onDownloadDoc}
          showEmptyState
          collapsible={false}
        />
      )}

      {activeTab === "interviews" && renderInterviewsSection(false, false)}

      {activeTab === "documents" && (
        <ApplicationDocumentsSection
          documents={candidateDocuments}
          appId={app?.id}
          onPreview={onPreviewDoc}
          onDownload={onDownloadDoc}
          collapsible={false}
        />
      )}

      {activeTab === "notes" && renderNotesSection(false)}

      {activeTab === "timeline" && (
        <CandidateTimeline
          candidateId={app?.candidateId}
          applicationId={app?.id}
          candidateName={candidateName}
          candidateEmail={candidateEmail}
          initialEvents={timelineInitialEvents}
          collapsible={false}
        />
      )}
    </div>
  );
}
