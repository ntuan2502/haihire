export function toTimestamp(val: unknown): number {
  if (!val) return 0;
  if (typeof val === "number") return val;
  if (val instanceof Date) return val.getTime();
  if (typeof val === "object" && val !== null && "epochMilliseconds" in val) {
    return Number(
      (val as { epochMilliseconds: number | bigint }).epochMilliseconds,
    );
  }
  const parsed = new Date(String(val)).getTime();
  return Number.isNaN(parsed) ? 0 : parsed;
}
export function toInstant(d: Date | number = Date.now()): Date {
  const ms = typeof d === "number" ? d : d.getTime();
  return new Date(ms);
}

/**
 * Formats a Date or ISO-compatible string as a `YYYY-MM-DD` key, or `null` when invalid.
 */
export function toIsoDateKey(raw?: Date | string | null): string | null {
  if (!raw) return null;
  const d = raw instanceof Date ? raw : new Date(raw);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}
