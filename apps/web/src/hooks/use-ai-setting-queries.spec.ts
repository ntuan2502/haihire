import React from "react";
import { describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { aiSettingsApi, jobsApi } from "@/lib/api";
import {
  useAiOverviewQuery,
  useAiStatusQuery,
  useCreateAiConnectionMutation,
  useDeleteAiConnectionMutation,
  useGenerateScoringCriteriaMutation,
  useGenerateScreeningQuestionsMutation,
  useTestAiConnectionMutation,
  useTestAiRouteMutation,
  useUpdateAiConnectionMutation,
  useUpdateAiPolicyMutation,
  useUpdateAiRoutesMutation,
} from "./use-ai-setting-queries";

vi.mock("@/context/auth-context", () => ({
  useAuth: () => ({ user: { id: "usr-1", organizationId: "org-1" } }),
}));

vi.mock("@/lib/api", () => ({
  aiSettingsApi: {
    getStatus: vi.fn(),
    getOverview: vi.fn(),
    updatePolicy: vi.fn(),
    createConnection: vi.fn(),
    updateConnection: vi.fn(),
    deleteConnection: vi.fn(),
    testConnection: vi.fn(),
    updateRoutes: vi.fn(),
    testRoute: vi.fn(),
  },
  jobsApi: {
    generateScreeningQuestions: vi.fn(),
    generateScoringCriteria: vi.fn(),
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

describe("use-ai-setting-queries", () => {
  it("loads AI status and overview queries when enabled", async () => {
    vi.mocked(aiSettingsApi.getStatus).mockResolvedValue({
      enabled: true,
    } as never);
    vi.mocked(aiSettingsApi.getOverview).mockResolvedValue({
      connections: [],
    } as never);

    const { wrapper } = createWrapper();
    const statusHook = renderHook(() => useAiStatusQuery(), { wrapper });
    const overviewHook = renderHook(() => useAiOverviewQuery(), { wrapper });

    await waitFor(() => expect(statusHook.result.current.isSuccess).toBe(true));
    await waitFor(() =>
      expect(overviewHook.result.current.isSuccess).toBe(true),
    );
    expect(aiSettingsApi.getStatus).toHaveBeenCalledTimes(1);
    expect(aiSettingsApi.getOverview).toHaveBeenCalledTimes(1);
  });

  it("executes policy, connection CRUD, routing, and AI generation mutations", async () => {
    vi.mocked(aiSettingsApi.updatePolicy).mockResolvedValue({} as never);
    vi.mocked(aiSettingsApi.createConnection).mockResolvedValue({
      id: "c1",
    } as never);
    vi.mocked(aiSettingsApi.updateConnection).mockResolvedValue({
      id: "c1",
    } as never);
    vi.mocked(aiSettingsApi.deleteConnection).mockResolvedValue({} as never);
    vi.mocked(aiSettingsApi.testConnection).mockResolvedValue({
      ok: true,
    } as never);
    vi.mocked(aiSettingsApi.updateRoutes).mockResolvedValue({} as never);
    vi.mocked(aiSettingsApi.testRoute).mockResolvedValue({ ok: true } as never);
    vi.mocked(jobsApi.generateScreeningQuestions).mockResolvedValue(
      [] as never,
    );
    vi.mocked(jobsApi.generateScoringCriteria).mockResolvedValue([] as never);

    const { queryClient, wrapper } = createWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    const policyMut = renderHook(() => useUpdateAiPolicyMutation(), {
      wrapper,
    });
    const createMut = renderHook(() => useCreateAiConnectionMutation(), {
      wrapper,
    });
    const updateMut = renderHook(() => useUpdateAiConnectionMutation(), {
      wrapper,
    });
    const deleteMut = renderHook(() => useDeleteAiConnectionMutation(), {
      wrapper,
    });
    const testConnMut = renderHook(() => useTestAiConnectionMutation(), {
      wrapper,
    });
    const routesMut = renderHook(() => useUpdateAiRoutesMutation(), {
      wrapper,
    });
    const testRouteMut = renderHook(() => useTestAiRouteMutation(), {
      wrapper,
    });
    const genQMut = renderHook(() => useGenerateScreeningQuestionsMutation(), {
      wrapper,
    });
    const genCMut = renderHook(() => useGenerateScoringCriteriaMutation(), {
      wrapper,
    });

    await act(async () => {
      await policyMut.result.current.mutateAsync({ enabled: true } as never);
      await createMut.result.current.mutateAsync({ name: "G" } as never);
      await updateMut.result.current.mutateAsync({
        id: "c1",
        data: { name: "G2" } as never,
      });
      await deleteMut.result.current.mutateAsync("c1");
      await testConnMut.result.current.mutateAsync({
        provider: "OPENAI",
      } as never);
      await routesMut.result.current.mutateAsync({ routes: [] } as never);
      await testRouteMut.result.current.mutateAsync(
        "APPLICATION_SCORING" as never,
      );
      await genQMut.result.current.mutateAsync({ title: "SWE" } as never);
      await genCMut.result.current.mutateAsync({ title: "SWE" } as never);
    });

    expect(aiSettingsApi.deleteConnection).toHaveBeenCalledWith("c1");
    expect(aiSettingsApi.testRoute).toHaveBeenCalledWith("APPLICATION_SCORING");
    expect(jobsApi.generateScreeningQuestions).toHaveBeenCalledTimes(1);
    expect(jobsApi.generateScoringCriteria).toHaveBeenCalledTimes(1);
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["ai-settings"] });
  });
});
