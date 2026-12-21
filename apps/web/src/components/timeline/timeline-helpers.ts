import {
  APPLICATION_TIMELINE_ACTIONS,
  CANDIDATE_TIMELINE_ACTIONS,
  type OrganizationLocalizationSettings,
} from "@haihire/shared";
import type { ActivityEvent } from "@/lib/email-templates";
import { getOrgRoleLabel } from "@/lib/roles";
import { formatDate, formatDateTime, formatTime } from "@/lib/utils";

export type TimelineFilter =
  | "ALL"
  | "EMAIL"
  | "INTERVIEW"
  | "STAGE"
  | "PROFILE"
  | "DOCUMENT"
  | "APPLICATION"
  | "AI";

export const TIMELINE_PAGE_SIZE = 15;
export const TIMELINE_SERVER_LIMIT = 100;

const HIDDEN_TIMELINE_SUBTYPES = new Set([
  "PII_READ",
  "VIEW_PROFILE",
  "DOCUMENT_DOWNLOADED",
  "DOWNLOAD_DOCUMENT",
]);

const CANDIDATE_SCOPE_ACTIONS = new Set<string>(CANDIDATE_TIMELINE_ACTIONS);
const APPLICATION_SCOPE_ACTIONS = new Set<string>(APPLICATION_TIMELINE_ACTIONS);

const CANDIDATE_FIELD_I18N_KEYS: Record<string, string> = {
  firstName: "candidates.firstName",
  lastName: "candidates.lastName",
  displayName: "candidates.displayName",
  email: "candidates.email",
  phone: "candidates.phone",
  gender: "candidates.gender",
  dateOfBirth: "candidates.dateOfBirth",
  resumeFileName: "common.docTypes.resume",
  resumeUrl: "common.docTypes.resume",
};

export function getEventActionKey(event: ActivityEvent): string {
  const meta = (event.metadata || {}) as Record<string, unknown>;
  return String(meta.subType || meta.action || meta.accessType || "");
}

export function isVisibleTimelineEvent(
  event: ActivityEvent,
  isCandidateScope: boolean,
): boolean {
  const actionKey = getEventActionKey(event);
  if (HIDDEN_TIMELINE_SUBTYPES.has(actionKey)) {
    return false;
  }

  if (isCandidateScope) {
    if (event.type === "APPLIED") {
      return true;
    }
    if (
      event.type === "EMAIL_SENT" &&
      !(event as { applicationId?: string | null }).applicationId
    ) {
      return true;
    }
    return (
      event.type === "NOTE_ADDED" && CANDIDATE_SCOPE_ACTIONS.has(actionKey)
    );
  }

  if (event.type === "NOTE_ADDED") {
    return APPLICATION_SCOPE_ACTIONS.has(actionKey);
  }
  return true;
}

export function matchesTimelineFilter(
  event: ActivityEvent,
  filter: TimelineFilter,
): boolean {
  if (filter === "ALL") return true;
  const actionKey = getEventActionKey(event);

  switch (filter) {
    case "EMAIL":
      return event.type === "EMAIL_SENT";
    case "INTERVIEW":
      return (
        event.type === "INTERVIEW_SCHEDULED" ||
        event.type === "INTERVIEW_UPDATED" ||
        event.type === "SCORECARD_SUBMITTED" ||
        actionKey === "INTERVIEW_CANCELED" ||
        actionKey === "INTERVIEW_RESTORED"
      );
    case "STAGE":
      return (
        event.type === "STAGE_CHANGED" ||
        event.type === "APPLIED" ||
        actionKey === "APPLICATION_DELETED" ||
        actionKey === "APPLICATION_RESTORED"
      );
    case "PROFILE":
      return (
        actionKey === "CANDIDATE_CREATED" ||
        actionKey === "CANDIDATE_UPDATED" ||
        actionKey === "CANDIDATE_RESTORED"
      );
    case "DOCUMENT":
      return (
        actionKey === "CANDIDATE_DOCUMENT_UPLOADED" ||
        actionKey === "CANDIDATE_DOCUMENT_DELETED" ||
        actionKey === "APPLICATION_DOCUMENT_UPLOADED" ||
        actionKey === "APPLICATION_DOCUMENT_DELETED"
      );
    case "APPLICATION":
      return (
        event.type === "APPLIED" ||
        actionKey === "APPLICATION_DELETED" ||
        actionKey === "APPLICATION_RESTORED"
      );
    case "AI":
      return actionKey === "APPLICATION_AI_SCORED";
    default:
      return true;
  }
}

