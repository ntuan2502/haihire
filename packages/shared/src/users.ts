import type {
  CurrencyCode,
  DateFormat,
  NameDisplayOrder,
  OrgLanguage,
  TimeFormat,
} from "./localization";
import type { Organization } from "./organizations";
import type { Role } from "./permissions";
import type { UserAvatarSource } from "./schemas/auth.schema";

export type {
  CurrencyCode,
  DateFormat,
  NameDisplayOrder,
  OrgLanguage,
  TimeFormat,
};

export interface UpdateUserPreferencesPayload {
  preferredLanguage?: OrgLanguage | null;
  preferredTimezone?: string | null;
}

export interface UpdateUserProfilePayload {
  firstName: string;
  lastName: string;
}

export interface User {
  id: string;
  email: string;
  firstName?: string | null;
  lastName?: string | null;
  /** Computed display name formatted per organization `nameDisplayOrder`. */
  name: string;
  role: Role;
  isOwner?: boolean;
  avatarUrl?: string | null;
  avatarSource?: UserAvatarSource;
  preferredLanguage?: OrgLanguage | null;
  preferredTimezone?: string | null;
  emailVerified?: boolean;
  emailVerifiedAt?: string | null;
  organizationId?: string | null;
  organization?: Organization | null;
  createdAt: string;
}
