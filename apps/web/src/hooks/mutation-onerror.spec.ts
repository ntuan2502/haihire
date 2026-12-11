import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";
import {
  useCreateTrackingLinkMutation,
  useUpdateTrackingLinkMutation,
  useDeleteTrackingLinkMutation,
} from "./use-sourcing-queries";
import {
  useUpdateJobMutation,
  useCreateJobMutation,
  useDeleteJobMutation,
} from "./use-job-queries";
import {
  useSwitchOrgMutation,
  useUpdateMyOrgMutation,
  useUploadOrgLogoMutation,
  useDeleteOrgLogoMutation,
  useDeleteMyOrgMutation,
  useCreateInviteLinkMutation,
  useRevokeInviteLinkMutation,
  useUpdateMemberRoleMutation,
  useRemoveMemberMutation,
} from "./use-organization-queries";
import {
  useCreateInterviewMutation,
  useUpdateInterviewMutation,
  useDeleteInterviewMutation,
} from "./use-interview-queries";
import {
  useUpdateEmailTemplateMutation,
  useUpdateEmailSettingsMutation,
  useSendEmailMutation,
} from "./use-email-queries";
import {
  useCreateApplicationMutation,
  useUpdateStageMutation,
  useUpdateCandidateMutation,
  useUploadDocumentMutation,
  useDeleteApplicationMutation,
  useDeleteDocumentMutation,
} from "./use-application-queries";
import {
  useCreateCandidateMutation,
  useUpdateCandidateDetailsMutation,
  useDeleteCandidateMutation,
  useUploadCandidateDocumentMutation,
  useDeleteCandidateDocumentMutation,
} from "./use-candidate-queries";
import {
  sourcingApi,
  jobsApi,
  organizationsApi,
  interviewsApi,
  emailApi,
  applicationsApi,
  candidatesApi,
} from "@/lib/api";
import { keepPreviousDataForSameOrg, queryKeys } from "./query-keys";

vi.mock("@/context/auth-context", () => ({
  useAuth: () => ({
    user: { id: "user-1", organizationId: "org-123" },
    updateUserOrg: vi.fn(),
  }),
}));

