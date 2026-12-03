import { ORG_SUMMARY_SELECT } from "../organizations/organization-logo.util";

export const ORG_CORE_SELECT = {
  ...ORG_SUMMARY_SELECT,
  createdAt: true,
} as const;

export const ORG_PUBLIC_SELECT = {
  id: true,
  name: true,
  slug: true,
  logoObjectKey: true,
  logoUpdatedAt: true,
  defaultLanguage: true,
  timezone: true,
  dateFormat: true,
  timeFormat: true,
  nameDisplayOrder: true,
  defaultCurrency: true,
  createdAt: true,
} as const;
