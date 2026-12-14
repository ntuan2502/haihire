import {
  APPLICATION_STAGES,
  ApplicationStage,
  VALID_APPLICATION_STAGE_TRANSITIONS,
  type PipelineStageItem,
} from "@haihire/shared";
import { useI18n, type TranslationKey } from "@/i18n";
import { DEFAULT_LOCALE } from "@/i18n/config";
import { getLocaleDictionary, translateFromDictionary } from "@/i18n/optional";
import { getActiveUiLocale } from "@/lib/localization-runtime";

export { VALID_APPLICATION_STAGE_TRANSITIONS };

export interface StageConfig {
  id: ApplicationStage;
  stageId?: string;
  label: string;
  actionLabel: string;
  stepNumber: number;
  // Dot indicator
  dotColor: string;
  // Progress/Pipeline bar fill
  barColor: string;
  // Badge on candidate cards/rows
  badgeBg: string;
  textColor: string;
  // Metric summary card (used in Dashboard & Job cards)
  cardBg: string;
  cardHover: string;
  cardBorder: string;
  // Interactive pill filter (used in Job details pipeline)
  activePill: string;
  pillBadge: string;
  // Action button (used for Quick Stage Transition)
  btnBg: string;
  btnHover: string;
}

export const STAGES_ORDER: ApplicationStage[] = [...APPLICATION_STAGES];

export const STAGE_CONFIG_MAP: Record<ApplicationStage, StageConfig> = {
  APPLIED: {
    id: "APPLIED",
    label: "New",
    actionLabel: "New",
    stepNumber: 1,
    dotColor: "bg-sky-500",
    barColor: "bg-sky-500",
    badgeBg:
      "bg-sky-50 text-sky-700 border-sky-200/80 dark:bg-sky-950/60 dark:text-sky-400 dark:border-sky-900/60",
    textColor: "text-sky-700 dark:text-sky-400",
    cardBg: "bg-sky-50 dark:bg-sky-950/60",
    cardHover: "hover:bg-sky-100/80 dark:hover:bg-sky-900/60",
    cardBorder: "border-sky-200/80 dark:border-sky-900/60",
    activePill:
      "bg-sky-50 text-sky-700 border-sky-300 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800",
    pillBadge: "bg-sky-100 text-sky-700 dark:bg-sky-900/60 dark:text-sky-300",
    btnBg: "bg-sky-600",
    btnHover: "hover:bg-sky-700",
  },
  SCREENING: {
    id: "SCREENING",
    label: "Screening",
    actionLabel: "Screening",
    stepNumber: 2,
    dotColor: "bg-purple-500",
    barColor: "bg-purple-500",
    badgeBg:
      "bg-purple-50 text-purple-700 border-purple-200/80 dark:bg-purple-950/60 dark:text-purple-400 dark:border-purple-900/60",
    textColor: "text-purple-700 dark:text-purple-400",
    cardBg: "bg-purple-50 dark:bg-purple-950/60",
    cardHover: "hover:bg-purple-100/80 dark:hover:bg-purple-900/60",
    cardBorder: "border-purple-200/80 dark:border-purple-900/60",
    activePill:
      "bg-purple-50 text-purple-700 border-purple-300 dark:bg-purple-950/60 dark:text-purple-300 dark:border-purple-800",
    pillBadge:
      "bg-purple-100 text-purple-700 dark:bg-purple-900/60 dark:text-purple-300",
    btnBg: "bg-purple-600",
    btnHover: "hover:bg-purple-700",
  },
  INTERVIEW: {
    id: "INTERVIEW",
    label: "Interview",
    actionLabel: "Interview",
    stepNumber: 3,
    dotColor: "bg-amber-500",
    barColor: "bg-amber-500",
    badgeBg:
      "bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-amber-950/60 dark:text-amber-400 dark:border-amber-900/60",
    textColor: "text-amber-700 dark:text-amber-400",
    cardBg: "bg-amber-50 dark:bg-amber-950/60",
    cardHover: "hover:bg-amber-100/80 dark:hover:bg-amber-900/60",
    cardBorder: "border-amber-200/80 dark:border-amber-900/60",
    activePill:
      "bg-amber-50 text-amber-700 border-amber-300 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800",
    pillBadge:
      "bg-amber-100 text-amber-700 dark:bg-amber-900/60 dark:text-amber-300",
    btnBg: "bg-amber-700",
    btnHover: "hover:bg-amber-800",
  },
  OFFER: {
    id: "OFFER",
    label: "Offer",
    actionLabel: "Offer",
    stepNumber: 4,
    dotColor: "bg-teal-500",
    barColor: "bg-teal-500",
    badgeBg:
      "bg-teal-50 text-teal-700 border-teal-200/80 dark:bg-teal-950/60 dark:text-teal-400 dark:border-teal-900/60",
    textColor: "text-teal-700 dark:text-teal-400",
    cardBg: "bg-teal-50 dark:bg-teal-950/60",
    cardHover: "hover:bg-teal-100/80 dark:hover:bg-teal-900/60",
    cardBorder: "border-teal-200/80 dark:border-teal-900/60",
    activePill:
      "bg-teal-50 text-teal-700 border-teal-300 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800",
    pillBadge:
      "bg-teal-100 text-teal-700 dark:bg-teal-900/60 dark:text-teal-300",
    btnBg: "bg-teal-600",
    btnHover: "hover:bg-teal-700",
  },
  HIRED: {
    id: "HIRED",
    label: "Hired",
    actionLabel: "Hired",
    stepNumber: 5,
    dotColor: "bg-emerald-500",
    barColor: "bg-emerald-500",
    badgeBg:
      "bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-400 dark:border-emerald-900/60",
    textColor: "text-emerald-700 dark:text-emerald-400",
    cardBg: "bg-emerald-50 dark:bg-emerald-950/60",
    cardHover: "hover:bg-emerald-100/80 dark:hover:bg-emerald-900/60",
    cardBorder: "border-emerald-200/80 dark:border-emerald-900/60",
    activePill:
      "bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800",
    pillBadge:
      "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/60 dark:text-emerald-300",
    btnBg: "bg-emerald-600",
    btnHover: "hover:bg-emerald-700",
  },
  REJECTED: {
    id: "REJECTED",
    label: "Rejected",
    actionLabel: "Reject",
    stepNumber: 6,
    dotColor: "bg-rose-500",
    barColor: "bg-rose-500",
    badgeBg:
      "bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-950/60 dark:text-rose-400 dark:border-rose-900/60",
    textColor: "text-rose-700 dark:text-rose-400",
    cardBg: "bg-rose-50 dark:bg-rose-950/60",
    cardHover: "hover:bg-rose-100/80 dark:hover:bg-rose-900/60",
    cardBorder: "border-rose-200/80 dark:border-rose-900/60",
    activePill:
      "bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800",
    pillBadge:
      "bg-rose-100 text-rose-700 dark:bg-rose-900/60 dark:text-rose-300",
    btnBg: "bg-rose-600",
    btnHover: "hover:bg-rose-700",
  },
};