vi.mock("@/lib/api", () => ({
  sourcingApi: {
    createLink: vi.fn(),
    updateLink: vi.fn(),
    deleteLink: vi.fn(),
  },
  jobsApi: {
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    getAll: vi.fn(),
  },
  organizationsApi: {
    switchOrg: vi.fn(),
    updateMyOrg: vi.fn(),
    uploadMyOrgLogo: vi.fn(),
    deleteMyOrgLogo: vi.fn(),
    deleteMyOrg: vi.fn(),
    createInviteLink: vi.fn(),
    revokeInviteLink: vi.fn(),
    updateMemberRole: vi.fn(),
    removeMember: vi.fn(),
    transferOwnership: vi.fn(),
  },
  interviewsApi: {
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  emailApi: {
    updateTemplate: vi.fn(),
    updateSettings: vi.fn(),
    sendEmail: vi.fn(),
  },
  applicationsApi: {
    apply: vi.fn(),
    updateStage: vi.fn(),
    updateCandidate: vi.fn(),
    uploadDocument: vi.fn(),
    delete: vi.fn(),
    deleteDocument: vi.fn(),
  },
  candidatesApi: {
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    uploadDocument: vi.fn(),
    deleteDocument: vi.fn(),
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

describe("Mutation Hooks onError Cache Invalidation Standardization", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("Domain 1: Sourcing Tracking Hooks (3 hooks)", () => {
    it("useCreateTrackingLinkMutation invalidates on success and error", async () => {
      const { queryClient, wrapper } = createWrapper();
      const spy = vi.spyOn(queryClient, "invalidateQueries");
      vi.mocked(sourcingApi.createLink).mockResolvedValueOnce({
        id: "link-1",
      } as never);

      const { result } = renderHook(() => useCreateTrackingLinkMutation(), {
        wrapper,
      });
      await result.current.mutateAsync({
        name: "LinkedIn Campaign",
        channel: "LINKEDIN",
      } as never);
      expect(spy).toHaveBeenCalledWith({ queryKey: ["sourcing"] });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["jobs"] });
      expect(spy).toHaveBeenCalledWith({
        queryKey: ["organization", "nav-counts"],
      });

      vi.mocked(sourcingApi.createLink).mockRejectedValueOnce(
        new Error("Network Error"),
      );
      await expect(
        result.current.mutateAsync({
          name: "Fail Campaign",
          channel: "LINKEDIN",
        } as never),
      ).rejects.toThrow();
      expect(spy).toHaveBeenCalledTimes(5);
      expect(spy).toHaveBeenLastCalledWith({ queryKey: ["sourcing"] });
    });

    it("useUpdateTrackingLinkMutation invalidates on success and error", async () => {
      const { queryClient, wrapper } = createWrapper();
      const spy = vi.spyOn(queryClient, "invalidateQueries");
      vi.mocked(sourcingApi.updateLink).mockResolvedValueOnce({
        id: "link-1",
      } as never);

      const { result } = renderHook(() => useUpdateTrackingLinkMutation(), {
        wrapper,
      });
      await result.current.mutateAsync({
        id: "link-1",
        data: { name: "Updated" },
      });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["sourcing"] });

      vi.mocked(sourcingApi.updateLink).mockRejectedValueOnce(
        new Error("Update failed"),
      );
      await expect(
        result.current.mutateAsync({ id: "link-1", data: { name: "Fail" } }),
      ).rejects.toThrow();
      expect(spy).toHaveBeenCalledTimes(3);
    });

    it("useDeleteTrackingLinkMutation invalidates on success and error", async () => {
      const { queryClient, wrapper } = createWrapper();
      const spy = vi.spyOn(queryClient, "invalidateQueries");
      vi.mocked(sourcingApi.deleteLink).mockResolvedValueOnce({
        success: true,
      } as never);

      const { result } = renderHook(() => useDeleteTrackingLinkMutation(), {
        wrapper,
      });
      await result.current.mutateAsync("link-1");
      expect(spy).toHaveBeenCalledWith({ queryKey: ["sourcing"] });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["jobs"] });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["trash"] });
      expect(spy).toHaveBeenCalledWith({
        queryKey: ["organization", "nav-counts"],
      });

      vi.mocked(sourcingApi.deleteLink).mockRejectedValueOnce(
        new Error("Delete failed"),
      );
      await expect(result.current.mutateAsync("link-1")).rejects.toThrow();
      expect(spy).toHaveBeenCalledTimes(6);
    });
  });

  describe("Domain 2: Job Hooks (3 hooks)", () => {
    it("useUpdateJobMutation invalidates both global and detail keys on success and error", async () => {
      const { queryClient, wrapper } = createWrapper();
      const spy = vi.spyOn(queryClient, "invalidateQueries");
      vi.mocked(jobsApi.update).mockResolvedValueOnce({
        id: "job-100",
      } as never);

      const { result } = renderHook(() => useUpdateJobMutation(), { wrapper });
      await result.current.mutateAsync({
        id: "job-100",
        data: { title: "Lead" } as never,
      });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["jobs"] });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["jobs", "job-100"] });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["applications"] });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["sourcing"] });

      vi.mocked(jobsApi.update).mockRejectedValueOnce(
        new Error("Job update failed"),
      );
      await expect(
        result.current.mutateAsync({
          id: "job-100",
          data: { title: "Lead" } as never,
        }),
      ).rejects.toThrow();
      expect(spy).toHaveBeenCalledWith({ queryKey: ["jobs"] });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["jobs", "job-100"] });
      expect(spy).toHaveBeenCalledTimes(7);
    });

    it("useCreateJobMutation invalidates on success and error", async () => {
      const { queryClient, wrapper } = createWrapper();
      const spy = vi.spyOn(queryClient, "invalidateQueries");
      vi.mocked(jobsApi.create).mockResolvedValueOnce({
        id: "job-new",
      } as never);

      const { result } = renderHook(() => useCreateJobMutation(), { wrapper });
      await result.current.mutateAsync({ title: "New Job" } as never);
      expect(spy).toHaveBeenCalledWith({ queryKey: ["jobs"] });
      expect(spy).toHaveBeenCalledWith({
        queryKey: ["organization", "nav-counts"],
      });

      vi.mocked(jobsApi.create).mockRejectedValueOnce(
        new Error("Job create failed"),
      );
      await expect(
        result.current.mutateAsync({ title: "New Job" } as never),
      ).rejects.toThrow();
      expect(spy).toHaveBeenCalledTimes(4);
    });

    it("useDeleteJobMutation invalidates jobs and applications on success and error", async () => {
      const { queryClient, wrapper } = createWrapper();
      const spy = vi.spyOn(queryClient, "invalidateQueries");
      vi.mocked(jobsApi.delete).mockResolvedValueOnce({
        success: true,
      } as never);

      const { result } = renderHook(() => useDeleteJobMutation(), { wrapper });
      await result.current.mutateAsync("job-100");
      expect(spy).toHaveBeenCalledWith({ queryKey: ["jobs"] });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["applications"] });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["trash"] });

      vi.mocked(jobsApi.delete).mockRejectedValueOnce(
        new Error("Delete failed"),
      );
      await expect(result.current.mutateAsync("job-100")).rejects.toThrow();
      expect(spy).toHaveBeenCalledWith({ queryKey: ["jobs"] });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["applications"] });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["interviews"] });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["sourcing"] });
      expect(spy).toHaveBeenCalledWith({
        queryKey: ["organization", "nav-counts"],
      });
      expect(spy).toHaveBeenCalledTimes(9);
    });
  });

  describe("Domain 3: Organization Hooks (7 hooks)", () => {
    it("useSwitchOrgMutation invalidates queries on success and error without infinite loops", async () => {
      const { queryClient, wrapper } = createWrapper();
      const spy = vi.spyOn(queryClient, "invalidateQueries");
      vi.mocked(organizationsApi.switchOrg).mockResolvedValueOnce({
        organization: { id: "org-2" },
        user: { role: "ADMIN" },
      } as never);

      const { result } = renderHook(() => useSwitchOrgMutation(), { wrapper });
      await result.current.mutateAsync("org-2");
      expect(spy).toHaveBeenCalledTimes(1);

      vi.mocked(organizationsApi.switchOrg).mockRejectedValueOnce(
        new Error("Forbidden 403"),
      );
      await expect(result.current.mutateAsync("org-2")).rejects.toThrow();
      expect(spy).toHaveBeenCalledTimes(2);
    });

    it("useUpdateMyOrgMutation invalidates myOrg on success and error", async () => {
      const { queryClient, wrapper } = createWrapper();
      const spy = vi.spyOn(queryClient, "invalidateQueries");
      vi.mocked(organizationsApi.updateMyOrg).mockResolvedValueOnce({
        id: "org-1",
      } as never);

      const { result } = renderHook(() => useUpdateMyOrgMutation(), {
        wrapper,
      });
      await result.current.mutateAsync({ name: "HaiHire Corp" });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["organization", "my"] });
      expect(spy).toHaveBeenCalledWith({
        queryKey: ["organization", "audit-logs"],
      });

      vi.mocked(organizationsApi.updateMyOrg).mockRejectedValueOnce(
        new Error("Update failed"),
      );
      await expect(
        result.current.mutateAsync({ name: "HaiHire Corp" }),
      ).rejects.toThrow();
      expect(spy).toHaveBeenCalledTimes(3);
    });

    it("useUploadOrgLogoMutation and useDeleteOrgLogoMutation invalidate myOrg on error", async () => {
      const { queryClient, wrapper } = createWrapper();
      const spy = vi.spyOn(queryClient, "invalidateQueries");
      const mockFile = new File(["png"], "logo.png", { type: "image/png" });

      vi.mocked(organizationsApi.uploadMyOrgLogo).mockResolvedValueOnce({
        id: "org-1",
        logoUrl: "/organizations/public/org-1/logo?v=1",
      } as never);
      const { result: uploadHook } = renderHook(
        () => useUploadOrgLogoMutation(),
        { wrapper },
      );
      await uploadHook.current.mutateAsync(mockFile);
      expect(spy).toHaveBeenCalledWith({ queryKey: ["organization", "my"] });

      vi.mocked(organizationsApi.uploadMyOrgLogo).mockRejectedValueOnce(
        new Error("Upload failed"),
      );
      await expect(uploadHook.current.mutateAsync(mockFile)).rejects.toThrow();
      expect(spy).toHaveBeenCalledWith({ queryKey: ["organization", "my"] });

      const callsAfterUpload = spy.mock.calls.length;
      vi.mocked(organizationsApi.deleteMyOrgLogo).mockRejectedValueOnce(
        new Error("Delete logo failed"),
      );
      const { result: deleteHook } = renderHook(
        () => useDeleteOrgLogoMutation(),
        { wrapper },
      );
      await expect(deleteHook.current.mutateAsync()).rejects.toThrow();
      expect(spy.mock.calls.length).toBe(callsAfterUpload + 1);
      expect(spy).toHaveBeenLastCalledWith({
        queryKey: ["organization", "my"],
      });
    });

    it("useDeleteMyOrgMutation clears tenant caches on success and invalidates myOrg on error (H-11)", async () => {
      const { queryClient, wrapper } = createWrapper();
      queryClient.setQueryData(["candidates", { orgId: "org-123" }], ["c1"]);
      queryClient.setQueryData(
        ["ai-settings", "status", { orgId: "org-123" }],
        {
          configured: true,
        },
      );
      queryClient.setQueryData(queryKeys.myOrgs(), [{ id: "org-123" }]);

      const spy = vi.spyOn(queryClient, "invalidateQueries");
      vi.mocked(organizationsApi.deleteMyOrg).mockResolvedValueOnce({
        success: true,
      } as never);

      const { result } = renderHook(() => useDeleteMyOrgMutation(), {
        wrapper,
      });
      await result.current.mutateAsync();
      expect(
        queryClient.getQueryData(["candidates", { orgId: "org-123" }]),
      ).toBeUndefined();
      expect(
        queryClient.getQueryData([
          "ai-settings",
          "status",
          { orgId: "org-123" },
        ]),
      ).toBeUndefined();
      expect(queryClient.getQueryData(queryKeys.myOrgs())).toBeDefined();
      expect(spy).toHaveBeenCalledWith({ queryKey: queryKeys.myOrgs() });
      expect(spy).toHaveBeenCalledWith({
        queryKey: ["organization", "deleted"],
      });
      const callsAfterSuccess = spy.mock.calls.length;

      vi.mocked(organizationsApi.deleteMyOrg).mockRejectedValueOnce(
        new Error("Delete failed"),
      );
      await expect(result.current.mutateAsync()).rejects.toThrow();
      expect(spy.mock.calls.length).toBe(callsAfterSuccess + 1);
      expect(spy).toHaveBeenLastCalledWith({
        queryKey: ["organization", "my"],
      });
    });

    it("useCreateInviteLinkMutation invalidates inviteLinks on success and error", async () => {
      const { queryClient, wrapper } = createWrapper();
      const spy = vi.spyOn(queryClient, "invalidateQueries");
      vi.mocked(organizationsApi.createInviteLink).mockResolvedValueOnce({
        id: "inv-1",
      } as never);

      const { result } = renderHook(() => useCreateInviteLinkMutation(), {
        wrapper,
      });
      await result.current.mutateAsync({ role: "MEMBER" });
      expect(spy).toHaveBeenCalledWith({
        queryKey: ["organization", "invite-links"],
      });

      vi.mocked(organizationsApi.createInviteLink).mockRejectedValueOnce(
        new Error("Create invite failed"),
      );
      await expect(
        result.current.mutateAsync({ role: "MEMBER" }),
      ).rejects.toThrow();
      expect(spy).toHaveBeenCalledTimes(3);
    });

    it("useRevokeInviteLinkMutation invalidates inviteLinks on success and error", async () => {
      const { queryClient, wrapper } = createWrapper();
      const spy = vi.spyOn(queryClient, "invalidateQueries");
      vi.mocked(organizationsApi.revokeInviteLink).mockResolvedValueOnce({
        success: true,
      } as never);

      const { result } = renderHook(() => useRevokeInviteLinkMutation(), {
        wrapper,
      });
      await result.current.mutateAsync("inv-1");
      expect(spy).toHaveBeenCalledWith({
        queryKey: ["organization", "invite-links"],
      });

      vi.mocked(organizationsApi.revokeInviteLink).mockRejectedValueOnce(
        new Error("Revoke failed"),
      );
      await expect(result.current.mutateAsync("inv-1")).rejects.toThrow();
      expect(spy).toHaveBeenCalledTimes(3);
    });

    it("useUpdateMemberRoleMutation invalidates orgMembers and orgInterviewers on success and error", async () => {
      const { queryClient, wrapper } = createWrapper();
      const spy = vi.spyOn(queryClient, "invalidateQueries");
      vi.mocked(organizationsApi.updateMemberRole).mockResolvedValueOnce({
        id: "mem-1",
      } as never);

      const { result } = renderHook(() => useUpdateMemberRoleMutation(), {
        wrapper,
      });
      await result.current.mutateAsync({ memberId: "mem-1", role: "ADMIN" });
      expect(spy).toHaveBeenCalledWith({
        queryKey: ["organization", "members"],
      });
      expect(spy).toHaveBeenCalledWith({
        queryKey: ["organization", "interviewers"],
      });

      vi.mocked(organizationsApi.updateMemberRole).mockRejectedValueOnce(
        new Error("Update role failed"),
      );
      await expect(
        result.current.mutateAsync({ memberId: "mem-1", role: "ADMIN" }),
      ).rejects.toThrow();
      expect(spy).toHaveBeenCalledTimes(5);
    });

    it("useRemoveMemberMutation invalidates orgMembers and orgInterviewers on success and error", async () => {
      const { queryClient, wrapper } = createWrapper();
      const spy = vi.spyOn(queryClient, "invalidateQueries");
      vi.mocked(organizationsApi.removeMember).mockResolvedValueOnce({
        success: true,
      } as never);

      const { result } = renderHook(() => useRemoveMemberMutation(), {
        wrapper,
      });
      await result.current.mutateAsync("mem-1");
      expect(spy).toHaveBeenCalledWith({
        queryKey: ["organization", "members"],
      });
      expect(spy).toHaveBeenCalledWith({
        queryKey: ["organization", "interviewers"],
      });

      vi.mocked(organizationsApi.removeMember).mockRejectedValueOnce(
        new Error("Remove failed"),
      );
      await expect(result.current.mutateAsync("mem-1")).rejects.toThrow();
      expect(spy).toHaveBeenCalledTimes(5);
    });
  });

  describe("Domain 4: Interview Hooks (3 hooks)", () => {
    it("useCreateInterviewMutation invalidates interviews and applications on success and error", async () => {
      const { queryClient, wrapper } = createWrapper();
      const spy = vi.spyOn(queryClient, "invalidateQueries");
      vi.mocked(interviewsApi.create).mockResolvedValueOnce({
        id: "int-1",
      } as never);

      const { result } = renderHook(() => useCreateInterviewMutation(), {
        wrapper,
      });
      await result.current.mutateAsync({
        applicationId: "app-1",
        scheduledAt: "2026-10-10T03:00:00.000Z",
      } as never);
      expect(spy).toHaveBeenCalledWith({ queryKey: ["interviews"] });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["applications"] });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["candidates"] });

      vi.mocked(interviewsApi.create).mockRejectedValueOnce(
        new Error("Conflict 409"),
      );
      await expect(
        result.current.mutateAsync({
          applicationId: "app-1",
          scheduledAt: "2026-10-10T03:00:00.000Z",
        } as never),
      ).rejects.toThrow();
      expect(spy).toHaveBeenCalledWith({ queryKey: ["interviews"] });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["applications"] });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["activities"] });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["notifications"] });
      expect(spy).toHaveBeenCalledWith({
        queryKey: ["organization", "nav-counts"],
      });
      expect(spy).toHaveBeenCalledTimes(9);
    });

    it("useUpdateInterviewMutation invalidates interviews, detail, and applications on success and error", async () => {
      const { queryClient, wrapper } = createWrapper();
      const spy = vi.spyOn(queryClient, "invalidateQueries");
      vi.mocked(interviewsApi.update).mockResolvedValueOnce({
        id: "int-1",
      } as never);

      const { result } = renderHook(() => useUpdateInterviewMutation(), {
        wrapper,
      });
      await result.current.mutateAsync({
        id: "int-1",
        data: { scheduledAt: "2026-10-10T04:00:00.000Z" } as never,
      });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["interviews"] });
      expect(spy).toHaveBeenCalledWith({
        queryKey: ["interviews", "detail", "int-1"],
      });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["applications"] });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["candidates"] });

      vi.mocked(interviewsApi.update).mockRejectedValueOnce(
        new Error("Update failed"),
      );
      await expect(
        result.current.mutateAsync({
          id: "int-1",
          data: { scheduledAt: "2026-10-10T04:00:00.000Z" } as never,
        }),
      ).rejects.toThrow();
      expect(spy).toHaveBeenCalledWith({ queryKey: ["interviews"] });
      expect(spy).toHaveBeenCalledWith({
        queryKey: ["interviews", "detail", "int-1"],
      });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["applications"] });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["activities"] });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["notifications"] });
      expect(spy).toHaveBeenCalledTimes(10);
    });

    it("useDeleteInterviewMutation invalidates interviews, applications, and candidates on success and error", async () => {
      const { queryClient, wrapper } = createWrapper();
      const spy = vi.spyOn(queryClient, "invalidateQueries");
      vi.mocked(interviewsApi.delete).mockResolvedValueOnce({
        success: true,
      } as never);

      const { result } = renderHook(() => useDeleteInterviewMutation(), {
        wrapper,
      });
      await result.current.mutateAsync("int-1");
      expect(spy).toHaveBeenCalledWith({ queryKey: ["interviews"] });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["applications"] });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["candidates"] });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["trash"] });

      vi.mocked(interviewsApi.delete).mockRejectedValueOnce(
        new Error("Delete failed"),
      );
      await expect(result.current.mutateAsync("int-1")).rejects.toThrow();
      expect(spy).toHaveBeenCalledWith({ queryKey: ["interviews"] });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["applications"] });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["candidates"] });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["activities"] });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["notifications"] });
      expect(spy).toHaveBeenCalledWith({
        queryKey: ["organization", "nav-counts"],
      });
      expect(spy).toHaveBeenCalledTimes(11);
    });
  });

  describe("Domain 5: Email Hooks (3 hooks)", () => {
    it("useUpdateEmailTemplateMutation invalidates email templates and flows on success and error", async () => {
      const { queryClient, wrapper } = createWrapper();
      const spy = vi.spyOn(queryClient, "invalidateQueries");
      vi.mocked(emailApi.updateTemplate).mockResolvedValueOnce({
        success: true,
      } as never);

      const { result } = renderHook(() => useUpdateEmailTemplateMutation(), {
        wrapper,
      });
      await result.current.mutateAsync({
        type: "INTERVIEW_INVITATION",
        data: { subject: "Invite" },
      });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["email", "templates"] });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["email", "flows"] });

      vi.mocked(emailApi.updateTemplate).mockRejectedValueOnce(
        new Error("Template failed"),
      );
      await expect(
        result.current.mutateAsync({
          type: "INTERVIEW_INVITATION",
          data: { subject: "Invite" },
        }),
      ).rejects.toThrow();
      expect(spy).toHaveBeenCalledWith({ queryKey: ["email", "templates"] });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["email", "flows"] });
      expect(spy).toHaveBeenCalledTimes(5);
    });

    it("useUpdateEmailSettingsMutation invalidates email settings on success and error", async () => {
      const { queryClient, wrapper } = createWrapper();
      const spy = vi.spyOn(queryClient, "invalidateQueries");
      vi.mocked(emailApi.updateSettings).mockResolvedValueOnce({
        success: true,
      } as never);

      const { result } = renderHook(() => useUpdateEmailSettingsMutation(), {
        wrapper,
      });
      await result.current.mutateAsync({ senderName: "HaiHire HR" } as never);
      expect(spy).toHaveBeenCalledWith({ queryKey: ["email", "settings"] });

      vi.mocked(emailApi.updateSettings).mockRejectedValueOnce(
        new Error("Settings failed"),
      );
      await expect(
        result.current.mutateAsync({ senderName: "HaiHire HR" } as never),
      ).rejects.toThrow();
      expect(spy).toHaveBeenCalledTimes(3);
    });

    it("useSendEmailMutation conditionally invalidates candidate activities on success and error", async () => {
      const { queryClient, wrapper } = createWrapper();
      const spy = vi.spyOn(queryClient, "invalidateQueries");
      vi.mocked(emailApi.sendEmail).mockResolvedValueOnce({
        success: true,
      } as never);

      const { result } = renderHook(() => useSendEmailMutation(), { wrapper });
      // Case A: with candidateId
      await result.current.mutateAsync({
        to: "candidate@example.com",
        recipientName: "Candidate",
        subject: "Hello",
        body: "Body",
        candidateId: "cand-77",
      });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["email", "logs"] });
      expect(spy).toHaveBeenCalledWith({
        queryKey: ["activities", "candidate", "cand-77"],
      });

      // Case B: onError with candidateId
      vi.mocked(emailApi.sendEmail).mockRejectedValueOnce(
        new Error("Send failed"),
      );
      await expect(
        result.current.mutateAsync({
          to: "candidate@example.com",
          recipientName: "Candidate",
          subject: "Hello",
          body: "Body",
          candidateId: "cand-77",
        }),
      ).rejects.toThrow();
      expect(spy).toHaveBeenCalledWith({ queryKey: ["email", "logs"] });
      expect(spy).toHaveBeenCalledWith({
        queryKey: ["activities", "candidate", "cand-77"],
      });

      // Case C: onError without candidateId
      vi.mocked(emailApi.sendEmail).mockRejectedValueOnce(
        new Error("Send failed again"),
      );
      await expect(
        result.current.mutateAsync({
          to: "generic@example.com",
          recipientName: "Generic",
          subject: "Hello",
          body: "Body",
        }),
      ).rejects.toThrow();
      expect(spy).toHaveBeenCalledWith({ queryKey: ["email", "logs"] });
      expect(spy).toHaveBeenCalledTimes(5);
    });
  });

  describe("Domain 6: Application Hooks (6 hooks)", () => {
    it("useCreateApplicationMutation invalidates applications on success and error", async () => {
      const { queryClient, wrapper } = createWrapper();
      const spy = vi.spyOn(queryClient, "invalidateQueries");
      vi.mocked(applicationsApi.apply).mockResolvedValueOnce({
        id: "app-1",
      } as never);

      const { result } = renderHook(() => useCreateApplicationMutation(), {
        wrapper,
      });
      await result.current.mutateAsync(new FormData());
      expect(spy).toHaveBeenCalledWith({ queryKey: ["applications"] });

      vi.mocked(applicationsApi.apply).mockRejectedValueOnce(
        new Error("Apply failed"),
      );
      await expect(
        result.current.mutateAsync(new FormData()),
      ).rejects.toThrow();
      expect(spy).toHaveBeenCalledWith({ queryKey: ["applications"] });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["jobs"] });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["sourcing"] });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["notifications"] });
      expect(spy).toHaveBeenCalledWith({
        queryKey: ["organization", "nav-counts"],
      });
      expect(spy).toHaveBeenCalledTimes(8);
    });

    it("useUpdateStageMutation invalidates applications on success and error", async () => {
      const { queryClient, wrapper } = createWrapper();
      const spy = vi.spyOn(queryClient, "invalidateQueries");
      vi.mocked(applicationsApi.updateStage).mockResolvedValueOnce({
        id: "app-1",
        stage: "INTERVIEW",
      } as never);

      const { result } = renderHook(() => useUpdateStageMutation(), {
        wrapper,
      });
      await result.current.mutateAsync({ id: "app-1", stage: "INTERVIEW" });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["applications"] });
      expect(spy).toHaveBeenCalledWith({
        queryKey: ["applications", "detail", "app-1"],
      });

      vi.mocked(applicationsApi.updateStage).mockRejectedValueOnce(
        new Error("Stage conflict 409"),
      );
      await expect(
        result.current.mutateAsync({ id: "app-1", stage: "INTERVIEW" }),
      ).rejects.toThrow();
      expect(spy).toHaveBeenCalledWith({ queryKey: ["applications"] });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["jobs"] });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["sourcing"] });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["activities"] });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["interviews"] });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["notifications"] });
      expect(spy).toHaveBeenCalledTimes(9);
    });

    it("useUpdateCandidateMutation invalidates applications on success and error", async () => {
      const { queryClient, wrapper } = createWrapper();
      const spy = vi.spyOn(queryClient, "invalidateQueries");
      vi.mocked(applicationsApi.updateCandidate).mockResolvedValueOnce({
        id: "app-1",
      } as never);

      const { result } = renderHook(() => useUpdateCandidateMutation(), {
        wrapper,
      });
      await result.current.mutateAsync({
        id: "app-1",
        data: { firstName: "Updated" },
      });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["applications"] });
      expect(spy).toHaveBeenCalledWith({
        queryKey: ["applications", "detail", "app-1"],
      });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["candidates"] });

      vi.mocked(applicationsApi.updateCandidate).mockRejectedValueOnce(
        new Error("Candidate update failed"),
      );
      await expect(
        result.current.mutateAsync({
          id: "app-1",
          data: { firstName: "Updated" },
        }),
      ).rejects.toThrow();
      expect(spy).toHaveBeenCalledTimes(4);
    });

    it("useUploadDocumentMutation invalidates applications and candidates on success and error", async () => {
      const { queryClient, wrapper } = createWrapper();
      const spy = vi.spyOn(queryClient, "invalidateQueries");
      vi.mocked(applicationsApi.uploadDocument).mockResolvedValueOnce({
        id: "doc-1",
      } as never);

      const { result } = renderHook(() => useUploadDocumentMutation(), {
        wrapper,
      });
      const mockFile = new File(["dummy"], "cv.pdf", {
        type: "application/pdf",
      });
      await result.current.mutateAsync({ id: "app-1", file: mockFile });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["applications"] });
      expect(spy).toHaveBeenCalledWith({
        queryKey: ["applications", "detail", "app-1"],
      });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["candidates"] });

      vi.mocked(applicationsApi.uploadDocument).mockRejectedValueOnce(
        new Error("Upload failed"),
      );
      await expect(
        result.current.mutateAsync({ id: "app-1", file: mockFile }),
      ).rejects.toThrow();
      expect(spy).toHaveBeenCalledWith({ queryKey: ["applications"] });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["candidates"] });
      expect(spy).toHaveBeenCalledTimes(6);
    });

    it("useDeleteApplicationMutation invalidates applications and candidates on success and error", async () => {
      const { queryClient, wrapper } = createWrapper();
      const spy = vi.spyOn(queryClient, "invalidateQueries");
      vi.mocked(applicationsApi.delete).mockResolvedValueOnce({
        success: true,
      } as never);

      const { result } = renderHook(() => useDeleteApplicationMutation(), {
        wrapper,
      });
      await result.current.mutateAsync("app-1");
      expect(spy).toHaveBeenCalledWith({ queryKey: ["applications"] });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["candidates"] });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["trash"] });

      vi.mocked(applicationsApi.delete).mockRejectedValueOnce(
        new Error("Delete failed"),
      );
      await expect(result.current.mutateAsync("app-1")).rejects.toThrow();
      expect(spy).toHaveBeenCalledWith({ queryKey: ["applications"] });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["candidates"] });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["jobs"] });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["interviews"] });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["sourcing"] });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["notifications"] });
      expect(spy).toHaveBeenCalledWith({
        queryKey: ["organization", "nav-counts"],
      });
      expect(spy).toHaveBeenCalledTimes(11);
    });

    it("useDeleteDocumentMutation invalidates applications and candidates on success and error", async () => {
      const { queryClient, wrapper } = createWrapper();
      const spy = vi.spyOn(queryClient, "invalidateQueries");
      vi.mocked(applicationsApi.deleteDocument).mockResolvedValueOnce({
        success: true,
      } as never);

      const { result } = renderHook(() => useDeleteDocumentMutation(), {
        wrapper,
      });
      await result.current.mutateAsync({ id: "app-1", documentId: "doc-1" });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["applications"] });
      expect(spy).toHaveBeenCalledWith({
        queryKey: ["applications", "detail", "app-1"],
      });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["candidates"] });

      vi.mocked(applicationsApi.deleteDocument).mockRejectedValueOnce(
        new Error("Doc delete failed"),
      );
      await expect(
        result.current.mutateAsync({ id: "app-1", documentId: "doc-1" }),
      ).rejects.toThrow();
      expect(spy).toHaveBeenCalledWith({ queryKey: ["applications"] });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["candidates"] });
      expect(spy).toHaveBeenCalledTimes(6);
    });
  });

  describe("Domain 7: Candidate Hooks (5 hooks)", () => {
    it("useCreateCandidateMutation invalidates candidates on success and error", async () => {
      const { queryClient, wrapper } = createWrapper();
      const spy = vi.spyOn(queryClient, "invalidateQueries");
      vi.mocked(candidatesApi.create).mockResolvedValueOnce({
        id: "cand-1",
      } as never);

      const { result } = renderHook(() => useCreateCandidateMutation(), {
        wrapper,
      });
      await result.current.mutateAsync(new FormData());
      expect(spy).toHaveBeenCalledWith({ queryKey: ["candidates"] });
      expect(spy).toHaveBeenCalledWith({
        queryKey: ["organization", "nav-counts"],
      });

      vi.mocked(candidatesApi.create).mockRejectedValueOnce(
        new Error("Candidate create failed"),
      );
      await expect(
        result.current.mutateAsync(new FormData()),
      ).rejects.toThrow();
      expect(spy).toHaveBeenCalledTimes(4);
    });

    it("useUpdateCandidateDetailsMutation invalidates candidates, candidate detail, and applications on success and error", async () => {
      const { queryClient, wrapper } = createWrapper();
      const spy = vi.spyOn(queryClient, "invalidateQueries");
      vi.mocked(candidatesApi.update).mockResolvedValueOnce({
        id: "cand-1",
      } as never);

      const { result } = renderHook(() => useUpdateCandidateDetailsMutation(), {
        wrapper,
      });
      await result.current.mutateAsync({
        id: "cand-1",
        data: { name: "New Name" } as never,
      });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["candidates"] });
      expect(spy).toHaveBeenCalledWith({
        queryKey: ["candidates", "cand-1"],
      });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["applications"] });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["interviews"] });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["activities"] });

      vi.mocked(candidatesApi.update).mockRejectedValueOnce(
        new Error("Update failed"),
      );
      await expect(
        result.current.mutateAsync({
          id: "cand-1",
          data: { name: "New Name" } as never,
        }),
      ).rejects.toThrow();
      expect(spy).toHaveBeenCalledWith({ queryKey: ["candidates"] });
      expect(spy).toHaveBeenCalledWith({
        queryKey: ["candidates", "cand-1"],
      });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["applications"] });
      expect(spy).toHaveBeenCalledTimes(9);
    });

    it("useDeleteCandidateMutation invalidates candidates, applications, and interviews on success and error", async () => {
      const { queryClient, wrapper } = createWrapper();
      const spy = vi.spyOn(queryClient, "invalidateQueries");
      vi.mocked(candidatesApi.delete).mockResolvedValueOnce({
        success: true,
      } as never);

      const { result } = renderHook(() => useDeleteCandidateMutation(), {
        wrapper,
      });
      await result.current.mutateAsync("cand-1");
      expect(spy).toHaveBeenCalledWith({ queryKey: ["candidates"] });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["applications"] });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["interviews"] });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["trash"] });

      vi.mocked(candidatesApi.delete).mockRejectedValueOnce(
        new Error("Delete candidate failed"),
      );
      await expect(result.current.mutateAsync("cand-1")).rejects.toThrow();
      expect(spy).toHaveBeenCalledWith({ queryKey: ["candidates"] });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["applications"] });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["interviews"] });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["sourcing"] });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["activities"] });
      expect(spy).toHaveBeenCalledWith({
        queryKey: ["organization", "nav-counts"],
      });
      expect(spy).toHaveBeenCalledTimes(11);
    });

    it("useUploadCandidateDocumentMutation invalidates candidate detail and candidates on success and error", async () => {
      const { queryClient, wrapper } = createWrapper();
      const spy = vi.spyOn(queryClient, "invalidateQueries");
      vi.mocked(candidatesApi.uploadDocument).mockResolvedValueOnce({
        id: "doc-1",
      } as never);

      const { result } = renderHook(
        () => useUploadCandidateDocumentMutation(),
        { wrapper },
      );
      const mockFile = new File(["dummy"], "resume.pdf", {
        type: "application/pdf",
      });
      await result.current.mutateAsync({ id: "cand-1", file: mockFile });
      expect(spy).toHaveBeenCalledWith({
        queryKey: ["candidates", "cand-1"],
      });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["candidates"] });

      vi.mocked(candidatesApi.uploadDocument).mockRejectedValueOnce(
        new Error("Upload doc failed"),
      );
      await expect(
        result.current.mutateAsync({ id: "cand-1", file: mockFile }),
      ).rejects.toThrow();
      expect(spy).toHaveBeenCalledWith({
        queryKey: ["candidates", "cand-1"],
      });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["candidates"] });
      expect(spy).toHaveBeenCalledTimes(6);
    });

    it("useDeleteCandidateDocumentMutation invalidates candidate detail and candidates on success and error", async () => {
      const { queryClient, wrapper } = createWrapper();
      const spy = vi.spyOn(queryClient, "invalidateQueries");
      vi.mocked(candidatesApi.deleteDocument).mockResolvedValueOnce({
        success: true,
      } as never);

      const { result } = renderHook(
        () => useDeleteCandidateDocumentMutation(),
        { wrapper },
      );
      await result.current.mutateAsync({ id: "cand-1", documentId: "doc-1" });
      expect(spy).toHaveBeenCalledWith({
        queryKey: ["candidates", "cand-1"],
      });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["candidates"] });

      vi.mocked(candidatesApi.deleteDocument).mockRejectedValueOnce(
        new Error("Delete doc failed"),
      );
      await expect(
        result.current.mutateAsync({ id: "cand-1", documentId: "doc-1" }),
      ).rejects.toThrow();
      expect(spy).toHaveBeenCalledWith({
        queryKey: ["candidates", "cand-1"],
      });
      expect(spy).toHaveBeenCalledWith({ queryKey: ["candidates"] });
      expect(spy).toHaveBeenCalledTimes(6);
    });
  });

  describe("Multi-Tenant Query Isolation (keepPreviousDataForSameOrg & Org-Scoped Keys)", () => {
    it("preserves previousData across pagination within the same org and clears immediately when orgId changes", () => {
      const sameOrgPlaceholder = keepPreviousDataForSameOrg<{
        items: string[];
      }>("org-1");

      expect(
        sameOrgPlaceholder({ items: ["org-1-job"] }, {
          queryKey: ["jobs", { orgId: "org-1" }, 1, 20],
        } as never),
      ).toEqual({ items: ["org-1-job"] });

      const crossOrgPlaceholder = keepPreviousDataForSameOrg<{
        items: string[];
      }>("org-2");

      expect(
        crossOrgPlaceholder({ items: ["org-1-job"] }, {
          queryKey: ["jobs", { orgId: "org-1" }, 1, 20],
        } as never),
      ).toBeUndefined();

      expect(
        crossOrgPlaceholder({ items: ["org-1-app"] }, {
          queryKey: ["applications", "paginated", { orgId: "org-1", page: 1 }],
        } as never),
      ).toBeUndefined();

      const signedOutPlaceholder = keepPreviousDataForSameOrg<{
        items: string[];
      }>(null);
      expect(
        signedOutPlaceholder({ items: ["org-1-job"] }, {
          queryKey: ["jobs", { orgId: "org-1" }, 1, 20],
        } as never),
      ).toBeUndefined();
    });

    it("always includes explicit orgId/userId scoping object even when undefined (H-11)", () => {
      expect(queryKeys.myOrg()).toEqual([
        "organization",
        "my",
        { orgId: null },
      ]);
      expect(queryKeys.myOrg("org-2")).toEqual([
        "organization",
        "my",
        { orgId: "org-2" },
      ]);
      expect(queryKeys.myPermissions()).toEqual([
        "auth",
        "me",
        "permissions",
        { orgId: null },
      ]);
      expect(queryKeys.myPermissions("org-2", "RECRUITER")).toEqual([
        "auth",
        "me",
        "permissions",
        { orgId: "org-2", role: "RECRUITER" },
      ]);
      expect(queryKeys.candidate("c-1")).toEqual([
        "candidates",
        "c-1",
        { orgId: null },
      ]);
      expect(queryKeys.interview("i-1")).toEqual([
        "interviews",
        "detail",
        "i-1",
        { orgId: null },
      ]);
      expect(queryKeys.orgMembers()).toEqual([
        "organization",
        "members",
        { orgId: null },
      ]);
      expect(queryKeys.deletedOrgs()).toEqual([
        "organization",
        "deleted",
        { userId: null },
      ]);
      expect(queryKeys.notificationPreferences("org-2", "u-1")).toEqual([
        "notification-preferences",
        { orgId: "org-2", userId: "u-1" },
      ]);
    });
  });
});
