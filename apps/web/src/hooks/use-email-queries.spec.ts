import React from "react";
import { describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { emailApi } from "@/lib/api";
import {
  useCreateEmailTemplateMutation,
  useDeleteEmailTemplateMutation,
  useDuplicateEmailTemplateMutation,
  useEmailFlows,
  useEmailLogs,
  useEmailSettings,
  useEmailTemplates,
  useSendEmailMutation,
  useSendTestEmailMutation,
  useUpdateEmailFlowMutation,
  useUpdateEmailSettingsMutation,
  useUpdateEmailTemplateMutation,
} from "./use-email-queries";

vi.mock("@/context/auth-context", () => ({
  useAuth: () => ({ user: { id: "usr-1", organizationId: "org-1" } }),
}));

vi.mock("@/lib/api", () => ({
  emailApi: {
    getTemplates: vi.fn(),
    createTemplate: vi.fn(),
    updateTemplate: vi.fn(),
    duplicateTemplate: vi.fn(),
    deleteTemplate: vi.fn(),
    getFlows: vi.fn(),
    updateFlow: vi.fn(),
    getSettings: vi.fn(),
    updateSettings: vi.fn(),
    sendTestEmail: vi.fn(),
    getLogs: vi.fn(),
    sendEmail: vi.fn(),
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

describe("use-email-queries", () => {
  it("loads templates, flows, settings, and email logs", async () => {
    vi.mocked(emailApi.getTemplates).mockResolvedValue([] as never);
    vi.mocked(emailApi.getFlows).mockResolvedValue([] as never);
    vi.mocked(emailApi.getSettings).mockResolvedValue({
      provider: "SMTP",
    } as never);
    vi.mocked(emailApi.getLogs).mockResolvedValue({
      data: [],
      total: 0,
      page: 1,
      limit: 20,
      totalPages: 0,
    } as never);

    const { wrapper } = createWrapper();
    const tplHook = renderHook(() => useEmailTemplates(), { wrapper });
    const flowsHook = renderHook(() => useEmailFlows(), { wrapper });
    const settingsHook = renderHook(() => useEmailSettings(), { wrapper });
    const logsHook = renderHook(() => useEmailLogs({ page: 1 }), { wrapper });

    await waitFor(() => expect(tplHook.result.current.isSuccess).toBe(true));
    await waitFor(() => expect(flowsHook.result.current.isSuccess).toBe(true));
    await waitFor(() =>
      expect(settingsHook.result.current.isSuccess).toBe(true),
    );
    await waitFor(() => expect(logsHook.result.current.isSuccess).toBe(true));
  });

  it("handles template CRUD, flows, settings, test email, and send email mutations", async () => {
    vi.mocked(emailApi.createTemplate).mockResolvedValue({
      id: "t-1",
    } as never);
    vi.mocked(emailApi.updateTemplate).mockResolvedValue({
      id: "t-1",
    } as never);
    vi.mocked(emailApi.duplicateTemplate).mockResolvedValue({
      id: "t-2",
    } as never);
    vi.mocked(emailApi.deleteTemplate).mockResolvedValue({} as never);
    vi.mocked(emailApi.updateFlow).mockResolvedValue({} as never);
    vi.mocked(emailApi.updateSettings).mockResolvedValue({} as never);
    vi.mocked(emailApi.sendTestEmail).mockResolvedValue({
      sent: true,
    } as never);
    vi.mocked(emailApi.sendEmail).mockResolvedValue({ sent: true } as never);

    const { queryClient, wrapper } = createWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    const createMut = renderHook(() => useCreateEmailTemplateMutation(), {
      wrapper,
    });
    const updateMut = renderHook(() => useUpdateEmailTemplateMutation(), {
      wrapper,
    });
    const dupMut = renderHook(() => useDuplicateEmailTemplateMutation(), {
      wrapper,
    });
    const delMut = renderHook(() => useDeleteEmailTemplateMutation(), {
      wrapper,
    });
    const flowMut = renderHook(() => useUpdateEmailFlowMutation(), { wrapper });
    const settingMut = renderHook(() => useUpdateEmailSettingsMutation(), {
      wrapper,
    });
    const testMut = renderHook(() => useSendTestEmailMutation(), { wrapper });
    const sendMut = renderHook(() => useSendEmailMutation(), { wrapper });

    await act(async () => {
      await createMut.result.current.mutateAsync({
        name: "Offer",
        subject: "S",
        body: "B",
      } as never);
      await updateMut.result.current.mutateAsync({
        type: "CUSTOM",
        data: { subject: "S2" },
      });
      await dupMut.result.current.mutateAsync({ id: "t-1", name: "Offer 2" });
      await delMut.result.current.mutateAsync("t-1");
      await flowMut.result.current.mutateAsync({
        flowKey: "INTERVIEW_SCHEDULED",
        data: { enabled: true } as never,
      });
      await settingMut.result.current.mutateAsync({
        provider: "SMTP",
      } as never);
      await testMut.result.current.mutateAsync("qa@example.com");
      await sendMut.result.current.mutateAsync({
        to: "c@example.com",
        recipientName: "Cand",
        subject: "Hi",
        body: "Hello",
        candidateId: "cand-1",
        applicationId: "app-1",
      });
    });

    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: ["email", "templates"],
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["email", "logs"] });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: ["activities", "candidate", "cand-1"],
    });
  });
});
