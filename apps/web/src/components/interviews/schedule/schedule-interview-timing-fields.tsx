"use client";

import {
  Calendar,
  Clock,
  Layers,
  Link as LinkIcon,
  MapPin,
  Video,
} from "lucide-react";
import { INTERVIEW_LOCATION_MAX_LENGTH } from "@haihire/shared";
import { Input } from "@/components/ui/input";
import { CustomSelect, FieldError } from "@/components/shared";
import { INTERVIEW_TYPE_OPTIONS } from "@/lib/interviews";
import { useI18n } from "@/i18n";
import type { InterviewFormat, InterviewType } from "@/types";

interface ScheduleInterviewTimingFieldsProps {
  interviewDate: string;
  onDateChange: (val: string) => void;
  interviewTime: string;
  onTimeChange: (val: string) => void;
  interviewType: InterviewType | "";
  onTypeChange: (val: InterviewType) => void;
  interviewFormat: InterviewFormat | "";
  onFormatChange: (val: InterviewFormat) => void;
  linkOrLocation: string;
  onLinkOrLocationChange: (val: string) => void;
  locationMapUrl: string;
  onLocationMapUrlChange: (val: string) => void;
  fieldErrors?: {
    interviewDate?: string;
    interviewTime?: string;
    type?: string;
    format?: string;
    linkOrLocation?: string;
    locationMapUrl?: string;
  };
  minDate?: string;
  disabled?: boolean;
}

