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

  const hasSecondaryActions = canResendEvent || canEditEvent || canCancelEvent;

  return (
    <DetailModal
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      footer={
        selectedEvent ? (
          <div className="w-full flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2">
            {hasSecondaryActions && (
              <div className="flex items-center gap-1.5 shrink-0">
                {canResendEvent && selectedEvent && onResendInvitation && (
                  <AppButton
                    type="button"
                    variant="outline"
                    size="icon"
                    icon={Mail}
                    title={t("interviews.resendInvitation")}
                    aria-label={t("interviews.resendInvitation")}
                    onClick={() => {
                      const evt = selectedEvent;
                      onClose();
                      onResendInvitation(evt.application, evt.interview);
                    }}
                  />
                )}

                {canEditEvent && (
                  <AppButton
                    type="button"
                    variant="outline"
                    size="icon"
                    icon={Pencil}
                    title={t("interviews.editSchedule")}
                    aria-label={t("interviews.editSchedule")}
                    onClick={() => {
                      const evt = selectedEvent;
                      onClose();
                      onEditSchedule(evt.application, evt.interview);
                    }}
                  />
                )}

                {canCancelEvent && onCancelInterview && (
                  <AppButton
                    type="button"
                    variant="outline"
                    size="icon"
                    icon={Trash2}
                    title={t("interviews.cancelThisSchedule")}
                    aria-label={t("interviews.cancelThisSchedule")}
                    onClick={() => {
                      const evt = selectedEvent;
                      onClose();
                      onCancelInterview(evt.application, evt.interview);
                    }}
                    className="text-destructive border-destructive/30 hover:bg-destructive/10 hover:text-destructive"
                  />
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 sm:ml-auto">
              <AppButton
                type="button"
                variant="outline"
                onClick={onClose}
                className="whitespace-nowrap shrink-0"
              >
                {t("common.close")}
              </AppButton>

              <AppButton
                href={`/applications/${selectedEvent.application.id}`}
                variant="outline"
                icon={FileText}
                onClick={onClose}
                className="whitespace-nowrap shrink-0"
              >
                {t("applications.viewApplication")}
              </AppButton>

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
                  className="shadow-xs whitespace-nowrap shrink-0"
                >
                  {selectedEvent.interview.scorecard
                    ? t("interviews.viewEvaluation")
                    : t("interviews.rateNow")}
                </AppButton>
              )}
            </div>
          </div>
        ) : undefined
      }
      size="lg"
      panelClassName="lg:max-w-[820px]"
      footerClassName="px-4 sm:px-5 py-3.5"
      bodyClassName="p-4 sm:p-5 bg-background space-y-4"
    >
      {selectedEvent && (
        <EventDetailsCard event={selectedEvent} currentUserId={user?.id} />
      )}
    </DetailModal>
  );
}
