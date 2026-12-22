"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  organizationsApi,
  authApi,
  type AuditLogsQueryParams,
} from "@/lib/api";
import { useAuth } from "@/context/auth-context";
import type {
  Organization,
  User,
  InviteLink,
  InviteLinkUsageItem,
} from "@/types";
import type {
  Role,
  Permission,
  OrganizationLocalizationSettings,
  DeletedOrganizationItem,
  OrganizationNavCounts,
} from "@haihire/shared";
import {
  clearTenantQueries,
  keepPreviousDataForSameOrg,
  queryKeys,
} from "./query-keys";

export function useOrgNavCounts(options?: { enabled?: boolean }) {
  const { user } = useAuth();
  return useQuery<OrganizationNavCounts>({
    queryKey: queryKeys.orgNavCounts(user?.organizationId),
    queryFn: () => organizationsApi.getNavCounts(),
    enabled: Boolean(user?.organizationId) && (options?.enabled ?? true),
    staleTime: 30_000,
  });
}

export function useMyOrg(options?: { enabled?: boolean }) {
  const { user } = useAuth();
  return useQuery<Organization | null>({
    queryKey: queryKeys.myOrg(user?.organizationId),
    queryFn: () => organizationsApi.getMyOrg(),
    enabled: Boolean(user?.organizationId) && (options?.enabled ?? true),
    initialData: () =>
      user?.organization &&
      (!user.organizationId || user.organization.id === user.organizationId)
        ? user.organization
        : undefined,
  });
}

export function useMyOrgs(options?: { enabled?: boolean }) {
  return useQuery<Organization[]>({
    queryKey: queryKeys.myOrgs(),
    queryFn: () => organizationsApi.getMyOrgs(),
    enabled: options?.enabled ?? true,
  });
}

export function useDeletedOrgs(options?: { enabled?: boolean }) {
  const { user } = useAuth();
  return useQuery<DeletedOrganizationItem[]>({
    queryKey: queryKeys.deletedOrgs(user?.id ?? null),
    queryFn: () => organizationsApi.getDeletedOrgs(),
    enabled: Boolean(user) && (options?.enabled ?? true),
  });
}

export function useRestoreOrgMutation() {
  const queryClient = useQueryClient();
  const { updateUserOrg } = useAuth();

  return useMutation({
    mutationFn: ({ id, newSlug }: { id: string; newSlug?: string }) =>
      organizationsApi.restoreOrg(id, newSlug),
    onSuccess: (data) => {
      if (data?.organization) {
        updateUserOrg(data.organization, "ADMIN");
      }
      return Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["organization", "deleted"],
        }),
        queryClient.invalidateQueries({ queryKey: queryKeys.myOrgs() }),
        queryClient.invalidateQueries({ queryKey: ["organization", "my"] }),
        queryClient.invalidateQueries({ queryKey: ["jobs"] }),
      ]);
    },
  });
}

export function useSwitchOrgMutation() {
  const queryClient = useQueryClient();
  const { updateUserOrg } = useAuth();

  return useMutation({
    mutationFn: (organizationId: string) =>
      organizationsApi.switchOrg(organizationId),
    onSuccess: (data) => {
      updateUserOrg(data.organization, data.user?.role);
      return queryClient.invalidateQueries({ queryKey: queryKeys.myOrgs() });
    },
    onError: () =>
      // Defense-in-depth: sync org list cleanly on switch failure without refetching stale-scoped caches
      queryClient.invalidateQueries({ queryKey: queryKeys.myOrgs() }),
  });
}

export function useUpdateMyOrgMutation() {
  const queryClient = useQueryClient();
  const { updateUserOrg } = useAuth();

  return useMutation({
    mutationFn: (
      data: {
        name?: string;
        slug?: string;
        rejectedApplicationRetentionDays?: number;
      } & Partial<OrganizationLocalizationSettings>,
    ) => organizationsApi.updateMyOrg(data),
    onSuccess: (updatedOrg) => {
      if (updatedOrg) {
        updateUserOrg(updatedOrg);
        queryClient.setQueryData(queryKeys.myOrg(updatedOrg.id), updatedOrg);
        queryClient.setQueryData<Organization[]>(queryKeys.myOrgs(), (prev) =>
          prev?.map((org) => (org.id === updatedOrg.id ? updatedOrg : org)),
        );
      }
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: ["organization", "my"] }),
        queryClient.invalidateQueries({
          queryKey: ["organization", "audit-logs"],
        }),
      ]);
    },
    onError: () =>
      queryClient.invalidateQueries({ queryKey: ["organization", "my"] }),
  });
}