export function getStageChangedTarget(event: ActivityEvent): string | null {
  if (event.type !== "STAGE_CHANGED") return null;
  const meta = (event.metadata || {}) as Record<string, unknown>;
  if (typeof meta.toStage !== "string" || !meta.toStage.trim()) {
    return null;
  }
  return meta.toStage.trim().toUpperCase();
}

export function isFailedEmailEvent(event: ActivityEvent): boolean {
  if (event.type !== "EMAIL_SENT") return false;
  const meta = (event.metadata || {}) as Record<string, unknown>;
  return String(meta.status || "").toUpperCase() === "FAILED";
}

export function getImportSourceLabel(
  event: ActivityEvent,
  t: (key: string) => string,
): string | null {
  const meta = (event.metadata || {}) as Record<string, unknown>;
  const source = String(meta.source || "").toUpperCase();
  const importSource = String(meta.importSource || "").toUpperCase();
  if (source !== "CSV_IMPORT" && source !== "XLSX_IMPORT") return null;
  if (importSource === "XLSX" || source === "XLSX_IMPORT") {
    return t("timeline.sourceXlsxImport");
  }
  return t("timeline.sourceCsvImport");
}

export function localizeChangedFields(
  rawFields: unknown,
  t: (key: string) => string,
): string {
  if (!Array.isArray(rawFields) || rawFields.length === 0) {
    return "";
  }
  return rawFields
    .map((field) => {
      const fieldStr = String(field);
      const key = CANDIDATE_FIELD_I18N_KEYS[fieldStr];
      if (!key) return fieldStr;
      const translated = t(key);
      return translated && translated !== key ? translated : fieldStr;
    })
    .join(", ");
}

export function getTimelineFilterChipClass(isActive: boolean): string {
  return isActive
    ? "inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer bg-primary text-primary-foreground shadow-xs"
    : "inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer bg-muted text-muted-foreground hover:bg-accent hover:text-accent-foreground";
}

export function formatTimelineTimestamp(
  event: ActivityEvent,
  locOverrides: Partial<OrganizationLocalizationSettings>,
): string {
  const rawCreatedAt = (event as { createdAt?: string }).createdAt;
  if (rawCreatedAt) {
    return formatDateTime(rawCreatedAt, locOverrides, {
      includeSeconds: true,
    });
  }
  if (event.timestamp && /^\d{4}-\d{2}-\d{2}/.test(event.timestamp)) {
    return formatDateTime(event.timestamp, locOverrides, {
      includeSeconds: true,
    });
  }
  return event.timestamp || "";
}

