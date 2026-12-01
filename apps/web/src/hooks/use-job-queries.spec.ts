import React from "react";
import { describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { jobsApi } from "@/lib/api";
import {
  useAllJobs,
  useAllPublicJobs,
  useCreateJobMutation,
  useDeleteJobMutation,
  useJob,
  useJobStages,
  useJobs,
  useOpenJobs,
  useUpdateJobMutation,
  useUpdateJobStagesMutation,
} from "./use-job-queries";

vi.mock("@/context/auth-context", () => ({
  useAuth: () => ({ user: { id: "usr-1", organizationId: "org-1" } }),
}));

vi.mock("@/lib/api", () => ({
  jobsApi: {
    getAll: vi.fn(),
    getById: vi.fn(),
    getPublic: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    getStages: vi.fn(),
    updateStages: vi.fn(),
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

describe("use-job-queries", () => {
  it("loads paginated, all, open, public, single job, and pipeline stages", async () => {
    vi.mocked(jobsApi.getAll).mockResolvedValue({
      data: [{ id: "job-1" }],
      total: 1,
      page: 1,
      limit: 20,
      totalPages: 1,
    } as never);
    vi.mocked(jobsApi.getById).mockResolvedValue({ id: "job-1" } as never);
    vi.mocked(jobsApi.getPublic).mockResolvedValue({ data: [] } as never);
    vi.mocked(jobsApi.getStages).mockResolvedValue([{ id: "st-1" }] as never);

    const { wrapper } = createWrapper();
    const listHook = renderHook(() => useJobs("org-1", { page: 1 }), {
      wrapper,
    });
    const allHook = renderHook(() => useAllJobs("org-1"), { wrapper });
    const openHook = renderHook(() => useOpenJobs("org-1"), { wrapper });
    const singleHook = renderHook(() => useJob("job-1"), { wrapper });
    const publicHook = renderHook(() => useAllPublicJobs(), { wrapper });
    const stagesHook = renderHook(() => useJobStages("job-1"), { wrapper });

    await waitFor(() => expect(listHook.result.current.isSuccess).toBe(true));
    await waitFor(() => expect(allHook.result.current.isSuccess).toBe(true));
    await waitFor(() => expect(openHook.result.current.isSuccess).toBe(true));
    await waitFor(() => expect(singleHook.result.current.isSuccess).toBe(true));
    await waitFor(() => expect(publicHook.result.current.isSuccess).toBe(true));
    await waitFor(() => expect(stagesHook.result.current.isSuccess).toBe(true));
    expect(allHook.result.current.data).toEqual([{ id: "job-1" }]);
  });

  it("paginates all pages when totalPages > 1 for useAllJobs and useAllPublicJobs", async () => {
    vi.mocked(jobsApi.getAll).mockImplementation(async (params) => {
      if (params?.page === 1) {
        return {
          data: [{ id: "job-1" }],
          total: 2,
          page: 1,
          limit: 100,
          totalPages: 2,
        } as never;
      }
      return {
        data: [{ id: "job-2" }],
        total: 2,
        page: 2,
        limit: 100,
        totalPages: 2,
      } as never;
    });
    vi.mocked(jobsApi.getPublic).mockImplementation(async (params) => {
      if (params?.page === 1) {
        return {
          data: [{ id: "pub-1" }],
          total: 2,
          page: 1,
          limit: 100,
          totalPages: 2,
        } as never;
      }
      return {
        data: [{ id: "pub-2" }],
        total: 2,
        page: 2,
        limit: 100,
        totalPages: 2,
      } as never;
    });

    const { wrapper } = createWrapper();
    const allHook = renderHook(() => useAllJobs("org-1"), { wrapper });
    const publicHook = renderHook(() => useAllPublicJobs(), { wrapper });

    await waitFor(() => expect(allHook.result.current.isSuccess).toBe(true));
    await waitFor(() => expect(publicHook.result.current.isSuccess).toBe(true));

    expect(allHook.result.current.data).toEqual([
      { id: "job-1" },
      { id: "job-2" },
    ]);
    expect(publicHook.result.current.data).toEqual([
      { id: "pub-1" },
      { id: "pub-2" },
    ]);
    expect(jobsApi.getPublic).toHaveBeenCalledWith({ page: 1, limit: 100 });
    expect(jobsApi.getPublic).toHaveBeenCalledWith({ page: 2, limit: 100 });
  });

  it("handles job create, update, delete, and pipeline stages update mutations", async () => {
    vi.mocked(jobsApi.create).mockResolvedValue({ id: "job-1" } as never);
    vi.mocked(jobsApi.update).mockResolvedValue({ id: "job-1" } as never);
    vi.mocked(jobsApi.delete).mockResolvedValue({} as never);
    vi.mocked(jobsApi.updateStages).mockResolvedValue([] as never);

    const { queryClient, wrapper } = createWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    const createMut = renderHook(() => useCreateJobMutation(), { wrapper });
    const updateMut = renderHook(() => useUpdateJobMutation(), { wrapper });
    const delMut = renderHook(() => useDeleteJobMutation(), { wrapper });
    const stagesMut = renderHook(() => useUpdateJobStagesMutation(), {
      wrapper,
    });

    await act(async () => {
      await createMut.result.current.mutateAsync({ title: "SWE" } as never);
      await updateMut.result.current.mutateAsync({
        id: "job-1",
        data: { title: "Staff SWE" } as never,
      });
      await delMut.result.current.mutateAsync("job-1");
      await stagesMut.result.current.mutateAsync({
        jobId: "job-1",
        stages: [
          { name: "Applied", category: "APPLIED", orderIndex: 0 },
        ] as never,
      });
    });

    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["jobs"] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["trash"] });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: ["jobs", "job-1"],
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: ["jobs", "stages", "job-1", { orgId: "org-1" }],
    });
  });
});
