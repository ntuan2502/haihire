import { toInstant } from "../../common/date.util.ts";

export const MINUTE_MS = 60 * 1000;
export const HOUR_MS = 60 * MINUTE_MS;
export const DAY_MS = 24 * HOUR_MS;

/**
 * Resolves the seed time anchor.
 * Defaults to the current UTC hour start (so 7d/30d/90d charts and "today"
 * badges are always fresh on every seed run). Pass `overrideIso` for
 * deterministic unit tests or reproducible snapshots.
 */
export function resolveSeedAnchorMs(overrideIso?: string): number {
  if (overrideIso) {
    const parsed = Date.parse(overrideIso);
    if (!Number.isNaN(parsed)) {
      return parsed;
    }
  }
  const now = new Date();
  now.setUTCMinutes(0, 0, 0);
  return now.getTime();
}

export interface SeedClock {
  readonly anchorMs: number;
  now(): Date;
  msAgo(ms: number): Date;
  msFromNow(ms: number): Date;
  daysAgo(days: number, extraHours?: number): Date;
  daysFromNow(days: number, extraHours?: number): Date;
  hoursAgo(hours: number): Date;
  hoursFromNow(hours: number): Date;
  /**
   * Returns a Date strictly >= `floor` (plus `minOffsetMs`) and <= `ceiling` (default `anchorMs`).
   */
  clampBetween(
    candidate: Date,
    floor: Date,
    ceiling?: Date,
    minOffsetMs?: number,
  ): Date;
  /**
   * Returns a date formatted YYYY-MM-DD in UTC for a given offset in days from anchor.
   */
  dateKeyOffsetDays(daysOffset: number): string;
}

export function createSeedClock(overrideIso?: string): SeedClock {
  const anchorMs = resolveSeedAnchorMs(overrideIso);
  const clampBetween = (
    candidate: Date,
    floor: Date,
    ceiling: Date = new Date(anchorMs),
    minOffsetMs = 0,
  ): Date => {
    const minMs = floor.getTime() + minOffsetMs;
    const maxMs = Math.max(minMs, ceiling.getTime());
    const clamped = Math.min(Math.max(candidate.getTime(), minMs), maxMs);
    return toInstant(new Date(clamped));
  };

  return {
    anchorMs,
    now: () => toInstant(new Date(anchorMs)),
    msAgo: (ms) => toInstant(new Date(anchorMs - ms)),
    msFromNow: (ms) => toInstant(new Date(anchorMs + ms)),
    daysAgo: (days, extraHours = 0) =>
      toInstant(new Date(anchorMs - days * DAY_MS - extraHours * HOUR_MS)),
    daysFromNow: (days, extraHours = 0) =>
      toInstant(new Date(anchorMs + days * DAY_MS + extraHours * HOUR_MS)),
    hoursAgo: (hours) => toInstant(new Date(anchorMs - hours * HOUR_MS)),
    hoursFromNow: (hours) => toInstant(new Date(anchorMs + hours * HOUR_MS)),
    clampBetween,
    dateKeyOffsetDays: (daysOffset) =>
      new Date(anchorMs + daysOffset * DAY_MS).toISOString().split("T")[0],
  };
}

/**
 * Computes a causal timestamp `ratio` (0..1) of the way between `start` and `end`.
 */
export function interpolateInstant(
  start: Date,
  end: Date,
  ratio: number,
): Date {
  const clampedRatio = Math.max(0, Math.min(1, ratio));
  const span = Math.max(0, end.getTime() - start.getTime());
  return toInstant(new Date(start.getTime() + Math.round(span * clampedRatio)));
}
