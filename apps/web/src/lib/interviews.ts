export interface InterviewScorecard {
  overallRating: number; // 1 - 5
  recommendation: "STRONG_YES" | "YES" | "NEUTRAL" | "NO" | "STRONG_NO";
  technicalScore?: number; // 1 - 5
  communicationScore?: number; // 1 - 5
  cultureScore?: number; // 1 - 5
  problemSolvingScore?: number; // 1 - 5
  feedback?: string;
  evaluatedBy?: string;
  evaluatedAt?: string;
}

import {
  type InterviewType,
  INTERVIEW_TYPES,
  type InterviewFormat,
  INTERVIEW_FORMATS,
} from "@/types";
import type { TranslationKey } from "@/i18n";
import { DEFAULT_LOCALE } from "@/i18n/config";
import { getLocaleDictionary, translateFromDictionary } from "@/i18n/optional";
import { getActiveUiLocale } from "@/lib/localization-runtime";

export {
  type InterviewType,
  INTERVIEW_TYPES,
  type InterviewFormat,
  INTERVIEW_FORMATS,
};

export const INTERVIEW_TYPE_OPTIONS: {
  value: InterviewType;
  labelKey: string;
}[] = [
  { value: "HR_SCREENING", labelKey: "interviews.types.hrScreening" },
  { value: "TECHNICAL", labelKey: "interviews.types.technical" },
  { value: "CULTURE_FIT", labelKey: "interviews.types.cultureFit" },
  { value: "FINAL_ROUND", labelKey: "interviews.types.finalRound" },
  { value: "ASSESSMENT", labelKey: "interviews.types.assessment" },
];

export function normalizeInterviewType(rawType?: string | null): InterviewType {
  switch (rawType) {
    case "HR_SCREENING":
      return "HR_SCREENING";
    case "TECHNICAL":
      return "TECHNICAL";
    case "CULTURE_FIT":
      return "CULTURE_FIT";
    case "FINAL_ROUND":
      return "FINAL_ROUND";
    case "ASSESSMENT":
      return "ASSESSMENT";
    default:
      return "TECHNICAL";
  }
}

export function getInterviewTypeLabel(
  type?: string | null,
  t?: (key: TranslationKey, params?: Record<string, string | number>) => string,
): string {
  if (!type) return "";
  if (!t) return type;

  switch (type) {
    case "HR_SCREENING":
      return t("interviews.types.hrScreening");
    case "TECHNICAL":
      return t("interviews.types.technical");
    case "CULTURE_FIT":
      return t("interviews.types.cultureFit");
    case "FINAL_ROUND":
      return t("interviews.types.finalRound");
    case "ASSESSMENT":
      return t("interviews.types.assessment");
    default:
      return type;
  }
}

export function getRecommendationLabel(
  rec?: string | null,
  t?: (key: TranslationKey, params?: Record<string, string | number>) => string,
): string {
  if (!rec) return "";
  const key = rec.toUpperCase();
  const recommendationMap: Record<
    string,
    { i18nKey: TranslationKey; fallback: string }
  > = {
    STRONG_YES: {
      i18nKey: "interviews.recommendations.strongYes",
      fallback: "Strong Yes",
    },
    YES: {
      i18nKey: "interviews.recommendations.yes",
      fallback: "Yes",
    },
    NEUTRAL: {
      i18nKey: "interviews.recommendations.neutral",
      fallback: "Neutral",
    },
    NO: {
      i18nKey: "interviews.recommendations.no",
      fallback: "No",
    },
    STRONG_NO: {
      i18nKey: "interviews.recommendations.strongNo",
      fallback: "Strong No",
    },
  };
  const entry = recommendationMap[key];
  if (!entry) return rec;
  if (t) {
    return t(entry.i18nKey);
  }
  const activeLocale = getActiveUiLocale() ?? DEFAULT_LOCALE;
  if (getLocaleDictionary(activeLocale)) {
    const translated = translateFromDictionary(activeLocale, entry.i18nKey);
    if (translated && translated !== entry.i18nKey) {
      return translated;
    }
  }
  return entry.fallback;
}

