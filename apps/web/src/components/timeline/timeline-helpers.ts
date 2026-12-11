import type { ActivityEvent } from "@/lib/email-templates";

export type TimelineFilter =
  | "ALL"
  | "EMAIL"
  | "INTERVIEW"
  | "STAGE"
  | "PROFILE"
  | "DOCUMENT"
  | "APPLICATION";

export const TIMELINE_PAGE_SIZE = 15;

const HIDDEN_TIMELINE_SUBTYPES = new Set([
  "PII_READ",
  "VIEW_PROFILE",
  "DOCUMENT_DOWNLOADED",
  "DOWNLOAD_DOCUMENT",
]);

const CANDIDATE_SCOPE_ACTIONS = new Set([
  "CANDIDATE_CREATED",
  "CANDIDATE_UPDATED",
  "CANDIDATE_RESTORED",
  "CANDIDATE_DOCUMENT_UPLOADED",
  "CANDIDATE_DOCUMENT_DELETED",
  "APPLICATION_DELETED",
  "APPLICATION_RESTORED",
]);

const CANDIDATE_FIELD_I18N_KEYS: Record<string, string> = {
  firstName: "candidates.firstName",
  lastName: "candidates.lastName",
  displayName: "candidates.displayName",
  email: "candidates.email",
  phone: "candidates.phone",
  gender: "candidates.gender",
  dateOfBirth: "candidates.dateOfBirth",
  resumeFileName: "common.docTypes.resume",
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
    return (
      event.type === "NOTE_ADDED" && CANDIDATE_SCOPE_ACTIONS.has(actionKey)
    );
  }

  if (
    event.type === "NOTE_ADDED" &&
    actionKey !== "APPLICATION_DELETED" &&
    actionKey !== "APPLICATION_RESTORED"
  ) {
    return false;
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
        event.type === "SCORECARD_SUBMITTED"
      );
    case "STAGE":
      return event.type === "STAGE_CHANGED" || event.type === "APPLIED";
    case "PROFILE":
      return (
        actionKey === "CANDIDATE_CREATED" ||
        actionKey === "CANDIDATE_UPDATED" ||
        actionKey === "CANDIDATE_RESTORED"
      );
    case "DOCUMENT":
      return (
        actionKey === "CANDIDATE_DOCUMENT_UPLOADED" ||
        actionKey === "CANDIDATE_DOCUMENT_DELETED"
      );
    case "APPLICATION":
      return (
        event.type === "APPLIED" ||
        actionKey === "APPLICATION_DELETED" ||
        actionKey === "APPLICATION_RESTORED"
      );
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