function useOrgProfileMutation<TVariables>(
  mutationFn: (variables: TVariables) => Promise<Organization>,
) {
  const queryClient = useQueryClient();
  const { updateUserOrg } = useAuth();

  return useMutation({
    mutationFn,
    onSuccess: (updatedOrg) => {
      if (updatedOrg) {
        updateUserOrg(updatedOrg);
        queryClient.setQueryData(queryKeys.myOrg(updatedOrg.id), updatedOrg);
      }
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: ["organization", "my"] }),
        queryClient.invalidateQueries({ queryKey: queryKeys.myOrgs() }),
        queryClient.invalidateQueries({
          queryKey: ["organization", "audit-logs"],
        }),
      ]);
    },
    onError: () =>
      queryClient.invalidateQueries({ queryKey: ["organization", "my"] }),
  });
}

export function useUploadOrgLogoMutation() {
  return useOrgProfileMutation((file: File) =>
    organizationsApi.uploadMyOrgLogo(file),
  );
}

export function useDeleteOrgLogoMutation() {
  return useOrgProfileMutation(() => organizationsApi.deleteMyOrgLogo());
}

export function useTransferOwnershipMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (newOwnerUserId: string) =>
      organizationsApi.transferOwnership(newOwnerUserId),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ["organization", "my"] }),
        queryClient.invalidateQueries({
          queryKey: ["organization", "members"],
        }),
        queryClient.invalidateQueries({
          queryKey: ["organization", "interviewers"],
        }),
        queryClient.invalidateQueries({
          queryKey: ["organization", "audit-logs"],
        }),
      ]),
    onError: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ["organization", "my"] }),
        queryClient.invalidateQueries({
          queryKey: ["organization", "members"],
        }),
      ]),
  });
}

export function useDeleteMyOrgMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => organizationsApi.deleteMyOrg(),
    onSuccess: () => {
      clearTenantQueries(queryClient);
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.myOrgs() }),
        queryClient.invalidateQueries({
          queryKey: ["organization", "deleted"],
        }),
      ]);
    },
    onError: () =>
      queryClient.invalidateQueries({ queryKey: ["organization", "my"] }),
  });
}

export function useLeaveOrganizationMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => organizationsApi.leaveMyOrg(),
    onSuccess: () => {
      clearTenantQueries(queryClient);
      return queryClient.invalidateQueries({ queryKey: queryKeys.myOrgs() });
    },
    onError: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ["organization", "my"] }),
        queryClient.invalidateQueries({ queryKey: queryKeys.myOrgs() }),
      ]),
  });
}

export function useOrgMembers(options?: { enabled?: boolean }) {
  const { user } = useAuth();
  return useQuery<User[]>({
    queryKey: queryKeys.orgMembers(user?.organizationId),
    queryFn: () => organizationsApi.getMembers(),
    enabled: Boolean(user?.organizationId) && (options?.enabled ?? true),
  });
}

export function useOrgInterviewers(options?: { enabled?: boolean }) {
  const { user } = useAuth();
  return useQuery<Pick<User, "id" | "name" | "email" | "role">[]>({
    queryKey: queryKeys.orgInterviewers(user?.organizationId),
    queryFn: () => organizationsApi.getInterviewers(),
    enabled: Boolean(user?.organizationId) && (options?.enabled ?? true),
  });
}

export function useInviteLinks(options?: {
  enabled?: boolean;
  includeRevoked?: boolean;
}) {
  const { user } = useAuth();
  const includeRevoked = Boolean(options?.includeRevoked);
  return useQuery<InviteLink[]>({
    queryKey: queryKeys.inviteLinks(user?.organizationId, includeRevoked),
    queryFn: () => organizationsApi.getInviteLinks({ includeRevoked }),
    enabled: Boolean(user?.organizationId) && (options?.enabled ?? true),
  });
}

export function useInviteLinkUsages(
  linkId: string | null,
  options?: { enabled?: boolean },
) {
  const { user } = useAuth();
  return useQuery<InviteLinkUsageItem[]>({
    queryKey: queryKeys.inviteLinkUsages(linkId ?? "", user?.organizationId),
    queryFn: () => organizationsApi.getInviteLinkUsages(linkId!),
    enabled:
      Boolean(linkId && user?.organizationId) && (options?.enabled ?? true),
  });
}

export function useResendInviteLinkMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => organizationsApi.resendInviteLink(id),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["organization", "invite-links"],
        }),
        queryClient.invalidateQueries({
          queryKey: ["organization", "audit-logs"],
        }),
      ]),
    onError: () =>
      queryClient.invalidateQueries({
        queryKey: ["organization", "invite-links"],
      }),
  });
}

export function useCreateInviteLinkMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: {
      email?: string;
      role?: string;
      expiresIn?: string;
      maxUses?: string;
    }) => organizationsApi.createInviteLink(data),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["organization", "invite-links"],
        }),
        queryClient.invalidateQueries({
          queryKey: ["organization", "audit-logs"],
        }),
      ]),
    onError: () =>
      queryClient.invalidateQueries({
        queryKey: ["organization", "invite-links"],
      }),
  });
}