export const PIPELINE_STAGES: StageConfig[] = STAGES_ORDER.map(
  (stage) => STAGE_CONFIG_MAP[stage],
);

/**
 * Get unified stage metadata (label, dot color, badge styles, cards, buttons)
 */
export function getStageInfo(
  stage?: ApplicationStage | string | null,
): StageConfig {
  if (stage && stage in STAGE_CONFIG_MAP) {
    return STAGE_CONFIG_MAP[stage as ApplicationStage];
  }
  return {
    id: "APPLIED",
    label: stage || "New",
    actionLabel: stage || "New",
    stepNumber: 1,
    dotColor: "bg-muted-foreground",
    barColor: "bg-muted-foreground",
    badgeBg: "bg-secondary text-secondary-foreground border-border",
    textColor: "text-muted-foreground",
    cardBg: "bg-muted/60",
    cardHover: "hover:bg-muted",
    cardBorder: "border-border",
    activePill: "bg-secondary text-secondary-foreground border-border",
    pillBadge: "bg-muted text-foreground",
    btnBg: "bg-primary",
    btnHover: "hover:bg-primary/90",
  };
}

/**
 * Hook to get unified stage metadata with localized label
 */
export function useStageInfo(
  stage?: ApplicationStage | string | null,
): StageConfig {
  const { t } = useI18n();
  const rawInfo = getStageInfo(stage);

  const stageKeyMap: Record<
    ApplicationStage,
    "applied" | "screening" | "interview" | "offer" | "hired" | "rejected"
  > = {
    APPLIED: "applied",
    SCREENING: "screening",
    INTERVIEW: "interview",
    OFFER: "offer",
    HIRED: "hired",
    REJECTED: "rejected",
  };

  const stageId = rawInfo.id as ApplicationStage;
  const translationKey = stageKeyMap[stageId];
  const localizedLabel = translationKey
    ? t(`pipeline.stages.${translationKey}` as const)
    : rawInfo.label;

  return {
    ...rawInfo,
    label: localizedLabel,
    actionLabel: localizedLabel,
  };
}

const STAGE_TRANSLATION_KEYS: Record<
  ApplicationStage,
  "applied" | "screening" | "interview" | "offer" | "hired" | "rejected"