export function ScheduleInterviewTimingFields({
  interviewDate,
  onDateChange,
  interviewTime,
  onTimeChange,
  interviewType,
  onTypeChange,
  interviewFormat,
  onFormatChange,
  linkOrLocation,
  onLinkOrLocationChange,
  locationMapUrl,
  onLocationMapUrlChange,
  fieldErrors = {},
  minDate,
  disabled = false,
}: ScheduleInterviewTimingFieldsProps) {
  const { t } = useI18n();

  return (
    <div className="space-y-4">
      {/* Date & Time */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4">
        <div className="space-y-1.5 min-w-0">
          <label
            htmlFor="schedule-interview-date"
            className="text-xs font-bold text-foreground flex items-center gap-1"
          >
            <Calendar
              className="h-3.5 w-3.5 text-muted-foreground"
              aria-hidden="true"
            />
            <span>
              {t("interviews.interviewDate")}{" "}
              <span className="text-destructive" aria-hidden="true">
                *
              </span>
            </span>
          </label>
          <Input
            id="schedule-interview-date"
            type="date"
            min={minDate}
            required
            aria-required="true"
            aria-invalid={Boolean(fieldErrors.interviewDate) || undefined}
            aria-describedby={
              fieldErrors.interviewDate
                ? "schedule-interview-date-error"
                : undefined
            }
            value={interviewDate}
            onChange={(e) => onDateChange(e.target.value)}
            disabled={disabled}
            className="h-10 min-w-0 rounded-md text-xs bg-background border-input"
          />
          <FieldError
            id="schedule-interview-date-error"
            message={fieldErrors.interviewDate}
          />
        </div>

        <div className="space-y-1.5 min-w-0">
          <label
            htmlFor="schedule-interview-time"
            className="text-xs font-bold text-foreground flex items-center gap-1"
          >
            <Clock
              className="h-3.5 w-3.5 text-muted-foreground"
              aria-hidden="true"
            />
            <span>
              {t("interviews.interviewTime")}{" "}
              <span className="text-destructive" aria-hidden="true">
                *
              </span>
            </span>
          </label>
          <Input
            id="schedule-interview-time"
            type="time"
            required
            aria-required="true"
            aria-invalid={Boolean(fieldErrors.interviewTime) || undefined}
            aria-describedby={
              fieldErrors.interviewTime
                ? "schedule-interview-time-error"
                : undefined
            }
            value={interviewTime}
            onChange={(e) => onTimeChange(e.target.value)}
            disabled={disabled}
            className="h-10 min-w-0 rounded-md text-xs bg-background border-input"
          />
          <FieldError
            id="schedule-interview-time-error"
            message={fieldErrors.interviewTime}
          />
        </div>
      </div>

      {/* Round & Format Selection */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <label
            htmlFor="schedule-interview-type-trigger"
            className="text-xs font-bold text-foreground flex items-center gap-1"
          >
            <Layers
              className="h-3.5 w-3.5 text-muted-foreground"
              aria-hidden="true"
            />
            <span>
              {t("interviews.roundType")}{" "}
              <span className="text-destructive" aria-hidden="true">
                *
              </span>
            </span>
          </label>
          <CustomSelect
            id="schedule-interview-type"
            aria-label={t("interviews.roundType")}
            invalid={Boolean(fieldErrors.type)}
            aria-describedby={
              fieldErrors.type ? "schedule-interview-type-error" : undefined
            }
            value={interviewType}
            onChange={(val) => onTypeChange(val as InterviewType)}
            disabled={disabled}
            placeholder={t("interviews.placeholders.selectRoundType")}
            options={INTERVIEW_TYPE_OPTIONS.map((opt) => ({
              value: opt.value,
              label: t(opt.labelKey),
            }))}
            className="w-full"
            triggerClassName="h-10 text-xs font-medium"
          />
          <FieldError
            id="schedule-interview-type-error"
            message={fieldErrors.type}
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="schedule-interview-format-trigger"
            className="text-xs font-bold text-foreground flex items-center gap-1"
          >
            {interviewFormat === "OFFICE" ? (
              <MapPin
                className="h-3.5 w-3.5 text-rose-500"
                aria-hidden="true"
              />
            ) : (
              <Video
                className="h-3.5 w-3.5 text-emerald-500"
                aria-hidden="true"
              />
            )}
            <span>
              {t("interviews.formatLabel")}{" "}
              <span className="text-destructive" aria-hidden="true">
                *
              </span>
            </span>
          </label>
          <CustomSelect
            id="schedule-interview-format"
            aria-label={t("interviews.formatLabel")}
            invalid={Boolean(fieldErrors.format)}
            aria-describedby={
              fieldErrors.format ? "schedule-interview-format-error" : undefined
            }
            value={interviewFormat}
            onChange={(val) => onFormatChange(val as InterviewFormat)}
            disabled={disabled}
            placeholder={t("interviews.placeholders.selectFormat")}
            options={[
              { value: "MEET", label: t("interviews.formats.meet") },
              { value: "ZOOM", label: t("interviews.formats.zoom") },
              { value: "TEAMS", label: t("interviews.formats.teams") },
              { value: "OFFICE", label: t("interviews.formats.office") },
            ]}
            className="w-full"
            triggerClassName="h-10 text-xs font-medium"
          />
          <FieldError
            id="schedule-interview-format-error"
            message={fieldErrors.format}
          />
        </div>
      </div>

      {/* Meeting Link or Office Location */}
      <div className="space-y-1.5">
        <label
          htmlFor="schedule-interview-location"
          className="text-xs font-bold text-foreground flex items-center gap-1"
        >
          <LinkIcon
            className="h-3.5 w-3.5 text-muted-foreground"
            aria-hidden="true"
          />
          <span>
            {interviewFormat === "OFFICE"
              ? t("interviews.officeAddressLabel")
              : t("interviews.meetingUrlLabel")}
          </span>
        </label>
        <Input
          id="schedule-interview-location"
          type="text"
          maxLength={INTERVIEW_LOCATION_MAX_LENGTH}
          aria-invalid={Boolean(fieldErrors.linkOrLocation) || undefined}
          aria-describedby={
            fieldErrors.linkOrLocation
              ? "schedule-interview-location-error"
              : undefined
          }
          placeholder={
            interviewFormat === "OFFICE"
              ? t("interviews.placeholders.officeLocation")
              : t("interviews.placeholders.meetingUrl")
          }
          value={linkOrLocation}
          onChange={(e) => onLinkOrLocationChange(e.target.value)}
          disabled={disabled}
          className="h-10 rounded-md text-xs bg-background border-input"
        />
        <FieldError
          id="schedule-interview-location-error"
          message={fieldErrors.linkOrLocation}
        />
      </div>

      {/* Optional Google Maps Link for In-Person / Office Interviews */}
      {interviewFormat === "OFFICE" && (
        <div className="space-y-1.5">
          <label
            htmlFor="schedule-interview-map-url"
            className="text-xs font-bold text-foreground flex items-center gap-1"
          >
            <MapPin
              className="h-3.5 w-3.5 text-muted-foreground"
              aria-hidden="true"
            />
            <span>{t("interviews.officeMapUrlLabel")}</span>
          </label>
          <Input
            id="schedule-interview-map-url"
            type="url"
            maxLength={INTERVIEW_LOCATION_MAX_LENGTH}
            aria-invalid={Boolean(fieldErrors.locationMapUrl) || undefined}
            aria-describedby={
              fieldErrors.locationMapUrl
                ? "schedule-interview-map-url-error"
                : undefined
            }
            placeholder={t("interviews.placeholders.officeMapUrl")}
            value={locationMapUrl}
            onChange={(e) => onLocationMapUrlChange(e.target.value)}
            disabled={disabled}
            className="h-10 rounded-md text-xs bg-background border-input"
          />
          <FieldError
            id="schedule-interview-map-url-error"
            message={fieldErrors.locationMapUrl}
          />
        </div>
      )}
    </div>
  );
}
