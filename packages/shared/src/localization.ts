import { canonicalizeTimezone, isValidIanaTimezone } from "./timezones";

export const SUPPORTED_ORG_LANGUAGES = ["vi", "en"] as const;
export type OrgLanguage = (typeof SUPPORTED_ORG_LANGUAGES)[number];

export const SUPPORTED_DATE_FORMATS = [
  "DD/MM/YYYY",
  "MM/DD/YYYY",
  "YYYY-MM-DD",
] as const;
export type DateFormat = (typeof SUPPORTED_DATE_FORMATS)[number];

export const SUPPORTED_TIME_FORMATS = ["24H", "12H"] as const;
export type TimeFormat = (typeof SUPPORTED_TIME_FORMATS)[number];

export const SUPPORTED_NAME_DISPLAY_ORDERS = [
  "LAST_FIRST",
  "FIRST_LAST",
] as const;
export type NameDisplayOrder = (typeof SUPPORTED_NAME_DISPLAY_ORDERS)[number];

export const SUPPORTED_CURRENCIES = [
  "VND",
  "USD",
  "EUR",
  "SGD",
  "JPY",
] as const;
export type CurrencyCode = (typeof SUPPORTED_CURRENCIES)[number];

export interface OrganizationLocalizationSettings {
  defaultLanguage: OrgLanguage;
  timezone: string;
  dateFormat: DateFormat;
  timeFormat: TimeFormat;
  nameDisplayOrder: NameDisplayOrder;
  defaultCurrency: CurrencyCode;
}

export const DEFAULT_ORG_LOCALIZATION: OrganizationLocalizationSettings = {
  defaultLanguage: "vi",
  timezone: "Asia/Ho_Chi_Minh",
  dateFormat: "DD/MM/YYYY",
  timeFormat: "24H",
  nameDisplayOrder: "LAST_FIRST",
  defaultCurrency: "VND",
};

function isOneOf<T extends string>(
  value: unknown,
  allowed: readonly T[],
): value is T {
  return (
    typeof value === "string" && (allowed as readonly string[]).includes(value)
  );
}

export type RawOrgLocalizationInput = Partial<
  Record<keyof OrganizationLocalizationSettings, unknown>
>;

/**
 * Resolves organization `nameDisplayOrder` with canonical default `"LAST_FIRST"`.
 */
export function resolveNameDisplayOrder(value?: unknown): NameDisplayOrder {
  return value === "FIRST_LAST"
    ? "FIRST_LAST"
    : DEFAULT_ORG_LOCALIZATION.nameDisplayOrder;
}

export function normalizeOrgLocalization(
  org?: RawOrgLocalizationInput | null,
): OrganizationLocalizationSettings {
  if (!org) return { ...DEFAULT_ORG_LOCALIZATION };
  return {
    defaultLanguage: isOneOf(org.defaultLanguage, SUPPORTED_ORG_LANGUAGES)
      ? org.defaultLanguage
      : DEFAULT_ORG_LOCALIZATION.defaultLanguage,
    timezone:
      typeof org.timezone === "string" && isValidIanaTimezone(org.timezone)
        ? canonicalizeTimezone(org.timezone)
        : DEFAULT_ORG_LOCALIZATION.timezone,
    dateFormat: isOneOf(org.dateFormat, SUPPORTED_DATE_FORMATS)
      ? org.dateFormat
      : DEFAULT_ORG_LOCALIZATION.dateFormat,
    timeFormat: isOneOf(org.timeFormat, SUPPORTED_TIME_FORMATS)
      ? org.timeFormat
      : DEFAULT_ORG_LOCALIZATION.timeFormat,
    nameDisplayOrder: isOneOf(
      org.nameDisplayOrder,
      SUPPORTED_NAME_DISPLAY_ORDERS,
    )
      ? org.nameDisplayOrder
      : DEFAULT_ORG_LOCALIZATION.nameDisplayOrder,
    defaultCurrency: isOneOf(org.defaultCurrency, SUPPORTED_CURRENCIES)
      ? org.defaultCurrency
      : DEFAULT_ORG_LOCALIZATION.defaultCurrency,
  };
}
