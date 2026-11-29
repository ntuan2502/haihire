import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";
import {
  useMarkAllNotificationsReadMutation,
  useMarkNotificationReadMutation,
  useMarkNotificationUnreadMutation,
} from "./use-notification-queries";
import { notificationsApi } from "@/lib/api/notifications";
import { toast } from "@/lib/toast";

vi.mock("@/lib/api/notifications", () => ({
  notificationsApi: {
    list: vi.fn(),
    markRead: vi.fn(),
    markUnread: vi.fn(),
  },
}));

vi.mock("@/lib/toast", () => ({
  toast: {
    error: vi.fn(),
    success: vi.fn(),
  },
}));

vi.mock("@/i18n", () => ({
  useI18n: () => ({
    t: (key: string) => {
      const dict: Record<string, string> = {
        "notificationInbox.readError": "Không thể đánh dấu đã đọc",
        "notificationInbox.unreadError": "Không thể đánh dấu chưa đọc",
        "errors.FORBIDDEN": "Bạn không có quyền thực hiện thao tác này",
      };
      return dict[key] || key;
    },
  }),
}));

describe("use-notification-queries", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const createWrapper = () => {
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
  };

  it("localizes API errors via getApiErrorMessage and falls back cleanly on read/unread mutations (L-06/M-10)", async () => {
    const { queryClient, wrapper } = createWrapper();
    const spy = vi.spyOn(queryClient, "invalidateQueries");

    vi.mocked(notificationsApi.markRead).mockRejectedValueOnce({
      response: { status: 403, data: { code: "FORBIDDEN" } },
    });
    const { result: readHook } = renderHook(
      () => useMarkNotificationReadMutation(),
      { wrapper },
    );
    await expect(readHook.current.mutateAsync("notif-1")).rejects.toBeDefined();
    expect(toast.error).toHaveBeenCalledWith(
      "Bạn không có quyền thực hiện thao tác này",
    );
    expect(spy).toHaveBeenCalledWith({ queryKey: ["notifications"] });

    vi.mocked(notificationsApi.markRead).mockRejectedValueOnce({});
    const { result: allReadHook } = renderHook(
      () => useMarkAllNotificationsReadMutation(),
      { wrapper },
    );
    await expect(allReadHook.current.mutateAsync()).rejects.toBeDefined();
    expect(toast.error).toHaveBeenCalledWith("Không thể đánh dấu đã đọc");

    vi.mocked(notificationsApi.markUnread).mockResolvedValueOnce(
      undefined as never,
    );
    const { result: unreadHook } = renderHook(
      () => useMarkNotificationUnreadMutation(),
      { wrapper },
    );
    await unreadHook.current.mutateAsync("notif-2");
    expect(spy).toHaveBeenCalledWith({ queryKey: ["notifications"] });

    vi.mocked(notificationsApi.markUnread).mockRejectedValueOnce({});
    await expect(
      unreadHook.current.mutateAsync("notif-2"),
    ).rejects.toBeDefined();
    expect(toast.error).toHaveBeenCalledWith("Không thể đánh dấu chưa đọc");
  });
});
