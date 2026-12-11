import React from "react";
import { describe, expect, it, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { activitiesApi } from "@/lib/api";
import {
  useApplicationActivities,
  useCandidateActivities,
} from "./use-activity-queries";

const mockHasPerm = vi.fn(() => true);

vi.mock("@/context/auth-context", () => ({
  useAuth: () => ({ user: { id: "usr-1", organizationId: "org-1" } }),
}));

vi.mock("./use-has-permission", () => ({
  useHasPermission: () => mockHasPerm(),
  useHasAnyPermission: () => mockHasPerm(),
}));

vi.mock("@/lib/api", () => ({
  activitiesApi: {
    getByCandidate: vi.fn(),
    getByApplication: vi.fn(),
  },
}));

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return {
    wrapper: ({ children }: { children: React.ReactNode }) =>
      React.createElement(
        QueryClientProvider,
        { client: queryClient },
        children,
      ),
  };
}

describe("use-activity-queries", () => {
  it("fetches candidate and application activities when permitted and IDs exist", async () => {
    mockHasPerm.mockReturnValue(true);
    vi.mocked(activitiesApi.getByCandidate).mockResolvedValue({
      data: [{ id: "act-1" }],
      total: 1,
      page: 1,
      limit: 20,
      totalPages: 1,
    } as never);
    vi.mocked(activitiesApi.getByApplication).mockResolvedValue({
      data: [{ id: "act-2" }],
      total: 1,
      page: 2,
      limit: 10,
      totalPages: 1,
    } as never);

    const { wrapper } = createWrapper();
    const candHook = renderHook(
      () => useCandidateActivities("cand-1", { page: 1, limit: 20 }),
      { wrapper },
    );
    const appHook = renderHook(
      () => useApplicationActivities("app-1", { page: 2, limit: 10 }),
      { wrapper },
    );

    await waitFor(() => expect(candHook.result.current.isSuccess).toBe(true));
    await waitFor(() => expect(appHook.result.current.isSuccess).toBe(true));
    expect(activitiesApi.getByCandidate).toHaveBeenCalledWith("cand-1", {
      organizationId: "org-1",
      page: 1,
      limit: 20,
    });
    expect(activitiesApi.getByApplication).toHaveBeenCalledWith("app-1", {
      organizationId: "org-1",
      page: 2,
      limit: 10,
    });
  });

  it("stays idle when ID is missing or permission is denied", () => {
    mockHasPerm.mockReturnValue(false);
    const { wrapper } = createWrapper();

    const noId = renderHook(() => useCandidateActivities(null), { wrapper });
    const denied = renderHook(() => useApplicationActivities("app-1"), {
      wrapper,
    });

    expect(noId.result.current.fetchStatus).toBe("idle");
    expect(denied.result.current.fetchStatus).toBe("idle");
    expect(activitiesApi.getByCandidate).not.toHaveBeenCalled();
    expect(activitiesApi.getByApplication).not.toHaveBeenCalled();
  });
});
