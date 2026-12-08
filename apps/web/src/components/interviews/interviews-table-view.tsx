"use client";

import { Fragment, useState, type ReactNode } from "react";
import { extractDateTimeInTimezone } from "@haihire/shared";
import { addDaysToYmd, resolveEffectiveTimezone } from "@/lib/utils";
import {
  getInterviewsFromApplication,
  type ScheduledInterviewInfo,
} from "@/lib/interviews";
import { useLocalization } from "@/components/providers";
import { DataTableCard } from "@/components/shared";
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
    status?: boolean;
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
  canResend = Boolean(onResendInvitation),
  footer,
}: InterviewsTableViewProps) {
  const { t } = useI18n();
  const isMobile = useIsMobile();
  const { localization, isConfigured } = useLocalization();
  const effectiveTimezone = resolveEffectiveTimezone(
    localization.timezone,
    isConfigured,
  );
  const [expandedRows, setExpandedRows] = useState<Record<string, boolean>>({});

  const visibleColumnCount =
    1 +
    (visibleColumns?.job !== false ? 1 : 0) +
    (visibleColumns?.schedule !== false ? 1 : 0) +
    (visibleColumns?.interviewer !== false ? 1 : 0) +
    (visibleColumns?.status !== false ? 1 : 0) +
    (visibleColumns?.rating !== false ? 1 : 0) +
    1;

  const toggleRowHistory = (appId: string) => {
    setExpandedRows((prev) => ({
      ...prev,
      [appId]: !prev[appId],
    }));
  };

  const getRelativeDateBadge = (isoString?: string) => {
    if (!isoString) return null;
    const dateYmd = extractDateTimeInTimezone(
      isoString,
      effectiveTimezone,
    ).date;
    const todayYmd = extractDateTimeInTimezone(
      new Date().toISOString(),
      effectiveTimezone,
    ).date;
    const tomorrowYmd = addDaysToYmd(todayYmd, 1);

    if (dateYmd === todayYmd) {
      return (
        <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300 border border-emerald-300/80 dark:border-emerald-800">
          {t("dashboard.today")}
        </span>
      );
    }
    if (dateYmd === tomorrowYmd) {
      return (
        <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-primary/10 text-primary border border-primary/20">
          {t("dashboard.tomorrow")}
        </span>
      );
    }
    return null;
  };

  if (isMobile) {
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
                canResend={canResend}
                getRelativeDateBadge={getRelativeDateBadge}
              />
            );
          })}
        </div>
      </DataTableCard>
    );
  }

  return (
    <DataTableCard footer={footer} className="transition-colors">
      <Table className="min-w-[760px] border-collapse">
        <TableHeader>
          <TableRow>
            <TableHead>{t("interviews.tableHeaders.candidate")}</TableHead>
            {visibleColumns?.job !== false && (
              <TableHead>{t("interviews.tableHeaders.job")}</TableHead>
            )}
            {visibleColumns?.schedule !== false && (
              <TableHead>{t("interviews.tableHeaders.schedule")}</TableHead>
            )}
            {visibleColumns?.interviewer !== false && (
              <TableHead>{t("interviews.tableHeaders.interviewer")}</TableHead>
            )}
            {visibleColumns?.status !== false && (
              <TableHead>{t("interviews.roundType")}</TableHead>
            )}
            {visibleColumns?.rating !== false && (
              <TableHead>{t("interviews.tableHeaders.rating")}</TableHead>
            )}
            <TableHead className="text-right">{t("common.actions")}</TableHead>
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
                  canResend={canResend}
                  getRelativeDateBadge={getRelativeDateBadge}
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