export function buildLocalizedTimelineEvent(
  event: ActivityEvent,
  options: {
    candidateName?: string;
    locOverrides: Partial<OrganizationLocalizationSettings>;
    t: (key: string, params?: Record<string, string | number>) => string;
  },
): { title: string; description: string } {
  const { candidateName, locOverrides, t } = options;
  const meta = (event.metadata || {}) as Record<string, unknown>;
  const eventKey = isFailedEmailEvent(event)
    ? "EMAIL_FAILED"
    : getEventActionKey(event) || event.type;

  let fromStageLabel = meta.fromStage ? String(meta.fromStage) : "";
  let toStageLabel = meta.toStage ? String(meta.toStage) : "";
  if (fromStageLabel) {
    const stageKey = `pipeline.stages.${fromStageLabel.toLowerCase()}`;
    const trans = t(stageKey);
    if (trans && trans !== stageKey) fromStageLabel = trans;
  }
  if (toStageLabel) {
    const stageKey = `pipeline.stages.${toStageLabel.toLowerCase()}`;
    const trans = t(stageKey);
    if (trans && trans !== stageKey) toStageLabel = trans;
  }

  const scheduledIso = meta.scheduledAt ? String(meta.scheduledAt) : "";
  const resolvedDate =
    (meta.date as string) ||
    (scheduledIso ? formatDate(scheduledIso, "numeric", locOverrides) : "");
  const resolvedTime =
    (meta.time as string) ||
    (scheduledIso ? formatTime(scheduledIso, locOverrides) : "");

  const interpolationParams: Record<string, string | number> = {
    userName:
      (meta.userName as string) ||
      event.actorName ||
      getOrgRoleLabel("RECRUITER", t),
    interviewer:
      (meta.interviewer as string) ||
      event.actorName ||
      getOrgRoleLabel("INTERVIEWER", t),
    fromStage: fromStageLabel,
    toStage: toStageLabel,
    recipientName: (meta.recipientName as string) || event.actorName || "",
    recipientEmail: (meta.recipientEmail as string) || "",
    round: Number(meta.round) || 1,
    time: resolvedTime,
    date: resolvedDate,
    jobTitle: (meta.jobTitle as string) || "",
    fileName: (meta.fileName as string) || "",
    subject: (meta.subject as string) || "",
    candidateName: (meta.candidateName as string) || candidateName || "",
    score: typeof meta.overallScore === "number" ? meta.overallScore : 0,
    provider: (meta.provider as string) || "",
    modelId: (meta.modelId as string) || "",
    fields: localizeChangedFields(meta.changedFields, t),
  };

  const titleKey = `timeline.events.${eventKey}_title`;
  const descKey = `timeline.events.${eventKey}_desc`;
  const localizedTitle = t(titleKey, interpolationParams);
  const localizedDesc = t(descKey, interpolationParams);

  return {
    title:
      localizedTitle && localizedTitle !== titleKey
        ? localizedTitle
        : event.title,
    description:
      localizedDesc && localizedDesc !== descKey
        ? localizedDesc
        : event.description,
  };
}

export function resolveTimelineEventActor(
  event: ActivityEvent,
  t: (key: string) => string,
): { name: string; roleLabel: string | null } {
  const meta = (event.metadata || {}) as Record<string, unknown>;
  const isSystemActor =
    event.actorRole?.trim().toUpperCase() === "SYSTEM" ||
    (!event.actorRole && event.actorName?.trim().toLowerCase() === "system");
  const submittedBy =
    event.type === "SCORECARD_SUBMITTED" &&
    typeof meta.submittedBy === "string" &&
    meta.submittedBy.trim()
      ? meta.submittedBy.trim()
      : null;
  return {
    name: isSystemActor
      ? t("settings.auditLog.systemActor")
      : submittedBy || event.actorName || "",
    roleLabel:
      !isSystemActor && event.actorRole
        ? getOrgRoleLabel(event.actorRole, t)
        : null,
  };
}

export function mergeTimelinePages(
  pagesByNumber: Record<number, ActivityEvent[]>,
): ActivityEvent[] {
  const seen = new Set<string>();
  const merged: ActivityEvent[] = [];
  const pageNumbers = Object.keys(pagesByNumber)
    .map(Number)
    .sort((a, b) => a - b);
  for (const pageNum of pageNumbers) {
    for (const ev of pagesByNumber[pageNum] ?? []) {
      if (!seen.has(ev.id)) {
        seen.add(ev.id);
        merged.push(ev);
      }
    }
  }
  return merged;
}

export function upsertTimelinePage(
  prev: Record<number, ActivityEvent[]>,
  page: number,
  next: ActivityEvent[],
): Record<number, ActivityEvent[]> {
  const existing = prev[page];
  if (
    existing === next ||
    (existing !== undefined &&
      existing.length === next.length &&
      existing.every((ev, idx) => ev === next[idx]))
  ) {
    return prev;
  }
  return { ...prev, [page]: next };
}
