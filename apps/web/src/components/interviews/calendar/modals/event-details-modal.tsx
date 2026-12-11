"use client";

import { useState } from "react";
import { FileText, Mail, Pencil, Star, Trash2 } from "lucide-react";
import { AppButton, DetailModal } from "@/components/shared";
import { useAuth } from "@/context/auth-context";
import { useLocalization } from "@/components/providers";
import { getCandidateDisplayName, normalizeEmailAddress } from "@/lib/utils";
import { useHasPermission } from "@/hooks/use-has-permission";
import { useI18n } from "@/i18n";
import { EventDetailsCard } from "../components/event-details-card";
import type { Application } from "@/types";
import {
  canEditInterviewScorecard,
  canMutateInterviewSchedule,
  type ScheduledInterviewInfo,
} from "@/lib/interviews";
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
  const { user } = useAuth();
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
  const canMutateEvent = Boolean(
    selectedEvent &&
    canMutateInterviewSchedule({
      hasScorecard: Boolean(selectedEvent.interview.scorecard),
      applicationStage: selectedEvent.application.stage,
    }),
  );
  const canEditEvent = Boolean(canEdit && canMutateEvent);
  const canCancelEvent = Boolean(onCancelInterview && canMutateEvent);
  const canResendEvent = Boolean(
    canResend &&
    onResendInvitation &&
    selectedEvent?.interview.id &&
    candidateEmail &&
    Date.parse(selectedEvent.interview.scheduledAt) > nowMs &&
    canMutateEvent,
  );

  const secondaryActionCount =
    Number(canCancelEvent) + Number(canResendEvent) + Number(canEditEvent);

  return (
    <DetailModal
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      footer={
        selectedEvent ? (
          <div className="w-full flex flex-col-reverse sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-2">
            <AppButton
              type="button"
              variant="outline"
              onClick={onClose}
              className="w-full sm:w-auto whitespace-nowrap shrink-0"
            >
              {t("common.close")}
            </AppButton>

            <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center sm:justify-end gap-2 w-full sm:w-auto sm:ml-auto">
              <div className="grid grid-cols-2 gap-2 w-full sm:w-auto sm:flex sm:flex-wrap sm:items-center sm:justify-end sm:gap-1.5">
                <AppButton
                  href={`/applications/${selectedEvent.application.id}`}
                  variant="outline"
                  icon={FileText}
                  onClick={onClose}
                  className="col-span-2 sm:col-span-1 w-full sm:w-auto justify-center whitespace-nowrap shrink-0"
                >
                  {t("applications.viewApplication")}
                </AppButton>

                {canResendEvent && selectedEvent && onResendInvitation && (
                  <AppButton
                    type="button"
                    variant="outline"
                    icon={Mail}
                    onClick={() => {
                      const evt = selectedEvent;
                      onClose();
                      onResendInvitation(evt.application, evt.interview);
                    }}
                    className={`w-full sm:w-auto justify-center whitespace-nowrap shrink-0 ${
                      secondaryActionCount === 1
                        ? "col-span-2 sm:col-span-1"
                        : ""
                    }`}
                  >
                    {t("interviews.resendInvitation")}
                  </AppButton>
                )}

                {canEditEvent && (
                  <AppButton
                    type="button"
                    variant="outline"
                    icon={Pencil}
                    onClick={() => {
                      const evt = selectedEvent;
                      onClose();
                      onEditSchedule(evt.application, evt.interview);
                    }}
                    className={`w-full sm:w-auto justify-center whitespace-nowrap shrink-0 ${
                      secondaryActionCount === 1
                        ? "col-span-2 sm:col-span-1"
                        : ""
                    }`}
                  >
                    {t("interviews.editSchedule")}
                  </AppButton>
                )}

                {canCancelEvent && onCancelInterview && (
                  <AppButton
                    type="button"
                    variant="outline"
                    icon={Trash2}
                    onClick={() => {
                      const evt = selectedEvent;
                      onClose();
                      onCancelInterview(evt.application, evt.interview);
                    }}
                    className={`w-full sm:w-auto justify-center sm:order-first text-destructive border-destructive/30 hover:bg-destructive/10 hover:text-destructive whitespace-nowrap shrink-0 ${
                      secondaryActionCount === 1 || secondaryActionCount === 3
                        ? "col-span-2 sm:col-span-1"
                        : ""
                    }`}
                  >
                    {t("interviews.cancelThisSchedule")}
                  </AppButton>
                )}
              </div>

              {(Boolean(selectedEvent.interview.scorecard) ||
                canEditInterviewScorecard({
                  userId: user?.id,
                  interviewerId: selectedEvent.interview.interviewerId,
                  hasSubmitPermission: canSubmitScorecard,
                  applicationStage: selectedEvent.application.stage,
                })) && (
                <AppButton
                  type="button"
                  icon={Star}
                  onClick={() => {
                    const evt = selectedEvent;
                    onClose();
                    onOpenScorecard(evt.application, evt.interview);
                  }}
                  className="order-first sm:order-last w-full sm:w-auto justify-center shadow-xs whitespace-nowrap shrink-0"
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
      panelClassName="sm:max-w-[820px]"
      footerClassName="px-4 sm:px-5 py-3.5"
      bodyClassName="p-4 sm:p-5 bg-background space-y-4"
    >
      {selectedEvent && <EventDetailsCard event={selectedEvent} />}
    </DetailModal>
  );
}
