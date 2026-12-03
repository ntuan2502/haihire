"use client";

import { FileText, Pencil, Star, Trash2 } from "lucide-react";
import { AppButton, DetailModal } from "@/components/shared";
import { useLocalization } from "@/components/providers/localization-provider";
import { getCandidateDisplayName } from "@/lib/utils";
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
  canEdit?: boolean;
}

export function EventDetailsModal({
  isOpen,
  selectedEvent,
  onClose,
  onEditSchedule,
  onOpenScorecard,
  onCancelInterview,
  canEdit = true,
}: EventDetailsModalProps) {
  const { t } = useI18n();
  const { localization, isConfigured } = useLocalization();
  const locOverrides = isConfigured ? localization : undefined;
  const canSubmitScorecard = useHasPermission("interview:scorecard_submit");

  const title = selectedEvent
    ? getCandidateDisplayName(selectedEvent.application, locOverrides)
    : t("common.details");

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
      footer={
        selectedEvent ? (
          <div className="w-full flex flex-col-reverse sm:flex-row sm:flex-wrap items-stretch sm:items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <AppButton
                type="button"
                variant="outline"
                size="sm"
                onClick={onClose}
                className="px-2.5 whitespace-nowrap shrink-0"
              >
                {t("common.close")}
              </AppButton>
              <AppButton
                href={`/applications/${selectedEvent.application.id}`}
                variant="ghost"
                size="sm"
                icon={FileText}
                onClick={onClose}
                className="px-2 text-muted-foreground hover:text-foreground whitespace-nowrap shrink-0"
              >
                {t("applications.viewApplication")}
              </AppButton>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-1.5 w-full sm:w-auto sm:ml-auto">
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
                  className="text-destructive border-destructive/30 hover:bg-destructive/10 hover:text-destructive whitespace-nowrap shrink-0"
                >
                  {t("interviews.cancelThisSchedule")}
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
                  className="whitespace-nowrap shrink-0"
                >
                  {t("interviews.editSchedule")}
                </AppButton>
              )}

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
                  className="shadow-xs whitespace-nowrap shrink-0"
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
      footerClassName="px-5 py-3.5"
      bodyClassName="p-5 bg-background space-y-4"
    >
      {selectedEvent && <EventDetailsCard event={selectedEvent} />}
    </DetailModal>
  );
}
