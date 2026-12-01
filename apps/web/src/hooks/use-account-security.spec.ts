import React from "react";
import { describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { authApi } from "@/lib/api/auth";
import {
  useRevokeOtherSessionsMutation,
  useRevokeSessionMutation,
  useUserSecurityLogsQuery,
  useUserSessionsQuery,
} from "./use-account-security";

vi.mock("@/context/auth-context", () => ({
  useAuth: () => ({ user: { id: "usr-1", organizationId: "org-1" } }),
}));

vi.mock("@/lib/api/auth", () => ({
  authApi: {
    getSessions: vi.fn(),
    revokeSession: vi.fn(),
    revokeOtherSessions: vi.fn(),
    getSecurityLogs: vi.fn(),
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

describe("use-account-security hooks", () => {
  it("loads user sessions and security logs via authApi", async () => {
    vi.mocked(authApi.getSessions).mockResolvedValue([
      { id: "sess-1" },
    ] as never);
    vi.mocked(authApi.getSecurityLogs).mockResolvedValue({
      items: [],
      total: 0,
    } as never);

    const { wrapper } = createWrapper();
    const sessionsHook = renderHook(() => useUserSessionsQuery(), { wrapper });
    const logsHook = renderHook(
      () => useUserSecurityLogsQuery({ limit: 20, offset: 0 }),
      { wrapper },
    );

    await waitFor(() =>
      expect(sessionsHook.result.current.isSuccess).toBe(true),
    );
    await waitFor(() => expect(logsHook.result.current.isSuccess).toBe(true));
    expect(authApi.getSessions).toHaveBeenCalledTimes(1);
    expect(authApi.getSecurityLogs).toHaveBeenCalledWith({
      limit: 20,
      offset: 0,
    });
  });

  it("revokes individual and other sessions and invalidates sessions + security logs caches", async () => {
    vi.mocked(authApi.revokeSession).mockResolvedValue({
      revoked: true,
    } as never);
    vi.mocked(authApi.revokeOtherSessions).mockResolvedValue({
      count: 2,
    } as never);

    const { queryClient, wrapper } = createWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    const revokeOne = renderHook(() => useRevokeSessionMutation(), { wrapper });
    await act(async () => {
      await revokeOne.result.current.mutateAsync("sess-2");
    });
    expect(authApi.revokeSession).toHaveBeenCalledWith("sess-2");

    const revokeOthers = renderHook(() => useRevokeOtherSessionsMutation(), {
      wrapper,
    });
    await act(async () => {
      await revokeOthers.result.current.mutateAsync();
    });
    expect(authApi.revokeOtherSessions).toHaveBeenCalledTimes(1);
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: ["auth", "security-logs"],
    });
  });
});
