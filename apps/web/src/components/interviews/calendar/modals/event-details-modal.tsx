"use client";

import { useState } from "react";
import { FileText, Mail, Pencil, Star, Trash2 } from "lucide-react";
import { AppButton, DetailModal } from "@/components/shared";
import { useLocalization } from "@/components/providers";
import { getCandidateDisplayName, normalizeEmailAddress } from "@/lib/utils";
import { useHasPermission } from "@/hooks/use-has-permission";
import { useI18n } from "@/i18n";
import { EventDetailsCard } from "../components/event-details-card";
import type { Application } from "@/types";
import type { ScheduledInterviewInfo } from "@/lib/interviews";
import type { CalendarEventItem } from "../types";

export interface EventDetailsModalProps {
  isOpen: boolean;
  selectedEvent: CalendarEventItem | null;
  onClose: () => void;
  onEditSchedule: (app: Application, interview: ScheduledInterviewInfo) => void;
  onOpenScorecard: (
    app: Application,
    interview: ScheduledInterviewInfo,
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
}

export function EventDetailsModal({
  isOpen,
  selectedEvent,
  onClose,
  onEditSchedule,
  onOpenScorecard,
  onCancelInterview,
  onResendInvitation,
  canEdit = true,
  canResend = false,
}: EventDetailsModalProps) {
  const { t } = useI18n();
  const { localization, isConfigured } = useLocalization();
  const locOverrides = isConfigured ? localization : undefined;
  const canSubmitScorecard = useHasPermission("interview:scorecard_submit");

  const title = selectedEvent
    ? getCandidateDisplayName(selectedEvent.application, locOverrides)
    : t("common.details");
  const candidateEmail = selectedEvent
    ? normalizeEmailAddress(
        selectedEvent.application.candidateEmail ??
          selectedEvent.application.candidate?.email,
      )
    : "";
  const [nowMs] = useState(() => Date.now());
  const canResendEvent = Boolean(
    canResend &&
    onResendInvitation &&
    selectedEvent?.interview.id &&
    candidateEmail &&
    Date.parse(selectedEvent.interview.scheduledAt) > nowMs,
  );

  return (
    <DetailModal
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      description={selectedEvent?.application.candidateEmail || undefined}
      badge={
        selectedEvent?.interview.round ? (
          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-primary/10 text-primary border border-primary/20">
            {t("interviews.round")} {selectedEvent.interview.round}
          </span>
        ) : undefined
      }
      headerActions={
        selectedEvent ? (
          <AppButton
            href={`/applications/${selectedEvent.application.id}`}
            variant="outline"
            size="sm"
            icon={FileText}
            onClick={onClose}
            className="whitespace-nowrap shrink-0"
          >
            {t("applications.viewApplication")}
          </AppButton>
        ) : undefined
      }
      footer={
        selectedEvent ? (
          <div className="w-full flex flex-col-reverse sm:flex-row sm:flex-nowrap sm:items-center sm:justify-between gap-2">
            <AppButton
              type="button"
              variant="outline"
              size="sm"
              onClick={onClose}
              className="w-full sm:w-auto px-3 whitespace-nowrap shrink-0"
            >
              {t("common.close")}
            </AppButton>

            <div className="flex flex-col sm:flex-row sm:flex-nowrap items-stretch sm:items-center sm:justify-end gap-2 w-full sm:w-auto sm:ml-auto">
              <div className="flex flex-wrap sm:flex-nowrap items-center justify-end gap-1.5">
                {onCancelInterview && (
                  <AppButton
                    type="button"
                    variant="outline"
                    size="sm"
                    icon={Trash2}
                    onClick={() => {
                      const evt = selectedEvent;
                      onClose();
                      onCancelInterview(evt.application, evt.interview);
                    }}
                    className="flex-1 sm:flex-initial text-destructive border-destructive/30 hover:bg-destructive/10 hover:text-destructive whitespace-nowrap shrink-0"
                  >
                    {t("interviews.cancelThisSchedule")}
                  </AppButton>
                )}

                {canResendEvent && selectedEvent && onResendInvitation && (
                  <AppButton
                    type="button"
                    variant="outline"
                    size="sm"
                    icon={Mail}
                    onClick={() => {
                      const evt = selectedEvent;
                      onClose();
                      onResendInvitation(evt.application, evt.interview);
                    }}
                    className="flex-1 sm:flex-initial whitespace-nowrap shrink-0"
                  >
                    {t("interviews.resendInvitation")}
                  </AppButton>
                )}

                {canEdit && (
                  <AppButton
                    type="button"
                    variant="outline"
                    size="sm"
                    icon={Pencil}
                    onClick={() => {
                      const evt = selectedEvent;
                      onClose();
                      onEditSchedule(evt.application, evt.interview);
                    }}
                    className="flex-1 sm:flex-initial whitespace-nowrap shrink-0"
                  >
                    {t("interviews.editSchedule")}
                  </AppButton>
                )}
              </div>

              {(Boolean(selectedEvent.interview.scorecard) ||
                canSubmitScorecard) && (
                <AppButton
                  type="button"
                  size="sm"
                  icon={Star}
                  onClick={() => {
                    const evt = selectedEvent;
                    onClose();
                    onOpenScorecard(evt.application, evt.interview);
                  }}
                  className="order-first sm:order-last w-full sm:w-auto shadow-xs whitespace-nowrap shrink-0"
                >
                  {selectedEvent.interview.scorecard
                    ? t("interviews.viewEvaluation")
                    : t("interviews.scorecardAction")}
                </AppButton>
              )}
            </div>
          </div>
        ) : undefined
      }
      size="lg"
      panelClassName="sm:max-w-[720px]"
      footerClassName="px-4 sm:px-5 py-3.5"
      bodyClassName="p-4 sm:p-5 bg-background space-y-4"
    >
      {selectedEvent && <EventDetailsCard event={selectedEvent} />}
    </DetailModal>
  );
}
