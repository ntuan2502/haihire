"use client";

import { ExternalLink, MapPin } from "lucide-react";
import { cn } from "cn";
import { useI18n } from "@/i18n";
import { getInterviewMapUrl } from "@/lib/interviews";

export interface InterviewLocationLineProps {
  interview: {
    format?: string | null;
    linkOrLocation?: string | null;
    locationMapUrl?: string | null;
  };
  showLabel?: boolean;
  className?: string;
}

/**
 * Renders office location details (plus optional Google Maps link) strictly for OFFICE interviews.
 * Online interview links are merged directly into `InterviewFormatBadge`.
 */
export function InterviewLocationLine({
  interview,
  showLabel = true,
  className,
}: InterviewLocationLineProps) {
  const { t } = useI18n();

  if (interview.format !== "OFFICE") return null;

  const rawAddress = interview.linkOrLocation?.trim();
  const mapUrl = getInterviewMapUrl(interview);

  if (!rawAddress && !mapUrl) return null;

  return (
    <div
      className={cn(
        "flex items-start gap-1.5 text-xs text-foreground min-w-0",
        className,
      )}
    >
      <MapPin
        className="h-3.5 w-3.5 text-rose-500 shrink-0 mt-0.5"
        aria-hidden="true"
      />
      <div className="min-w-0 flex-1 space-y-1">
        <div className="whitespace-normal break-words leading-relaxed">
          {showLabel && (
            <span className="text-muted-foreground font-medium mr-1">
              {t("interviews.addressLabel")}:
            </span>
          )}
          {rawAddress && (
            <span className="font-medium text-foreground">{rawAddress}</span>
          )}
        </div>
        {mapUrl && (
          <a
            href={mapUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline"
          >
            <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span>{t("interviews.viewOnMap")}</span>
          </a>
        )}
      </div>
    </div>
  );
}
