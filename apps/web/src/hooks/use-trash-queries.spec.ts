import React from "react";
import { describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { trashApi } from "@/lib/api";
import {
  useRestoreTrashItemMutation,
  useTrashItems,
} from "./use-trash-queries";

vi.mock("@/context/auth-context", () => ({
  useAuth: () => ({ user: { id: "user-1", organizationId: "org-1" } }),
}));

vi.mock("@/lib/api", () => ({
  trashApi: {
    list: vi.fn(),
    restore: vi.fn(),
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

describe("use-trash-queries", () => {
  it("fetches trash list and respects enabled option", async () => {
    vi.mocked(trashApi.list).mockResolvedValue({
      items: [],
      total: 0,
    } as never);
    const { wrapper } = createWrapper();

    const disabledHook = renderHook(
      () => useTrashItems("job", { enabled: false }),
      { wrapper },
    );
    expect(disabledHook.result.current.fetchStatus).toBe("idle");
    expect(trashApi.list).not.toHaveBeenCalled();

    const { result } = renderHook(() => useTrashItems("job"), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(trashApi.list).toHaveBeenCalledWith({
      type: "job",
      page: 1,
      limit: 20,
    });

    const pagedHook = renderHook(
      () => useTrashItems("all", { page: 2, limit: 50 }),
      { wrapper },
    );
    await waitFor(() => expect(pagedHook.result.current.isSuccess).toBe(true));
    expect(trashApi.list).toHaveBeenLastCalledWith({
      type: "all",
      page: 2,
      limit: 50,
    });
  });

  it("invalidates trash, audit-logs, and related entity caches after restoring an item", async () => {
    vi.mocked(trashApi.restore).mockResolvedValue({ restored: true } as never);
    const { queryClient, wrapper } = createWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    const { result } = renderHook(() => useRestoreTrashItemMutation(), {
      wrapper,
    });

    await act(async () => {
      await result.current.mutateAsync({ entityType: "job", id: "job-1" });
    });

    expect(trashApi.restore).toHaveBeenCalledWith("job", "job-1");
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["trash"] });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: ["organization", "audit-logs"],
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["jobs"] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["applications"] });
  });
});
