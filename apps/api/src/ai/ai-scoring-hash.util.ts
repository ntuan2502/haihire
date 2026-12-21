import { createHash } from "node:crypto";
import {
  normalizeJobScoringConfig,
  type AiScoreBreakdown,
} from "@haihire/shared";
import { stripHtmlTags } from "./ai-text.util.ts";

export interface ScoringHashInput {
  jobTitle?: string | null;
  jobDescription?: string | null;
  experienceLevel?: string | null;
  workplace?: string | null;
  scoringConfig?: unknown;
  resumeUrl?: string | null;
  resumeFileName?: string | null;
  coverLetter?: string | null;
  screeningAnswers?: unknown;
}

export function clampScoreInt(value: number, max = 100): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(max, Math.round(value)));
}

export function computeScoringInputHash(input: ScoringHashInput): string {
  const normalized = {
    jobTitle: (input.jobTitle ?? "").trim(),
    jobDescription: stripHtmlTags(input.jobDescription ?? ""),
    experienceLevel: input.experienceLevel ?? null,
    workplace: input.workplace ?? null,
    scoringConfig: input.scoringConfig
      ? normalizeJobScoringConfig(input.scoringConfig)
      : null,
    resumeUrl: (input.resumeUrl ?? "").trim(),
    resumeFileName: (input.resumeFileName ?? "").trim(),
    coverLetter: (input.coverLetter ?? "").trim(),
    screeningAnswers: Array.isArray(input.screeningAnswers)
      ? input.screeningAnswers
      : [],
  };
  return createHash("sha256")
    .update(JSON.stringify(normalized))
    .digest("hex")
    .slice(0, 32);
}

export function computeWeightedOverallScore(
  breakdown: AiScoreBreakdown,
  hasScreeningAnswers: boolean,
): number {
  const skills = clampScoreInt(breakdown.skills.score, 100);
  const experience = clampScoreInt(breakdown.experience.score, 100);
  const screening = clampScoreInt(breakdown.screening.score, 100);
  const presentation = clampScoreInt(breakdown.presentation.score, 100);

  const weighted = hasScreeningAnswers
    ? skills * 0.4 + experience * 0.3 + screening * 0.2 + presentation * 0.1
    : skills * 0.5 + experience * 0.4 + presentation * 0.1;

  return clampScoreInt(weighted, 100);
}

export function computeWeightedCriteriaScore(
  criteria: Array<{ weight: number; score: number; maxScore: number }>,
): number {
  if (criteria.length === 0) return 0;
  const totalWeight = criteria.reduce(
    (sum, item) => sum + Math.max(0, item.weight),
    0,
  );

  let weightedPctSum = 0;
  for (const item of criteria) {
    const safeMax = item.maxScore > 0 ? item.maxScore : 10;
    const clampedScore = Math.max(0, Math.min(safeMax, item.score));
    const pct = (clampedScore / safeMax) * 100;
    const weightShare =
      totalWeight > 0
        ? Math.max(0, item.weight) / totalWeight
        : 1 / criteria.length;
    weightedPctSum += pct * weightShare;
  }

  return clampScoreInt(weightedPctSum, 100);
}
