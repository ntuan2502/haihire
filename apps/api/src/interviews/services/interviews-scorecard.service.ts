import { Injectable } from "@nestjs/common";
import type {
  InterviewRecommendation,
  InterviewScorecardEditHistoryEntry,
} from "@haihire/shared";

const SCORECARD_EDIT_HISTORY_MAX_ENTRIES = 20;

const SCORABLE_NUMERIC_FIELDS = [
  "overallRating",
  "technicalScore",
  "communicationScore",
  "cultureScore",
  "problemSolvingScore",
] as const;

function toObjectRecord(raw: unknown): Record<string, unknown> | null {
  if (!raw) return null;
  if (typeof raw === "string") {
    try {
      const parsed: unknown = JSON.parse(raw);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : null;
    } catch {
      return null;
    }
  }
  if (typeof raw === "object" && !Array.isArray(raw)) {
    return raw as Record<string, unknown>;
  }
  return null;
}

function normalizeOptionalString(val: unknown): string | undefined {
  if (typeof val !== "string") return undefined;
  const trimmed = val.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function normalizeOptionalScore(val: unknown): number | undefined {
  return typeof val === "number" && Number.isFinite(val) ? val : undefined;
}

function parseEditHistory(raw: unknown): InterviewScorecardEditHistoryEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (entry): entry is InterviewScorecardEditHistoryEntry =>
      Boolean(entry) &&
      typeof entry === "object" &&
      typeof (entry as { editedAt?: unknown }).editedAt === "string" &&
      typeof (entry as { overallRating?: unknown }).overallRating ===
        "number" &&
      typeof (entry as { recommendation?: unknown }).recommendation ===
        "string",
  );
}

@Injectable()
export class InterviewsScorecardService {
  /**
   * Serializes scorecard data to a JSON string or returns null.
   */
  serializeScorecard(scorecard: unknown): string | null {
    if (scorecard === undefined || scorecard === null) {
      return null;
    }
    if (typeof scorecard === "string") {
      return scorecard;
    }
    try {
      return JSON.stringify(scorecard);
    } catch {
      return null;
    }
  }

  /**
   * Safely parses a scorecard JSON string or returns null.
   */
  parseScorecard<T = Record<string, unknown>>(
    scorecardStr: string | null,
  ): T | null {
    if (!scorecardStr) return null;
    try {
      return JSON.parse(scorecardStr) as T;
    } catch {
      return null;
    }
  }

  /**
   * Merges incoming scorecard submission with server-enforced attribution and
   * appends the previous snapshot into `editHistory` when any scored field changes.
   */
  mergeScorecardWithAuditHistory(
    existingRaw: unknown,
    incomingRaw: unknown,
    actor?: { id?: string; name?: string | null },
  ): Record<string, unknown> | null {
    const incoming = toObjectRecord(incomingRaw);
    if (!incoming) return null;

    const existing = toObjectRecord(existingRaw);
    const nowIso = new Date().toISOString();

    const sanitizedIncoming: Record<string, unknown> = { ...incoming };
    delete sanitizedIncoming.editHistory;
    delete sanitizedIncoming.submittedById;
    delete sanitizedIncoming.submittedByName;
    delete sanitizedIncoming.submittedAt;
    delete sanitizedIncoming.updatedAt;

    const incomingFeedback = normalizeOptionalString(
      sanitizedIncoming.feedback,
    );
    if (incomingFeedback !== undefined) {
      sanitizedIncoming.feedback = incomingFeedback;
    } else {
      delete sanitizedIncoming.feedback;
    }

    const submittedById =
      typeof existing?.submittedById === "string"
        ? existing.submittedById
        : (actor?.id ?? null);
    const submittedByName =
      normalizeOptionalString(existing?.submittedByName) ??
      normalizeOptionalString(existing?.evaluatedBy) ??
      normalizeOptionalString(actor?.name) ??
      null;
    const submittedAt =
      normalizeOptionalString(existing?.submittedAt) ??
      normalizeOptionalString(existing?.evaluatedAt) ??
      nowIso;

    let editHistory = parseEditHistory(existing?.editHistory);

    if (existing) {
      const numericChanged = SCORABLE_NUMERIC_FIELDS.some(
        (field) =>
          normalizeOptionalScore(existing[field]) !==
          normalizeOptionalScore(sanitizedIncoming[field]),
      );
      const recommendationChanged =
        existing.recommendation !== sanitizedIncoming.recommendation;
      const feedbackChanged =
        normalizeOptionalString(existing.feedback) !== incomingFeedback;

      if (numericChanged || recommendationChanged || feedbackChanged) {
        const snapshot: InterviewScorecardEditHistoryEntry = {
          editedAt: nowIso,
          editedById: actor?.id ?? null,
          editedByName:
            normalizeOptionalString(actor?.name) ??
            normalizeOptionalString(existing.evaluatedBy) ??
            null,
          overallRating: normalizeOptionalScore(existing.overallRating) ?? 0,
          recommendation:
            (existing.recommendation as InterviewRecommendation) || "NEUTRAL",
        };
        const prevTech = normalizeOptionalScore(existing.technicalScore);
        if (prevTech !== undefined) snapshot.technicalScore = prevTech;
        const prevComm = normalizeOptionalScore(existing.communicationScore);
        if (prevComm !== undefined) snapshot.communicationScore = prevComm;
        const prevCulture = normalizeOptionalScore(existing.cultureScore);
        if (prevCulture !== undefined) snapshot.cultureScore = prevCulture;
        const prevProblem = normalizeOptionalScore(
          existing.problemSolvingScore,
        );
        if (prevProblem !== undefined)
          snapshot.problemSolvingScore = prevProblem;
        const prevFeedback = normalizeOptionalString(existing.feedback);
        if (prevFeedback !== undefined) snapshot.feedback = prevFeedback;

        editHistory = [...editHistory, snapshot].slice(
          -SCORECARD_EDIT_HISTORY_MAX_ENTRIES,
        );
      }
    }

    const evaluatedBy =
      normalizeOptionalString(actor?.name) ??
      normalizeOptionalString(sanitizedIncoming.evaluatedBy) ??
      normalizeOptionalString(existing?.evaluatedBy);

    return {
      ...sanitizedIncoming,
      ...(evaluatedBy ? { evaluatedBy } : {}),
      evaluatedAt: nowIso,
      submittedById,
      submittedByName,
      submittedAt,
      updatedAt: nowIso,
      editHistory,
    };
  }
}
