import React from "react";
import { describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { authApi, organizationsApi } from "@/lib/api";
import {
  useAuditLogStatsQuery,
  useAuditLogsQuery,
  useCreateInviteLinkMutation,
  useDeleteMyOrgMutation,
  useDeleteOrgLogoMutation,
  useDeletedOrgs,
  useInviteLinkUsages,
  useInviteLinks,
  useLeaveOrganizationMutation,
  useMyOrg,
  useMyOrgs,
  useMyPermissions,
  useRemoveMemberMutation,
  useResendInviteLinkMutation,
  useResetRolePermissionsMutation,
  useRestoreOrgMutation,
  useRevokeInviteLinkMutation,
  useRolePermissionsMatrix,
  useSwitchOrgMutation,
  useTransferOwnershipMutation,
  useUpdateAuditLogRetentionMutation,
  useUpdateMemberRoleMutation,
  useUpdateMyOrgMutation,
  useUpdateRolePermissionsMutation,
  useUploadOrgLogoMutation,
} from "./use-organization-queries";

const mockUpdateUserOrg = vi.fn();

vi.mock("@/context/auth-context", () => ({
  useAuth: () => ({
    user: { id: "usr-1", organizationId: "org-1" },
    updateUserOrg: mockUpdateUserOrg,
  }),
}));

vi.mock("@/lib/api", () => ({
  organizationsApi: {
    getMyOrg: vi.fn(),
    getMyOrgs: vi.fn(),
    getDeletedOrgs: vi.fn(),
    restoreOrg: vi.fn(),
    switchOrg: vi.fn(),
    updateMyOrg: vi.fn(),
    uploadMyOrgLogo: vi.fn(),
    deleteMyOrgLogo: vi.fn(),
    transferOwnership: vi.fn(),
    deleteMyOrg: vi.fn(),
    leaveMyOrg: vi.fn(),
    getMembers: vi.fn(),
    getInterviewers: vi.fn(),
    getInviteLinks: vi.fn(),
    getInviteLinkUsages: vi.fn(),
    resendInviteLink: vi.fn(),
    createInviteLink: vi.fn(),
    revokeInviteLink: vi.fn(),
    updateMemberRole: vi.fn(),
    removeMember: vi.fn(),
    getRolePermissionsMatrix: vi.fn(),
    updateRolePermissions: vi.fn(),
    resetRolePermissions: vi.fn(),
    getAuditLogs: vi.fn(),
    getAuditLogStats: vi.fn(),
    updateAuditLogRetention: vi.fn(),
  },
  authApi: {
    getMyPermissions: vi.fn(),
  },
}));

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  return {
    queryClient,
    wrapper: ({ children }: { children: React.ReactNode }) =>
      React.createElement(
        QueryClientProvider,
        { client: queryClient },
        children,
      ),
  };
}

