"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { organizationsApi, authApi } from "@/lib/api";
import type { AuditLogsQueryParams } from "@/lib/api/organizations";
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
} from "@haihire/shared";
import { queryKeys } from "./query-keys";

export function useMyOrg(options?: { enabled?: boolean }) {
  const { user } = useAuth();
  return useQuery<Organization | null>({
    queryKey: queryKeys.myOrg(user?.organizationId),
    queryFn: () => organizationsApi.getMyOrg(),
    enabled: options?.enabled ?? true,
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
      queryClient.invalidateQueries({ queryKey: queryKeys.deletedOrgs() });
      queryClient.invalidateQueries({ queryKey: queryKeys.myOrgs() });
      queryClient.invalidateQueries({ queryKey: queryKeys.myOrg() });
      queryClient.invalidateQueries({ queryKey: ["jobs"] });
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
      queryClient.invalidateQueries({ queryKey: queryKeys.myOrgs() });
    },
    onError: () => {
      // Defense-in-depth: sync org list cleanly on switch failure without refetching stale-scoped caches
      queryClient.invalidateQueries({ queryKey: queryKeys.myOrgs() });
    },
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
      queryClient.invalidateQueries({ queryKey: queryKeys.myOrg() });
    },
    onError: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.myOrg() });
    },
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
      queryClient.invalidateQueries({ queryKey: queryKeys.myOrg() });
      queryClient.invalidateQueries({ queryKey: queryKeys.myOrgs() });
    },
    onError: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.myOrg() });
    },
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
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.myOrg() });
      queryClient.invalidateQueries({ queryKey: queryKeys.orgMembers() });
    },
    onError: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.myOrg() });
      queryClient.invalidateQueries({ queryKey: queryKeys.orgMembers() });
    },
  });
}

export function useDeleteMyOrgMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => organizationsApi.deleteMyOrg(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.myOrg() });
      queryClient.invalidateQueries({ queryKey: queryKeys.myOrgs() });
      queryClient.invalidateQueries({ queryKey: queryKeys.deletedOrgs() });
      queryClient.invalidateQueries({ queryKey: ["jobs"] });
    },
    onError: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.myOrg() });
    },
  });
}

export function useLeaveOrganizationMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => organizationsApi.leaveMyOrg(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.myOrg() });
      queryClient.invalidateQueries({ queryKey: queryKeys.myOrgs() });
      queryClient.invalidateQueries({ queryKey: queryKeys.orgMembers() });
      queryClient.invalidateQueries({ queryKey: queryKeys.myPermissions() });
    },
    onError: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.myOrg() });
      queryClient.invalidateQueries({ queryKey: queryKeys.myOrgs() });
    },
  });
}

export function useOrgMembers(options?: { enabled?: boolean }) {
  const { user } = useAuth();
  return useQuery<User[]>({
    queryKey: queryKeys.orgMembers(user?.organizationId),
    queryFn: () => organizationsApi.getMembers(),
    enabled: options?.enabled ?? true,
  });
}

export function useOrgInterviewers(options?: { enabled?: boolean }) {
  const { user } = useAuth();
  return useQuery<Pick<User, "id" | "name" | "email" | "role">[]>({
    queryKey: queryKeys.orgInterviewers(user?.organizationId),
    queryFn: () => organizationsApi.getInterviewers(),
    enabled: options?.enabled ?? true,
  });
}

export function useInviteLinks(options?: {
  enabled?: boolean;
  includeRevoked?: boolean;
}) {
  const { user } = useAuth();
  const includeRevoked = Boolean(options?.includeRevoked);
  return useQuery<InviteLink[]>({
    queryKey: [
      ...queryKeys.inviteLinks(user?.organizationId),
      { includeRevoked },
    ],
    queryFn: () => organizationsApi.getInviteLinks({ includeRevoked }),
    enabled: options?.enabled ?? true,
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
    enabled: Boolean(linkId) && (options?.enabled ?? true),
  });
}

export function useResendInviteLinkMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => organizationsApi.resendInviteLink(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.inviteLinks() });
    },
    onError: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.inviteLinks() });
    },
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
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.inviteLinks() });
    },
    onError: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.inviteLinks() });
    },
  });
}

export function useRevokeInviteLinkMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => organizationsApi.revokeInviteLink(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.inviteLinks() });
    },
    onError: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.inviteLinks() });
    },
  });
}

export function useUpdateMemberRoleMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ memberId, role }: { memberId: string; role: Role }) =>
      organizationsApi.updateMemberRole(memberId, role),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.orgMembers() });
    },
    onError: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.orgMembers() });
    },
  });
}

export function useRemoveMemberMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (memberId: string) => organizationsApi.removeMember(memberId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.orgMembers() });
    },
    onError: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.orgMembers() });
    },
  });
}

export function useRolePermissionsMatrix(options?: { enabled?: boolean }) {
  const { user } = useAuth();
  return useQuery<Record<Role, Record<Permission, boolean>>>({
    queryKey: queryKeys.rolePermissionsMatrix(user?.organizationId),
    queryFn: () => organizationsApi.getRolePermissionsMatrix(),
    enabled: options?.enabled ?? true,
  });
}

export function useMyPermissions(options?: { enabled?: boolean }) {
  const { user } = useAuth();
  return useQuery<{ permissions: Permission[] }>({
    queryKey: queryKeys.myPermissions(user?.organizationId, user?.role),
    queryFn: () =>
      authApi.getMyPermissions() as Promise<{ permissions: Permission[] }>,
    enabled: options?.enabled ?? true,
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
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.rolePermissionsMatrix(),
      });
    },
    onError: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.rolePermissionsMatrix(),
      });
    },
  });
}

export function useResetRolePermissionsMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (role?: Role) => organizationsApi.resetRolePermissions(role),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.rolePermissionsMatrix(),
      });
    },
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
      ...(orgId !== undefined ? { orgId } : {}),
    }),
    queryFn: () => organizationsApi.getAuditLogs(params),
    enabled: options?.enabled ?? true,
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
