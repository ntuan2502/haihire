import React from "react";
import { describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { sourcingApi } from "@/lib/api";
import {
  useAttributionLogQuery,
  useCreateTrackingLinkMutation,
  useDeleteTrackingLinkMutation,
  useSourcingStatsQuery,
  useTrackingLinkDetailQuery,
  useTrackingLinksQuery,
  useUpdateTrackingLinkMutation,
} from "./use-sourcing-queries";

vi.mock("@/context/auth-context", () => ({
  useAuth: () => ({ user: { id: "usr-1", organizationId: "org-1" } }),
}));

vi.mock("@/lib/api", () => ({
  sourcingApi: {
    getStats: vi.fn(),
    getLinks: vi.fn(),
    getLinkDetails: vi.fn(),
    getAttributionLog: vi.fn(),
    createLink: vi.fn(),
    updateLink: vi.fn(),
    deleteLink: vi.fn(),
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

describe("use-sourcing-queries", () => {
  it("loads sourcing stats, tracking links, details, and attribution log", async () => {
    vi.mocked(sourcingApi.getStats).mockResolvedValue({
      totalClicks: 5,
    } as never);
    vi.mocked(sourcingApi.getLinks).mockResolvedValue({
      data: [],
      total: 0,
    } as never);
    vi.mocked(sourcingApi.getLinkDetails).mockResolvedValue({
      id: "l-1",
    } as never);
    vi.mocked(sourcingApi.getAttributionLog).mockResolvedValue({
      data: [],
      total: 0,
    } as never);

    const { wrapper } = createWrapper();
    const statsHook = renderHook(
      () => useSourcingStatsQuery({ timeRange: "30d" }),
      {
        wrapper,
      },
    );
    const linksHook = renderHook(() => useTrackingLinksQuery({ page: 1 }), {
      wrapper,
    });
    const detailHook = renderHook(
      () => useTrackingLinkDetailQuery("l-1", { timeRange: "7d" }),
      { wrapper },
    );
    const logHook = renderHook(
      () => useAttributionLogQuery({ search: "alice" }),
      {
        wrapper,
      },
    );

    await waitFor(() => expect(statsHook.result.current.isSuccess).toBe(true));
    await waitFor(() => expect(linksHook.result.current.isSuccess).toBe(true));
    await waitFor(() => expect(detailHook.result.current.isSuccess).toBe(true));
    await waitFor(() => expect(logHook.result.current.isSuccess).toBe(true));
  });

  it("mutates tracking links and invalidates sourcing, trash, and audit-logs on success or error", async () => {
    vi.mocked(sourcingApi.createLink).mockResolvedValue({ id: "l-1" } as never);
    vi.mocked(sourcingApi.updateLink).mockResolvedValue({ id: "l-1" } as never);
    vi.mocked(sourcingApi.deleteLink).mockRejectedValueOnce(new Error("fail"));

    const { queryClient, wrapper } = createWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    const createMut = renderHook(() => useCreateTrackingLinkMutation(), {
      wrapper,
    });
    const updateMut = renderHook(() => useUpdateTrackingLinkMutation(), {
      wrapper,
    });
    const deleteMut = renderHook(() => useDeleteTrackingLinkMutation(), {
      wrapper,
    });

    await act(async () => {
      await createMut.result.current.mutateAsync({ name: "LinkedIn" } as never);
      await updateMut.result.current.mutateAsync({
        id: "l-1",
        data: { name: "LI" } as never,
      });
      await expect(deleteMut.result.current.mutateAsync("l-1")).rejects.toThrow(
        "fail",
      );
    });

    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["sourcing"] });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: ["organization", "audit-logs"],
    });
  });
});