export interface ScheduledInterviewInfo {
  id?: string;
  applicationId?: string;
  scheduledAt: string; // UTC ISO-8601
  type: InterviewType;
  format: InterviewFormat;
  linkOrLocation: string;
  locationMapUrl?: string | null;
  interviewer: string;
  interviewerId?: string | null;
  notes?: string;
  round?: number;
  scorecard?: InterviewScorecard;
}

function toIsoStringSafe(value?: string | Date | null): string {
  if (!value) return "";
  const dt = value instanceof Date ? value : new Date(value);
  return isNaN(dt.getTime()) ? "" : dt.toISOString();
}

/**
 * Extract interviews from an application's structured interviews array.
 */
export function getInterviewsFromApplication(
  app?: {
    interviews?: Array<{
      id?: string;
      applicationId?: string;
      scheduledAt?: string | Date;
      type?: InterviewType | string;
      format?: InterviewFormat | string;
      linkOrLocation: string;
      locationMapUrl?: string | null;
      interviewer: string;
      interviewerId?: string | null;
      round?: number;
      scorecard?: InterviewScorecard | string | null;
      notes?: string | null;
    }> | null;
    notes?: string | null;
  } | null,
): ScheduledInterviewInfo[] {
  if (!app) return [];

  if (
    app.interviews &&
    Array.isArray(app.interviews) &&
    app.interviews.length > 0
  ) {
    const list: ScheduledInterviewInfo[] = app.interviews.map((inv) => {
      let scorecard: InterviewScorecard | undefined;
      if (inv.scorecard) {
        if (typeof inv.scorecard === "string") {
          try {
            scorecard = JSON.parse(inv.scorecard);
          } catch {
            scorecard = undefined;
          }
        } else if (typeof inv.scorecard === "object") {
          scorecard = inv.scorecard as InterviewScorecard;
        }
      }

      return {
        id: inv.id,
        applicationId: inv.applicationId,
        scheduledAt: toIsoStringSafe(inv.scheduledAt),
        type: normalizeInterviewType(inv.type),
        format: (inv.format as InterviewFormat) || "MEET",
        linkOrLocation: inv.linkOrLocation,
        locationMapUrl: inv.locationMapUrl || undefined,
        interviewer: inv.interviewer,
        interviewerId: inv.interviewerId,
        notes: inv.notes || undefined,
        round: inv.round,
        scorecard,
      };
    });

    list.sort((a, b) => {
      const msA = a.scheduledAt ? new Date(a.scheduledAt).getTime() : 0;
      const msB = b.scheduledAt ? new Date(b.scheduledAt).getTime() : 0;
      return msB - msA;
    });

    return list;
  }

  return [];
}

/**
 * Get latest/upcoming interview for an application
 */
export function getLatestInterviewFromApplication(
  app?: {
    interviews?: Array<{
      id?: string;
      applicationId?: string;
      scheduledAt?: string | Date;
      type?: InterviewType | string;
      format?: InterviewFormat | string;
      linkOrLocation: string;
      locationMapUrl?: string | null;
      interviewer: string;
      round?: number;
      scorecard?: InterviewScorecard | string | null;
      notes?: string | null;
    }> | null;
    notes?: string | null;
  } | null,
): ScheduledInterviewInfo | null {
  const all = getInterviewsFromApplication(app);
  if (!all.length) return null;
  const nowMs = Date.now();
  const upcomingList = all.filter(
    (item) => item.scheduledAt && new Date(item.scheduledAt).getTime() >= nowMs,
  );
  if (upcomingList.length > 0) {
    return upcomingList[upcomingList.length - 1];
  }
  return all[0];
}

export interface ResolvedSendEmailInterviewDetails {
  scheduledAt?: string;
  format?: string;
  linkOrLocation?: string;
  locationMapUrl?: string;
  interviewer?: string;
}

/**
 * Resolve the latest or upcoming interview details into SendEmailModal's input shape.
 */
export function resolveLatestInterviewDetails(
  app?: Parameters<typeof getLatestInterviewFromApplication>[0],
): ResolvedSendEmailInterviewDetails | undefined {
  const latest = getLatestInterviewFromApplication(app);
  if (!latest) return undefined;
  return {
    scheduledAt: latest.scheduledAt || undefined,
    format: latest.format || undefined,
    linkOrLocation: latest.linkOrLocation || undefined,
    locationMapUrl: latest.locationMapUrl || undefined,
    interviewer: latest.interviewer || undefined,
  };
}
