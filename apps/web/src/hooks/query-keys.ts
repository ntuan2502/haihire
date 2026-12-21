import type {
  PlaceholderDataFunction,
  QueryClient,
} from "@tanstack/react-query";

function extractOrgIdFromQueryKey(
  queryKey: readonly unknown[] | undefined,
): string | null | undefined {
  if (!Array.isArray(queryKey)) return undefined;
  for (const segment of queryKey) {
    if (segment && typeof segment === "object" && "orgId" in segment) {
      return (segment as { orgId?: string | null }).orgId;
    }
  }
  return undefined;
}

/**
 * Replacement for TanStack `keepPreviousData` in multi-tenant list hooks.
 * Preserves previous page/filter results only while `orgId` matches; clears
 * immediately on organization switch or sign-out so stale tenant rows never flash.
 */
export function keepPreviousDataForSameOrg<TData>(
  currentOrgId?: string | null,
): PlaceholderDataFunction<TData> {
  return (previousData, previousQuery) => {
    if (!previousQuery) return undefined;
    const prevOrgId = extractOrgIdFromQueryKey(previousQuery.queryKey);
    if ((prevOrgId ?? null) !== (currentOrgId ?? null)) {
      return undefined;
    }
    return previousData;
  };
}

/**
 * Removes all organization-scoped tenant caches while preserving user-global
 * account caches (organization list, deleted orgs, personal security logs/sessions)
 * and unauthenticated public career jobs.
 */
export function clearTenantQueries(queryClient?: QueryClient | null): void {
  if (!queryClient) return;
  queryClient.removeQueries({
    predicate: (query) => {
      const key = query.queryKey;
      if (!Array.isArray(key) || key.length === 0) return false;
      const [root, sub] = key;
      if (root === "organization" && (sub === "my-all" || sub === "deleted")) {
        return false;
      }
      if (root === "auth" && (sub === "sessions" || sub === "security-logs")) {
        return false;
      }
      if (root === "jobs" && sub === "public-all-published") {
        return false;
      }
      return true;
    },
  });
}

