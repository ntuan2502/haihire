"use client";

import { useState, type ReactNode } from "react";
import { BRAND_CONFIG } from "@haihire/shared";
import { AlertCircle } from "lucide-react";
import { cn } from "cn";
import { EmailDeliveryStatusBadge } from "./email-delivery-status-badge";
import { EmailHtmlPreview } from "./email-html-preview";
import { usePreviewDeviceCapability } from "@/hooks/use-preview-device-capability";
import { useI18n } from "@/i18n";
import { formatDateTime } from "@/lib/utils";
import type { EmailDeliveryStatus } from "@/lib/email-templates";
import {
  PreviewModal,
  DevicePreviewFrame,
  DevicePreviewSelector,
  type PreviewDeviceType,
} from "@/components/shared";

export interface EmailPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  subject: string;
  body: string;
  senderName?: string;
  senderEmail?: string;
  candidateName?: string;
  candidateEmail?: string;
  templateName?: string;
  title?: ReactNode;
  badge?: ReactNode;
  status?: EmailDeliveryStatus;
  date?: string | Date;
  errorMessage?: string;
}

function FailedDeliveryBanner({
  title,
  message,
  compact = false,
}: {
  title: string;
  message: string;
  compact?: boolean;
}) {
  return (
    <div
      className={cn(
        "rounded-lg bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-200 text-xs font-semibold flex items-start shrink-0 shadow-xs",
        compact ? "mx-4 mt-3 p-3 gap-2.5" : "mx-6 sm:mx-8 mt-4 p-4 gap-3",
      )}
    >
      <AlertCircle
        className={cn(
          "shrink-0 mt-0.5 text-rose-600 dark:text-rose-400",
          compact ? "h-4 w-4" : "h-5 w-5",
        )}
        aria-hidden="true"
      />
      <div className="min-w-0 flex-1 space-y-1">
        <div
          className={cn(
            "font-bold text-rose-700 dark:text-rose-300",
            compact ? "text-xs" : "text-sm",
          )}
        >
          {title}
        </div>
        <div
          className={cn(
            "text-rose-600/90 dark:text-rose-300/90 leading-relaxed font-mono break-words [overflow-wrap:anywhere] bg-rose-100/50 dark:bg-rose-900/30 rounded-lg border border-rose-200/60 dark:border-rose-800/60 overflow-y-auto",
            compact ? "text-xs p-2 max-h-32" : "text-xs p-2.5 max-h-40",
          )}
        >
          {message}
        </div>
      </div>
    </div>
  );
}