> = {
  APPLIED: "applied",
  SCREENING: "screening",
  INTERVIEW: "interview",
  OFFER: "offer",
  HIRED: "hired",
  REJECTED: "rejected",
};

/**
 * Resolves a localized display label for an application stage.
 * Falls back to the raw stage code when a test mock returns the translation key verbatim.
 */
export function getStageLabel(
  stage: ApplicationStage | string | null | undefined,
  t: (key: string) => string,
): string {
  if (!stage) return "";
  const normalized = stage.trim().toUpperCase() as ApplicationStage;
  const suffix = STAGE_TRANSLATION_KEYS[normalized];
  if (!suffix) return stage;
  const key = `pipeline.stages.${suffix}`;
  const translated = t(key);
  return translated && translated !== key ? translated : stage;
}

/**
 * Hook to get pipeline stages with localized labels in order, or override with
 * per-job custom PipelineStageItem rows when provided.
 */
export function usePipelineStages(
  customStages?: PipelineStageItem[] | null,
): StageConfig[] {
  const { t } = useI18n();

  if (customStages && customStages.length > 0) {
    return [...customStages]
      .sort((a, b) => a.orderIndex - b.orderIndex)
      .map((custom, idx) => {
        const base = STAGE_CONFIG_MAP[custom.category];
        return {
          ...base,
          stageId: custom.id,
          label: custom.name,
          actionLabel: custom.name,
          stepNumber: idx + 1,
        };
      });
  }

  return STAGES_ORDER.map((stage) => {
    const raw = STAGE_CONFIG_MAP[stage];
    const key = STAGE_TRANSLATION_KEYS[stage];
    const localizedLabel = key
      ? t(`pipeline.stages.${key}` as const)
      : raw.label;
    return {
      ...raw,
      label: localizedLabel,
      actionLabel: localizedLabel,
    };
  });
}

/**
 * Check whether an application stage transition is valid according to the ATS state machine.
 *
 * Rules:
 * - from === to -> true (no-op)
 * - Otherwise, must be in VALID_APPLICATION_STAGE_TRANSITIONS[from]
 */
export function canTransition(
  from?: ApplicationStage | string | null,
  to?: ApplicationStage | string | null,
): boolean {
  if (!from || !to) return false;
  if (from === to) return true;
  const allowed = VALID_APPLICATION_STAGE_TRANSITIONS[from as ApplicationStage];
  return allowed ? allowed.includes(to as ApplicationStage) : false;
}

function resolveTransitionMessage(
  key:
    | "pipeline.tooltips.cannotMoveHired"
    | "pipeline.tooltips.cannotMoveRejected"
    | "pipeline.tooltips.invalidTransition",
  params: { from: string; to: string },
  fallback: string,
  t?: (key: string, params?: Record<string, string | number>) => string,
): string {
  if (t) {
    try {
      const msg = t(key, params);
      if (msg && msg !== key) return msg;
    } catch {
      // Fallback to active dictionary / English default
    }
  }
  const activeLocale = getActiveUiLocale() ?? DEFAULT_LOCALE;
  if (getLocaleDictionary(activeLocale)) {
    const translated = translateFromDictionary(
      activeLocale,
      key as TranslationKey,
      params,
    );
    if (translated && translated !== key) {
      return translated;
    }
  }
  return fallback;
}

/**
 * Get human-readable localized reason why an application stage transition is disabled.
 */
export function getTransitionDisabledReason(
  from?: ApplicationStage | string | null,
  to?: ApplicationStage | string | null,
  t?: (key: string, params?: Record<string, string | number>) => string,
): string {
  if (!from || !to || from === to) return "";
  const fromStage = from as ApplicationStage;
  const toStage = to as ApplicationStage;
  const fromLabel = t ? getStageLabel(fromStage, t) : fromStage;
  const toLabel = t ? getStageLabel(toStage, t) : toStage;

  if (fromStage === "HIRED") {
    return resolveTransitionMessage(
      "pipeline.tooltips.cannotMoveHired",
      { from: fromLabel, to: toLabel },
      `Candidate is Hired and cannot transition to ${toLabel}`,
      t,
    );
  }

  if (fromStage === "REJECTED") {
    return resolveTransitionMessage(
      "pipeline.tooltips.cannotMoveRejected",
      { from: fromLabel, to: toLabel },
      `Candidate is Rejected. Reopen to Applied, Screening, or Interview before moving to ${toLabel}`,
      t,
    );
  }

  return resolveTransitionMessage(
    "pipeline.tooltips.invalidTransition",
    { from: fromLabel, to: toLabel },
    `Cannot transition from ${fromLabel} to ${toLabel}`,
    t,
  );
}
