"use client";

import { Fragment, useState, type ReactNode } from "react";
import {
  getInterviewsFromApplication,
  type ScheduledInterviewInfo,
} from "@/lib/interviews";
import { DataTableCard } from "@/components/shared";
import { useIsBelowLg } from "@/hooks/use-below-lg";
import { useIsMobile } from "@/hooks/use-mobile";
import {
  Table,
  TableBody,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useI18n } from "@/i18n";
import type { Application, Job } from "@/types";
import { InterviewsMobileCard } from "./table/interviews-mobile-card";
import { InterviewsTableRow } from "./table/interviews-table-row";
import { InterviewsTableSubrow } from "./table/interviews-table-subrow";

export interface InterviewsTableViewProps {
  applications: Application[];
  jobs: Job[];
  visibleColumns?: {
    candidate?: boolean;
    job?: boolean;
    schedule?: boolean;
    interviewer?: boolean;
    rating?: boolean;
  };
  onOpenScheduleModal: (
    app: Application,
    dateStr?: string,
    interview?: ScheduledInterviewInfo,
  ) => void;
  onOpenScorecard: (
    app: Application,
    interview: ScheduledInterviewInfo,
  ) => void;
  onNavigateToPipeline: (
    jobId: string,
    applicationId?: string,
    stage?: string,
  ) => void;
  onCancelInterview?: (
    app: Application,
    interview: ScheduledInterviewInfo,
  ) => void;
  onResendInvitation?: (
    app: Application,
    interview: ScheduledInterviewInfo,
  ) => void;
  canEdit?: boolean;
  canCreate?: boolean;
  canUpdate?: boolean;
  canResend?: boolean;
  footer?: ReactNode;
}

export function InterviewsTableView({
  applications,
  jobs,
  visibleColumns,
  onOpenScheduleModal,
  onOpenScorecard,
  onNavigateToPipeline,
  onCancelInterview,
  onResendInvitation,
  canEdit = true,
  canCreate,
  canUpdate,
  canResend = Boolean(onResendInvitation),
  footer,
}: InterviewsTableViewProps) {
  const { t } = useI18n();
  const isMobile = useIsMobile();
  const isBelowLg = useIsBelowLg();
  const useCardLayout = isMobile || isBelowLg;
  const [expandedRows, setExpandedRows] = useState<Record<string, boolean>>({});

  const visibleColumnCount =
    1 +
    (visibleColumns?.job !== false ? 1 : 0) +
    (visibleColumns?.schedule !== false ? 1 : 0) +
    (visibleColumns?.interviewer !== false ? 1 : 0) +
    (visibleColumns?.rating !== false ? 1 : 0) +
    1;

  const toggleRowHistory = (appId: string) => {
    setExpandedRows((prev) => ({
      ...prev,
      [appId]: !prev[appId],
    }));
  };

  if (useCardLayout) {
    return (
      <DataTableCard footer={footer} className="transition-colors">
        <div className="divide-y divide-border">
          {applications.map((app, index) => {
            const job = jobs.find((j) => String(j.id) === String(app.jobId));
            const allInterviews = getInterviewsFromApplication(app);
            const currentInterview = allInterviews[0];
            const previousInterviews = allInterviews.slice(1);
            const rowKey = currentInterview?.id
              ? `${app.id}-${currentInterview.id}`
              : `${app.id}-${index}`;
            const isExpanded = expandedRows[rowKey] ?? false;

            return (
              <InterviewsMobileCard
                key={rowKey}
                app={app}
                job={job}
                currentInterview={currentInterview}
                allInterviews={allInterviews}
                previousInterviews={previousInterviews}
                isExpanded={isExpanded}
                onToggleExpand={() => toggleRowHistory(rowKey)}
                onOpenScheduleModal={onOpenScheduleModal}
                onOpenScorecard={onOpenScorecard}
                onNavigateToPipeline={onNavigateToPipeline}
                onCancelInterview={onCancelInterview}
                onResendInvitation={onResendInvitation}
                canEdit={canEdit}
                canCreate={canCreate}
                canUpdate={canUpdate}
                canResend={canResend}
              />
            );
          })}
        </div>
      </DataTableCard>
    );
  }

  return (
    <DataTableCard footer={footer} className="transition-colors">
      <Table className="border-collapse">
        <TableHeader>
          <TableRow>
            <TableHead className="px-2.5 2xl:px-4">
              {t("interviews.tableHeaders.candidate")}
            </TableHead>
            {visibleColumns?.job !== false && (
              <TableHead className="px-2.5 2xl:px-4">
                {t("interviews.tableHeaders.job")}
              </TableHead>
            )}
            {visibleColumns?.schedule !== false && (
              <TableHead className="px-2.5 2xl:px-4">
                {t("interviews.tableHeaders.schedule")}
              </TableHead>
            )}
            {visibleColumns?.interviewer !== false && (
              <TableHead className="px-2.5 2xl:px-4">
                {t("interviews.tableHeaders.interviewer")}
              </TableHead>
            )}
            {visibleColumns?.rating !== false && (
              <TableHead className="px-2.5 2xl:px-4">
                {t("interviews.tableHeaders.rating")}
              </TableHead>
            )}
            <TableHead className="px-2 2xl:px-4 text-right whitespace-nowrap w-[116px] 2xl:w-[132px]">
              {t("common.actions")}
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {applications.map((app, index) => {
            const job = jobs.find((j) => String(j.id) === String(app.jobId));
            const allInterviews = getInterviewsFromApplication(app);
            const currentInterview = allInterviews[0];
            const previousInterviews = allInterviews.slice(1);
            const rowKey = currentInterview?.id
              ? `${app.id}-${currentInterview.id}`
              : `${app.id}-${index}`;
            const isExpanded = expandedRows[rowKey] ?? false;

            return (
              <Fragment key={rowKey}>
                <InterviewsTableRow
                  app={app}
                  job={job}
                  currentInterview={currentInterview}
                  allInterviews={allInterviews}
                  isExpanded={isExpanded}
                  onToggleExpand={() => toggleRowHistory(rowKey)}
                  visibleColumns={visibleColumns}
                  onOpenScheduleModal={onOpenScheduleModal}
                  onOpenScorecard={onOpenScorecard}
                  onNavigateToPipeline={onNavigateToPipeline}
                  onCancelInterview={onCancelInterview}
                  onResendInvitation={onResendInvitation}
                  canEdit={canEdit}
                  canCreate={canCreate}
                  canUpdate={canUpdate}
                  canResend={canResend}
                />

                {isExpanded && previousInterviews.length > 0 && (
                  <InterviewsTableSubrow
                    previousInterviews={previousInterviews}
                    visibleColumnCount={visibleColumnCount}
                  />
                )}
              </Fragment>
            );
          })}
        </TableBody>
      </Table>
    </DataTableCard>
  );
}