export function EmailPreviewModal({
  isOpen,
  onClose,
  subject,
  body,
  senderName,
  senderEmail,
  candidateName,
  candidateEmail,
  templateName,
  title,
  badge,
  status,
  date,
  errorMessage,
}: EmailPreviewModalProps) {
  const { t } = useI18n();
  const [previewDevice, setPreviewDevice] =
    useState<PreviewDeviceType>("desktop");
  const { allowedDevices, effectiveDevice, frameDevice, canSwitchDevice } =
    usePreviewDeviceCapability(previewDevice);
  const [fallbackDate] = useState(() => new Date());

  const handleClose = () => {
    setPreviewDevice("desktop");
    onClose();
  };

  const displaySenderName = senderName || t("email.defaultSenderName");
  const displaySenderEmail = senderEmail || `careers@${BRAND_CONFIG.domain}`;
  const displayCandidateName = candidateName || t("email.sampleCandidateName");
  const displayCandidateEmail = candidateEmail || "an.nguyen@example.com";

  const senderInitials =
    displaySenderName
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase())
      .join("") || "E";

  const displayDate = formatDateTime(date ?? fallbackDate);

  const modalTitle = title || templateName || subject || t("email.livePreview");

  const statusBadge = status ? (
    <EmailDeliveryStatusBadge status={status} size="md" />
  ) : (
    badge || (
      <span className="px-2 py-0.5 rounded-md text-xs font-semibold bg-secondary text-secondary-foreground border border-border">
        {t("email.livePreview")}
      </span>
    )
  );

  const showFailureBanner = Boolean(status === "FAILED" || errorMessage);
  const failureBannerMessage = errorMessage || t("email.deliveryFailedDesc");

  return (
    <PreviewModal
      isOpen={isOpen}
      onClose={handleClose}
      title={modalTitle}
      badge={statusBadge}
      size="xl"
      height="h-[90dvh]"
      allowMaximize={true}
      headerActions={
        canSwitchDevice ? (
          <DevicePreviewSelector
            device={effectiveDevice}
            allowedDevices={allowedDevices}
            onChange={setPreviewDevice}
          />
        ) : undefined
      }
    >
      {({ isMaximized }) => (
        <DevicePreviewFrame device={frameDevice} isMaximized={isMaximized}>
          {effectiveDevice === "mobile" ? (
            /* Mobile Mail Layout */
            <div
              key="email-preview-mobile"
              className="flex-1 min-h-0 flex flex-col bg-card text-card-foreground"
            >
              <div className="px-4 py-2 border-b border-border flex items-center justify-between gap-2 mt-1">
                <span className="text-xs font-semibold text-foreground shrink-0">
                  {t("email.mobileBackToInbox")}
                </span>
                <span className="text-xs text-muted-foreground tabular-nums truncate">
                  {displayDate}
                </span>
              </div>

              <div className="p-4 border-b border-border space-y-1">
                <h2 className="text-sm font-semibold text-foreground leading-tight">
                  {subject}
                </h2>
                <div className="text-xs text-muted-foreground break-words">
                  <strong>{displaySenderName}</strong>
                  {` <${displaySenderEmail}>`}
                </div>
                <div className="text-xs text-muted-foreground">
                  {t("email.toLabel")}: {displayCandidateName}
                </div>
              </div>

              {showFailureBanner && (
                <FailedDeliveryBanner
                  title={t("email.statusFailed")}
                  message={failureBannerMessage}
                  compact
                />
              )}

              <div className="flex-1 min-h-0 p-4 overflow-y-auto">
                <EmailHtmlPreview
                  title={subject}
                  body={body}
                  className="text-xs leading-relaxed"
                />
              </div>
            </div>
          ) : (
            /* Desktop / Tablet Mail Layout */
            <div
              key={`email-preview-${effectiveDevice}`}
              className="flex-1 min-h-0 overflow-y-auto flex flex-col bg-card text-card-foreground"
            >
              <div className="px-4 sm:px-8 pt-5 pb-4 border-b border-border">
                <h2 className="text-xl sm:text-2xl font-semibold text-foreground tracking-tight leading-snug">
                  {subject}
                </h2>

                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 sm:gap-4 mt-4">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-10 h-10 rounded-full bg-primary text-primary-foreground flex items-center justify-center font-semibold text-sm shadow-xs shrink-0">
                      {senderInitials}
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center flex-wrap gap-x-2 gap-y-0.5">
                        <span className="text-sm font-semibold text-foreground truncate">
                          {displaySenderName}
                        </span>
                        <span className="text-xs text-muted-foreground truncate">
                          {`<${displaySenderEmail}>`}
                        </span>
                      </div>

                      <div className="text-xs text-muted-foreground break-words mt-0.5">
                        <span className="text-muted-foreground">
                          {t("email.toLabel")}:
                        </span>{" "}
                        <span className="font-medium text-foreground">
                          {displayCandidateName}
                        </span>{" "}
                        <span className="text-muted-foreground text-xs">
                          {`<${displayCandidateEmail}>`}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Top-Right Meta: Timestamp */}
                  <div className="flex flex-col sm:items-end shrink-0 whitespace-nowrap">
                    <div className="text-xs text-muted-foreground tabular-nums">
                      {displayDate}
                    </div>
                  </div>
                </div>
              </div>

              {showFailureBanner && (
                <FailedDeliveryBanner
                  title={t("email.statusFailed")}
                  message={failureBannerMessage}
                />
              )}

              <div
                className={cn(
                  "flex-1 min-h-0 p-4 sm:p-10 w-full",
                  effectiveDevice === "tablet" ? "max-w-3xl mx-auto" : "",
                )}
              >
                <EmailHtmlPreview
                  title={subject}
                  body={body}
                  className="text-sm leading-relaxed font-sans"
                />
              </div>
            </div>
          )}
        </DevicePreviewFrame>
      )}
    </PreviewModal>
  );
}