export function useRevokeInviteLinkMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => organizationsApi.revokeInviteLink(id),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["organization", "invite-links"],
        }),
        queryClient.invalidateQueries({
          queryKey: ["organization", "audit-logs"],
        }),
      ]),
    onError: () =>
      queryClient.invalidateQueries({
        queryKey: ["organization", "invite-links"],
      }),
  });
}

export function useUpdateMemberRoleMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ memberId, role }: { memberId: string; role: Role }) =>
      organizationsApi.updateMemberRole(memberId, role),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["organization", "members"],
        }),
        queryClient.invalidateQueries({
          queryKey: ["organization", "interviewers"],
        }),
        queryClient.invalidateQueries({
          queryKey: ["organization", "audit-logs"],
        }),
      ]),
    onError: () =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["organization", "members"],
        }),
        queryClient.invalidateQueries({
          queryKey: ["organization", "interviewers"],
        }),
      ]),
  });
}

export function useRemoveMemberMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (memberId: string) => organizationsApi.removeMember(memberId),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["organization", "members"],
        }),
        queryClient.invalidateQueries({
          queryKey: ["organization", "interviewers"],
        }),
        queryClient.invalidateQueries({
          queryKey: ["organization", "audit-logs"],
        }),
      ]),
    onError: () =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["organization", "members"],
        }),
        queryClient.invalidateQueries({
          queryKey: ["organization", "interviewers"],
        }),
      ]),
  });
}

export function useRolePermissionsMatrix(options?: { enabled?: boolean }) {
  const { user } = useAuth();
  return useQuery<Record<Role, Record<Permission, boolean>>>({
    queryKey: queryKeys.rolePermissionsMatrix(user?.organizationId),
    queryFn: () => organizationsApi.getRolePermissionsMatrix(),
    enabled: Boolean(user?.organizationId) && (options?.enabled ?? true),
  });
}

export function useMyPermissions(options?: { enabled?: boolean }) {
  const { user } = useAuth();
  return useQuery<{ permissions: Permission[] }>({
    queryKey: queryKeys.myPermissions(user?.organizationId, user?.role),
    queryFn: () =>
      authApi.getMyPermissions() as Promise<{ permissions: Permission[] }>,
    enabled: Boolean(user?.organizationId) && (options?.enabled ?? true),
    staleTime: 5 * 60 * 1000,
  });
}

export function useUpdateRolePermissionsMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      role,
      permissions,
    }: {
      role: Role;
      permissions: Array<{ permission: Permission; granted: boolean }>;
    }) => organizationsApi.updateRolePermissions(role, permissions),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["organization", "roles", "permissions"],
        }),
        queryClient.invalidateQueries({
          queryKey: ["auth", "me", "permissions"],
        }),
        queryClient.invalidateQueries({
          queryKey: ["organization", "audit-logs"],
        }),
      ]),
    onError: () =>
      queryClient.invalidateQueries({
        queryKey: ["organization", "roles", "permissions"],
      }),
  });
}

export function useResetRolePermissionsMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (role?: Role) => organizationsApi.resetRolePermissions(role),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["organization", "roles", "permissions"],
        }),
        queryClient.invalidateQueries({
          queryKey: ["auth", "me", "permissions"],
        }),
        queryClient.invalidateQueries({
          queryKey: ["organization", "audit-logs"],
        }),
      ]),
  });
}

export function useAuditLogsQuery(
  params?: AuditLogsQueryParams,
  options?: { enabled?: boolean },
) {
  const { user } = useAuth();
  const orgId = user?.organizationId;
  return useQuery({
    queryKey: queryKeys.auditLogs({
      ...params,
      orgId: orgId ?? null,
    }),
    queryFn: () => organizationsApi.getAuditLogs(params),
    enabled: Boolean(orgId) && (options?.enabled ?? true),
    placeholderData: keepPreviousDataForSameOrg(orgId),
  });
}

export function useAuditLogStatsQuery(options?: { enabled?: boolean }) {
  const { user } = useAuth();
  const orgId = user?.organizationId;
  return useQuery({
    queryKey: queryKeys.auditLogStats(orgId),
    queryFn: () => organizationsApi.getAuditLogStats(),
    enabled: (options?.enabled ?? true) && Boolean(orgId),
  });
}

export function useAuditLogActorsQuery(options?: { enabled?: boolean }) {
  const { user } = useAuth();
  const orgId = user?.organizationId;
  return useQuery({
    queryKey: queryKeys.auditLogActors(orgId),
    queryFn: () => organizationsApi.getAuditLogActors(),
    enabled: (options?.enabled ?? true) && Boolean(orgId),
    staleTime: 60_000,
  });
}

export function useUpdateAuditLogRetentionMutation() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const orgId = user?.organizationId;
  return useMutation({
    mutationFn: (retentionDays: number | null) =>
      organizationsApi.updateAuditLogRetention(retentionDays),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: queryKeys.auditLogStats(orgId),
        }),
        queryClient.invalidateQueries({
          queryKey: ["organization", "audit-logs"],
        }),
      ]);
    },
  });
}
