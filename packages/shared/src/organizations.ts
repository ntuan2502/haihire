export { Role } from "./permissions";
export type { Role as RoleType } from "./permissions";
export * from "./timezones";
export * from "./localization";
export * from "./users";

import type { Role } from "./permissions";
import type {
  CurrencyCode,
  DateFormat,
  NameDisplayOrder,
  OrgLanguage,
  TimeFormat,
} from "./localization";
import {
  ALLOWED_IMAGE_EXTENSIONS,
  ALLOWED_IMAGE_MIME_TYPES,
  MAX_IMAGE_FILE_SIZE_BYTES,
} from "./constants";

export const InviteStatus = {
  ACTIVE: "ACTIVE",
  EXPIRED: "EXPIRED",
  REVOKED: "REVOKED",
} as const;
export type InviteStatus = (typeof InviteStatus)[keyof typeof InviteStatus];

export const MAX_ORG_LOGO_SIZE_BYTES = MAX_IMAGE_FILE_SIZE_BYTES;

export const ALLOWED_ORG_LOGO_MIME_TYPES = ALLOWED_IMAGE_MIME_TYPES;

export const ALLOWED_ORG_LOGO_EXTENSIONS = ALLOWED_IMAGE_EXTENSIONS;

export interface Organization {
  id: string;
  name: string;
  slug: string;
  ownerId?: string | null;
  logoUrl?: string | null;
  defaultLanguage?: OrgLanguage;
  timezone?: string;
  dateFormat?: DateFormat;
  timeFormat?: TimeFormat;
  nameDisplayOrder?: NameDisplayOrder;
  defaultCurrency?: CurrencyCode;
  rejectedApplicationRetentionDays?: number;
  createdAt: string;
}

export type InviteType = "EMAIL" | "LINK";

export type DerivedInviteStatus =
  "PENDING" | "ACTIVE" | "ACCEPTED" | "LIMIT_REACHED" | "EXPIRED" | "REVOKED";

export interface InviteLinkUsageItem {
  id: string;
  userId: string | null;
  userName: string;
  userEmail: string;
  userAvatarUrl?: string | null;
  usedAt: string;
}

export interface InviteLink {
  id: string;
  token: string;
  organizationId: string;
  organizationName: string;
  organizationSlug: string;
  role: Role;
  invitedEmail?: string | null;
  inviteType?: InviteType;
  expiresInDays: number | null;
  expiresAt: string | null;
  maxUses: number | null;
  usesCount: number;
  createdById: string;
  createdByName: string;
  status: InviteStatus;
  derivedStatus?: DerivedInviteStatus;
  recentUsages?: InviteLinkUsageItem[];
  createdAt: string;
}

export interface PublicInvitePreview {
  valid: boolean;
  token?: string;
  role?: string;
  organization?: {
    id: string;
    name: string;
    slug: string;
    logoUrl?: string | null;
  };
  createdByName?: string;
  expiresAt?: string | null;
  isEmailRestricted?: boolean;
  maskedInvitedEmail?: string | null;
  emailMismatch?: boolean;
  code?: string;
  message?: string;
}

export interface OrganizationNavCounts {
  jobs?: number;
  candidates?: number;
  applications?: number;
  interviews?: number;
  sourcing?: number;
}