describe("use-organization-queries", () => {
  it("loads org profile, list, deleted orgs, invites, RBAC matrix, and audit logs", async () => {
    vi.mocked(organizationsApi.getMyOrg).mockResolvedValue({
      id: "org-1",
    } as never);
    vi.mocked(organizationsApi.getMyOrgs).mockResolvedValue([
      { id: "org-1" },
    ] as never);
    vi.mocked(organizationsApi.getDeletedOrgs).mockResolvedValue([] as never);
    vi.mocked(organizationsApi.getInviteLinks).mockResolvedValue([] as never);
    vi.mocked(organizationsApi.getInviteLinkUsages).mockResolvedValue(
      [] as never,
    );
    vi.mocked(organizationsApi.getRolePermissionsMatrix).mockResolvedValue(
      {} as never,
    );
    vi.mocked(authApi.getMyPermissions).mockResolvedValue({
      permissions: ["job:view"],
    } as never);
    vi.mocked(organizationsApi.getAuditLogs).mockResolvedValue({
      items: [],
      total: 0,
    } as never);
    vi.mocked(organizationsApi.getAuditLogStats).mockResolvedValue({
      total: 0,
    } as never);

    const { wrapper } = createWrapper();
    const myOrgHook = renderHook(() => useMyOrg(), { wrapper });
    const myOrgsHook = renderHook(() => useMyOrgs(), { wrapper });
    const delOrgsHook = renderHook(() => useDeletedOrgs(), { wrapper });
    const invitesHook = renderHook(
      () => useInviteLinks({ includeRevoked: true }),
      {
        wrapper,
      },
    );
    const usagesHook = renderHook(() => useInviteLinkUsages("lnk-1"), {
      wrapper,
    });
    const matrixHook = renderHook(() => useRolePermissionsMatrix(), {
      wrapper,
    });
    const permsHook = renderHook(() => useMyPermissions(), { wrapper });
    const logsHook = renderHook(
      () => useAuditLogsQuery({ limit: 20, offset: 0 }),
      {
        wrapper,
      },
    );
    const statsHook = renderHook(() => useAuditLogStatsQuery(), { wrapper });

    await waitFor(() => expect(myOrgHook.result.current.isSuccess).toBe(true));
    await waitFor(() => expect(myOrgsHook.result.current.isSuccess).toBe(true));
    await waitFor(() =>
      expect(delOrgsHook.result.current.isSuccess).toBe(true),
    );
    await waitFor(() =>
      expect(invitesHook.result.current.isSuccess).toBe(true),
    );
    await waitFor(() => expect(usagesHook.result.current.isSuccess).toBe(true));
    await waitFor(() => expect(matrixHook.result.current.isSuccess).toBe(true));
    await waitFor(() => expect(permsHook.result.current.isSuccess).toBe(true));
    await waitFor(() => expect(logsHook.result.current.isSuccess).toBe(true));
    await waitFor(() => expect(statsHook.result.current.isSuccess).toBe(true));
  });

  it("handles org mutations, invite links, members, RBAC, and retention updates", async () => {
    vi.mocked(organizationsApi.restoreOrg).mockResolvedValue({
      organization: { id: "org-1" },
      user: { role: "ADMIN" },
    } as never);
    vi.mocked(organizationsApi.switchOrg).mockResolvedValue({
      organization: { id: "org-2" },
      user: { role: "ADMIN" },
    } as never);
    vi.mocked(organizationsApi.updateMyOrg).mockResolvedValue({
      id: "org-1",
    } as never);
    vi.mocked(organizationsApi.uploadMyOrgLogo).mockResolvedValue({
      id: "org-1",
    } as never);
    vi.mocked(organizationsApi.deleteMyOrgLogo).mockResolvedValue({
      id: "org-1",
    } as never);
    vi.mocked(organizationsApi.transferOwnership).mockResolvedValue(
      {} as never,
    );
    vi.mocked(organizationsApi.deleteMyOrg).mockResolvedValue({} as never);
    vi.mocked(organizationsApi.leaveMyOrg).mockResolvedValue({} as never);
    vi.mocked(organizationsApi.resendInviteLink).mockResolvedValue({} as never);
    vi.mocked(organizationsApi.createInviteLink).mockResolvedValue({} as never);
    vi.mocked(organizationsApi.revokeInviteLink).mockResolvedValue({} as never);
    vi.mocked(organizationsApi.updateMemberRole).mockResolvedValue({} as never);
    vi.mocked(organizationsApi.removeMember).mockResolvedValue({} as never);
    vi.mocked(organizationsApi.updateRolePermissions).mockResolvedValue(
      {} as never,
    );
    vi.mocked(organizationsApi.resetRolePermissions).mockResolvedValue(
      {} as never,
    );
    vi.mocked(organizationsApi.updateAuditLogRetention).mockResolvedValue(
      {} as never,
    );

    const { queryClient, wrapper } = createWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    const restoreMut = renderHook(() => useRestoreOrgMutation(), { wrapper });
    const switchMut = renderHook(() => useSwitchOrgMutation(), { wrapper });
    const updOrgMut = renderHook(() => useUpdateMyOrgMutation(), { wrapper });
    const upLogoMut = renderHook(() => useUploadOrgLogoMutation(), { wrapper });
    const delLogoMut = renderHook(() => useDeleteOrgLogoMutation(), {
      wrapper,
    });
    const transferMut = renderHook(() => useTransferOwnershipMutation(), {
      wrapper,
    });
    const delOrgMut = renderHook(() => useDeleteMyOrgMutation(), { wrapper });
    const leaveMut = renderHook(() => useLeaveOrganizationMutation(), {
      wrapper,
    });
    const resendMut = renderHook(() => useResendInviteLinkMutation(), {
      wrapper,
    });
    const createInvMut = renderHook(() => useCreateInviteLinkMutation(), {
      wrapper,
    });
    const revokeInvMut = renderHook(() => useRevokeInviteLinkMutation(), {
      wrapper,
    });
    const roleMut = renderHook(() => useUpdateMemberRoleMutation(), {
      wrapper,
    });
    const rmMemberMut = renderHook(() => useRemoveMemberMutation(), {
      wrapper,
    });
    const updPermMut = renderHook(() => useUpdateRolePermissionsMutation(), {
      wrapper,
    });
    const resetPermMut = renderHook(() => useResetRolePermissionsMutation(), {
      wrapper,
    });
    const retentionMut = renderHook(
      () => useUpdateAuditLogRetentionMutation(),
      {
        wrapper,
      },
    );

    await act(async () => {
      await restoreMut.result.current.mutateAsync({
        id: "org-1",
        newSlug: "s",
      });
      await switchMut.result.current.mutateAsync("org-2");
      await updOrgMut.result.current.mutateAsync({ name: "Renamed" });
      await upLogoMut.result.current.mutateAsync(new File(["png"], "l.png"));
      await delLogoMut.result.current.mutateAsync();
      await transferMut.result.current.mutateAsync("usr-2");
      await delOrgMut.result.current.mutateAsync();
      await leaveMut.result.current.mutateAsync();
      await resendMut.result.current.mutateAsync("lnk-1");
      await createInvMut.result.current.mutateAsync({
        role: "MEMBER",
      } as never);
      await revokeInvMut.result.current.mutateAsync("lnk-1");
      await roleMut.result.current.mutateAsync({
        memberId: "m-1",
        role: "RECRUITER" as never,
      });
      await rmMemberMut.result.current.mutateAsync("m-1");
      await updPermMut.result.current.mutateAsync({
        role: "RECRUITER" as never,
        permissions: [{ permission: "job:view", granted: true }],
      });
      await resetPermMut.result.current.mutateAsync("RECRUITER" as never);
      await retentionMut.result.current.mutateAsync(90);
    });

    expect(mockUpdateUserOrg).toHaveBeenCalled();
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: ["organization", "audit-logs"],
    });
  });
});