export const queryKeys = {
  jobs: (orgId?: string | null, filters?: Record<string, unknown>) =>
    filters
      ? (["jobs", { orgId: orgId ?? null }, filters] as const)
      : (["jobs", { orgId: orgId ?? null }] as const),
  allJobs: (orgId?: string | null) =>
    ["jobs", "all", { orgId: orgId ?? null }] as const,
  openJobs: (orgId?: string | null) =>
    ["jobs", "open", { orgId: orgId ?? null }] as const,
  job: (id?: string | null, orgId?: string | null) =>
    ["jobs", id, { orgId: orgId ?? null }] as const,
  publicJobs: () => ["jobs", "public-all-published"] as const,
  jobStages: (jobId?: string | null, orgId?: string | null) =>
    ["jobs", "stages", jobId, { orgId: orgId ?? null }] as const,
  applications: (jobId?: string | null, orgId?: string | null) =>
    ["applications", { orgId: orgId ?? null, jobId }] as const,
  application: (id?: string | null, orgId?: string | null) =>
    ["applications", "detail", id, { orgId: orgId ?? null }] as const,
  applicationNotes: (applicationId?: string | null, orgId?: string | null) =>
    ["applications", "notes", applicationId, { orgId: orgId ?? null }] as const,
  applicationStats: (orgId?: string | null, timeRange?: string) =>
    timeRange
      ? ([
          "applications",
          "stats",
          { orgId: orgId ?? null, timeRange },
        ] as const)
      : (["applications", "stats", { orgId: orgId ?? null }] as const),
  paginatedApplications: (params?: Record<string, unknown>) =>
    [
      "applications",
      "paginated",
      { ...(params ?? {}), orgId: (params?.orgId as string | null) ?? null },
    ] as const,
  candidates: (orgId?: string | null, filters?: Record<string, unknown>) =>
    filters
      ? (["candidates", { orgId: orgId ?? null }, filters] as const)
      : (["candidates", { orgId: orgId ?? null }] as const),
  candidate: (id?: string | null, orgId?: string | null) =>
    ["candidates", id, { orgId: orgId ?? null }] as const,
  candidateNotes: (candidateId?: string | null, orgId?: string | null) =>
    ["candidates", "notes", candidateId, { orgId: orgId ?? null }] as const,
  candidateDuplicateCheck: (
    orgId?: string | null,
    params?: Record<string, unknown>,
  ) =>
    [
      "candidates",
      "check-duplicate",
      { orgId: orgId ?? null },
      params ?? {},
    ] as const,
  interviews: (params?: Record<string, unknown>) =>
    [
      "interviews",
      { ...(params ?? {}), orgId: (params?.orgId as string | null) ?? null },
    ] as const,
  interview: (id?: string | null, orgId?: string | null) =>
    ["interviews", "detail", id, { orgId: orgId ?? null }] as const,
  myOrg: (orgId?: string | null) =>
    ["organization", "my", { orgId: orgId ?? null }] as const,
  orgNavCounts: (orgId?: string | null) =>
    ["organization", "nav-counts", { orgId: orgId ?? null }] as const,
  myOrgs: () => ["organization", "my-all"] as const,
  deletedOrgs: (userId?: string | null) =>
    ["organization", "deleted", { userId: userId ?? null }] as const,
  trash: (
    orgId?: string | null,
    params?: string | { type?: string; page?: number; limit?: number },
  ) => {
    const normalized =
      typeof params === "string" ? { type: params } : (params ?? {});
    return [
      "trash",
      {
        orgId: orgId ?? null,
        ...(normalized.type ? { type: normalized.type } : {}),
        ...(normalized.page !== undefined ? { page: normalized.page } : {}),
        ...(normalized.limit !== undefined ? { limit: normalized.limit } : {}),
      },
    ] as const;
  },
  orgMembers: (orgId?: string | null) =>
    ["organization", "members", { orgId: orgId ?? null }] as const,
  orgInterviewers: (orgId?: string | null) =>
    ["organization", "interviewers", { orgId: orgId ?? null }] as const,
  inviteLinks: (orgId?: string | null, includeRevoked?: boolean) =>
    includeRevoked !== undefined
      ? ([
          "organization",
          "invite-links",
          { orgId: orgId ?? null, includeRevoked },
        ] as const)
      : (["organization", "invite-links", { orgId: orgId ?? null }] as const),
  inviteLinkUsages: (linkId: string, orgId?: string | null) =>
    [
      "organization",
      "invite-links",
      "usages",
      linkId,
      { orgId: orgId ?? null },
    ] as const,
  rolePermissionsMatrix: (orgId?: string | null) =>
    ["organization", "roles", "permissions", { orgId: orgId ?? null }] as const,
  myPermissions: (orgId?: string | null, role?: string | null) =>
    [
      "auth",
      "me",
      "permissions",
      { orgId: orgId ?? null, ...(role ? { role } : {}) },
    ] as const,
  userSessions: (userId?: string | null) =>
    ["auth", "sessions", { userId: userId ?? null }] as const,
  userSecurityLogs: (
    userId?: string | null,
    params?: Record<string, unknown>,
  ) =>
    [
      "auth",
      "security-logs",
      { userId: userId ?? null, ...(params ?? {}) },
    ] as const,
  auditLogs: (params?: Record<string, unknown>) =>
    [
      "organization",
      "audit-logs",
      { ...(params ?? {}), orgId: (params?.orgId as string | null) ?? null },
    ] as const,
  auditLogStats: (orgId?: string | null) =>
    ["organization", "audit-logs", "stats", { orgId: orgId ?? null }] as const,
  auditLogActors: (orgId?: string | null) =>
    ["organization", "audit-logs", "actors", { orgId: orgId ?? null }] as const,
  emailTemplates: (orgId?: string | null) =>
    ["email", "templates", { orgId: orgId ?? null }] as const,
  emailFlows: (orgId?: string | null) =>
    ["email", "flows", { orgId: orgId ?? null }] as const,
  emailSettings: (orgId?: string | null) =>
    ["email", "settings", { orgId: orgId ?? null }] as const,
  emailLogs: (params?: {
    orgId?: string | null;
    candidateId?: string | null;
    page?: number;
    limit?: number;
    search?: string;
    status?: string;
  }) =>
    [
      "email",
      "logs",
      { ...(params ?? {}), orgId: params?.orgId ?? null },
    ] as const,
  candidateActivities: (
    candidateId?: string | null,
    orgId?: string | null,
    page?: number,
    limit?: number,
  ) =>
    [
      "activities",
      "candidate",
      candidateId,
      { orgId: orgId ?? null, page, limit },
    ] as const,
  applicationActivities: (
    applicationId?: string | null,
    orgId?: string | null,
    page?: number,
    limit?: number,
  ) =>
    [
      "activities",
      "application",
      applicationId,
      { orgId: orgId ?? null, page, limit },
    ] as const,
  sourcingStats: (params?: {
    timeRange?: string;
    jobId?: string;
    orgId?: string | null;
  }) =>
    [
      "sourcing",
      "stats",
      { ...(params ?? {}), orgId: params?.orgId ?? null },
    ] as const,
  sourcingLinks: (params?: Record<string, unknown>) =>
    [
      "sourcing",
      "links",
      { ...(params ?? {}), orgId: (params?.orgId as string | null) ?? null },
    ] as const,
  sourcingLinkDetail: (
    id: string,
    params?: { timeRange?: string; orgId?: string | null },
  ) =>
    [
      "sourcing",
      "links",
      id,
      { ...(params ?? {}), orgId: params?.orgId ?? null },
    ] as const,
  sourcingAttributionLog: (params?: Record<string, unknown>) =>
    [
      "sourcing",
      "attribution-log",
      { ...(params ?? {}), orgId: (params?.orgId as string | null) ?? null },
    ] as const,
  webhookSettings: (orgId?: string | null) =>
    ["webhook-settings", { orgId: orgId ?? null }] as const,
  aiStatus: (orgId?: string | null) =>
    ["ai-settings", "status", { orgId: orgId ?? null }] as const,
  aiOverview: (orgId?: string | null) =>
    ["ai-settings", "overview", { orgId: orgId ?? null }] as const,
  webhookSetting: (id?: string | null, orgId?: string | null) =>
    ["webhook-settings", "detail", id, { orgId: orgId ?? null }] as const,
  notifications: (
    orgId?: string | null,
    userId?: string | null,
    params?: Record<string, unknown>,
  ) =>
    [
      "notifications",
      { orgId: orgId ?? null, userId: userId ?? null, ...(params ?? {}) },
    ] as const,
  notificationPreferences: (orgId?: string | null, userId?: string | null) =>
    [
      "notification-preferences",
      { orgId: orgId ?? null, userId: userId ?? null },
    ] as const,
};
