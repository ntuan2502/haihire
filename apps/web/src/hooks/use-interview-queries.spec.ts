import React from "react";
import { describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { interviewsApi } from "@/lib/api";
import {
  useCreateInterviewMutation,
  useDeleteInterviewMutation,
  useInterview,
  useInterviews,
  useSubmitScorecardMutation,
  useUpdateInterviewMutation,
} from "./use-interview-queries";

vi.mock("@/context/auth-context", () => ({
  useAuth: () => ({ user: { id: "usr-1", organizationId: "org-1" } }),
}));

vi.mock("@/lib/api", () => ({
  interviewsApi: {
    getAll: vi.fn(),
    getById: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    submitScorecard: vi.fn(),
    delete: vi.fn(),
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

describe("use-interview-queries", () => {
  it("fetches paginated interviews and single interview by ID", async () => {
    vi.mocked(interviewsApi.getAll).mockResolvedValue({
      data: [{ id: "intv-1" }],
      total: 1,
      page: 1,
      limit: 15,
      totalPages: 1,
    } as never);
    vi.mocked(interviewsApi.getById).mockResolvedValue({
      id: "intv-1",
    } as never);

    const { wrapper } = createWrapper();
    const listHook = renderHook(() => useInterviews({ page: 1 }), { wrapper });
    const detailHook = renderHook(() => useInterview("intv-1"), { wrapper });

    await waitFor(() => expect(listHook.result.current.isSuccess).toBe(true));
    await waitFor(() => expect(detailHook.result.current.isSuccess).toBe(true));
    expect(interviewsApi.getAll).toHaveBeenCalledWith(
      expect.objectContaining({ organizationId: "org-1", page: 1 }),
    );
    expect(interviewsApi.getById).toHaveBeenCalledWith("intv-1");
  });

  it("handles create, update, scorecard submit, and delete mutations with invalidation", async () => {
    vi.mocked(interviewsApi.create).mockResolvedValue({
      id: "intv-1",
    } as never);
    vi.mocked(interviewsApi.update).mockResolvedValue({
      id: "intv-1",
    } as never);
    vi.mocked(interviewsApi.submitScorecard).mockResolvedValue({
      id: "intv-1",
    } as never);
    vi.mocked(interviewsApi.delete).mockResolvedValue({
      deleted: true,
    } as never);

    const { queryClient, wrapper } = createWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    const createMut = renderHook(() => useCreateInterviewMutation(), {
      wrapper,
    });
    const updateMut = renderHook(() => useUpdateInterviewMutation(), {
      wrapper,
    });
    const scoreMut = renderHook(() => useSubmitScorecardMutation(), {
      wrapper,
    });
    const delMut = renderHook(() => useDeleteInterviewMutation(), { wrapper });

    await act(async () => {
      await createMut.result.current.mutateAsync({
        applicationId: "app-1",
      } as never);
      await updateMut.result.current.mutateAsync({
        id: "intv-1",
        data: { round: 2 } as never,
      });
      await scoreMut.result.current.mutateAsync({
        id: "intv-1",
        scorecard: { overallRating: 5 },
      });
      await delMut.result.current.mutateAsync("intv-1");
    });

    expect(interviewsApi.submitScorecard).toHaveBeenCalledWith("intv-1", {
      overallRating: 5,
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: ["interviews", "detail", "intv-1"],
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["trash"] });
  });
});
