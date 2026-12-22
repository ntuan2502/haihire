import type { ReactElement } from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { TrashListResponse } from "@haihire/shared";
import { I18nProvider } from "@/i18n";
import { vi as viLocale } from "@/i18n/locales/vi";
import TrashSettingsPage from "./page";

const {
  mockTrashData,
  mockUseTrashItems,
  mockRestoreMutateAsync,
  mockPermanentDeleteMutateAsync,
  mockAuthState,
  mockToastSuccess,
  mockToastError,
} = vi.hoisted(() => ({
  mockTrashData: {
    current: null as TrashListResponse | null,
  },
  mockUseTrashItems: vi.fn(),
  mockRestoreMutateAsync: vi.fn(),
  mockPermanentDeleteMutateAsync: vi.fn(),
  mockAuthState: {
    user: { id: "user-1", role: "ADMIN", organizationId: "org-1" },
    isOwner: true,
  },
  mockToastSuccess: vi.fn(),
  mockToastError: vi.fn(),
}));

vi.mock("@/context/auth-context", () => ({
  useAuth: () => mockAuthState,
}));

vi.mock("@/hooks/use-trash-queries", () => ({
  useTrashItems: (type: string, options?: unknown) =>
    mockUseTrashItems(type, options),
  useRestoreTrashItemMutation: () => ({
    mutateAsync: mockRestoreMutateAsync,
    isPending: false,
  }),
  usePermanentDeleteTrashItemMutation: () => ({
    mutateAsync: mockPermanentDeleteMutateAsync,
    isPending: false,
  }),
}));

vi.mock("@/components/providers/localization-provider", () => ({
  useLocalization: () => ({
    isConfigured: true,
    localization: {
      defaultLanguage: "en",
      timezone: "UTC",
      dateFormat: "YYYY-MM-DD",
      timeFormat: "24H",
      nameDisplayOrder: "FIRST_LAST",
      defaultCurrency: "USD",
    },
  }),
}));

vi.mock("@/lib/toast", () => ({
  toast: {
    success: mockToastSuccess,
    error: mockToastError,
  },
}));

function renderWithProviders(ui: ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <I18nProvider initialLocale="vi" initialDictionary={viLocale}>
        {ui}
      </I18nProvider>
    </QueryClientProvider>,
  );
}

describe("TrashSettingsPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockTrashData.current = {
      allowedTypes: ["job", "application"],
      counts: {
        job: 1,
        candidate: 0,
        application: 1,
        interview: 0,
        tracking_link: 0,
      },
      items: [
        {
          id: "job-1",
          entityType: "job",
          title: "Backend Engineer",
          subtitle: "Engineering",
          deletedAt: "2026-11-25T10:00:00.000Z",
          expiresAt: "2026-12-25T10:00:00.000Z",
          daysRemaining: 27,
          deletedById: "user-1",
          deletedByName: "Alice Nguyen",
          blockedByParent: null,
        },
        {
          id: "app-1",
          entityType: "application",
          title: "Minh Le — Backend Engineer",
          subtitle: "APPLIED",
          deletedAt: "2026-11-26T10:00:00.000Z",
          expiresAt: "2026-12-26T10:00:00.000Z",
          daysRemaining: 28,
          deletedById: "user-1",
          deletedByName: "Alice Nguyen",
          blockedByParent: {
            type: "job",
            id: "job-1",
            label: "Backend Engineer",
          },
        },
      ],
    };

    mockUseTrashItems.mockImplementation(() => ({
      data: mockTrashData.current,
      isLoading: false,
      isError: false,
      isPlaceholderData: false,
    }));
  });

  it("renders trash items, blocks restore when parent is deleted, and restores independent items", async () => {
    mockRestoreMutateAsync.mockResolvedValue({
      success: true,
      entityType: "job",
      id: "job-1",
    });

    renderWithProviders(<TrashSettingsPage />);

    expect(screen.getByTestId("trash-page")).toBeInTheDocument();
    expect(screen.getByText("Backend Engineer")).toBeInTheDocument();
    expect(screen.getByText("Minh Le — Backend Engineer")).toBeInTheDocument();

    const restoreButtons = screen.getAllByRole("button", {
      name: "Khôi phục",
    });
    expect(restoreButtons[0]).toBeEnabled();
    expect(restoreButtons[1]).toBeDisabled();

    fireEvent.click(restoreButtons[0]);

    await waitFor(() => {
      expect(mockRestoreMutateAsync).toHaveBeenCalledWith({
        entityType: "job",
        id: "job-1",
      });
    });
    expect(mockToastSuccess).toHaveBeenCalled();
  });

  it("switches entity filter dropdown and passes selected type to useTrashItems", () => {
    renderWithProviders(<TrashSettingsPage />);

    const typeFilter = screen.getByRole("combobox", {
      name: viLocale.settings.trash.title,
    });
    expect(typeFilter).toHaveTextContent(/Tất cả/);

    fireEvent.click(typeFilter);
    fireEvent.click(screen.getByRole("option", { name: /Tin tuyển dụng/ }));
    expect(mockUseTrashItems).toHaveBeenLastCalledWith("job", {
      page: 1,
      limit: 20,
    });
    expect(typeFilter).toHaveTextContent(/Tin tuyển dụng/);
  });

  it("renders pagination controls and resets page to 1 when changing filter", () => {
    mockTrashData.current = {
      ...mockTrashData.current!,
      total: 45,
      page: 1,
      limit: 20,
      totalPages: 3,
    };

    renderWithProviders(<TrashSettingsPage />);

    const nextPageButton = screen.getByRole("button", {
      name: viLocale.common.next,
    });
    fireEvent.click(nextPageButton);
    expect(mockUseTrashItems).toHaveBeenLastCalledWith("all", {
      page: 2,
      limit: 20,
    });

    fireEvent.click(
      screen.getByRole("combobox", { name: viLocale.settings.trash.title }),
    );
    fireEvent.click(screen.getByRole("option", { name: /Tin tuyển dụng/ }));
    expect(mockUseTrashItems).toHaveBeenLastCalledWith("job", {
      page: 1,
      limit: 20,
    });
  });

  it("hides stale rows behind a spinner while placeholder data is active", () => {
    mockUseTrashItems.mockImplementation(() => ({
      data: mockTrashData.current,
      isLoading: false,
      isError: false,
      isPlaceholderData: true,
    }));

    renderWithProviders(<TrashSettingsPage />);

    expect(screen.queryByTestId("trash-item-job-1")).not.toBeInTheDocument();
    expect(screen.queryByText("Backend Engineer")).not.toBeInTheDocument();
  });

  it("renders no-access state when user has zero permitted delete types", () => {
    mockTrashData.current = {
      allowedTypes: [],
      counts: {
        job: 0,
        candidate: 0,
        application: 0,
        interview: 0,
        tracking_link: 0,
      },
      items: [],
    };

    renderWithProviders(<TrashSettingsPage />);
    expect(
      screen.getByText("Không có quyền truy cập Thùng rác"),
    ).toBeInTheDocument();
  });

  it("renders LoadingSpinner directly on initial load without extra wrapper padding", () => {
    mockUseTrashItems.mockImplementation(() => ({
      data: undefined,
      isLoading: true,
      isError: false,
      isPlaceholderData: false,
    }));

    const { container } = renderWithProviders(<TrashSettingsPage />);
    expect(container.querySelector(".animate-spin")).toBeInTheDocument();
  });

  it("renders structured interview badges and localized application StageBadge instead of raw enums", () => {
    mockTrashData.current = {
      allowedTypes: ["application", "interview"],
      counts: {
        job: 0,
        candidate: 0,
        application: 1,
        interview: 1,
        tracking_link: 0,
      },
      items: [
        {
          id: "app-1",
          entityType: "application",
          title: "Minh Le — Backend Engineer",
          subtitle: "APPLIED",
          deletedAt: "2026-11-26T10:00:00.000Z",
          expiresAt: "2026-12-26T10:00:00.000Z",
          daysRemaining: 28,
          deletedById: "user-1",
          deletedByName: "Alice Nguyen",
          blockedByParent: null,
        },
        {
          id: "intv-1",
          entityType: "interview",
          title: "Nguyen Van A — Senior Backend Engineer",
          subtitle: "TECHNICAL • 2",
          interviewMeta: {
            type: "TECHNICAL",
            round: 2,
            format: "MEET",
            scheduledAt: "2026-12-09T03:15:00.000Z",
            interviewer: "Demo Admin 1",
          },
          deletedAt: "2026-11-27T10:00:00.000Z",
          expiresAt: "2026-12-27T10:00:00.000Z",
          daysRemaining: 29,
          deletedById: "user-1",
          deletedByName: "Alice Nguyen",
          blockedByParent: null,
        },
      ],
    };

    renderWithProviders(<TrashSettingsPage />);

    expect(screen.getByText("Ứng tuyển")).toBeInTheDocument();
    expect(screen.queryByText("APPLIED")).not.toBeInTheDocument();

    expect(screen.getByText("Vòng 2 - Vòng Kỹ thuật")).toBeInTheDocument();
    expect(screen.getByText("Trực tuyến (MEET)")).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /Trực tuyến/ }),
    ).not.toBeInTheDocument();
    expect(screen.getByText("2026-12-09 • 03:15")).toBeInTheDocument();
    expect(screen.getByText("Demo Admin 1")).toBeInTheDocument();
    expect(screen.queryByText("TECHNICAL • 2")).not.toBeInTheDocument();
  });

  it("renders PageHeader and Back to Dashboard link on 403 empty allowedTypes", () => {
    mockTrashData.current = {
      allowedTypes: [],
      counts: {
        job: 0,
        candidate: 0,
        application: 0,
        interview: 0,
        tracking_link: 0,
      },
      items: [],
    };

    renderWithProviders(<TrashSettingsPage />);

    expect(
      screen.getByRole("link", { name: /Bảng điều khiển/i }),
    ).toHaveAttribute("href", "/dashboard");
  });

  it("shows permanent delete button only for OWNER/ADMIN and calls mutation after modal confirmation", async () => {
    mockAuthState.user.role = "RECRUITER";
    mockAuthState.isOwner = false;
    const { unmount } = renderWithProviders(<TrashSettingsPage />);
    expect(
      screen.queryByRole("button", {
        name: viLocale.settings.trash.permanentDeleteButton,
      }),
    ).not.toBeInTheDocument();
    unmount();

    mockAuthState.user.role = "ADMIN";
    mockAuthState.isOwner = true;
    mockPermanentDeleteMutateAsync.mockResolvedValue({
      success: true,
      entityType: "job",
      id: "job-1",
    });

    renderWithProviders(<TrashSettingsPage />);
    const deleteButtons = screen.getAllByRole("button", {
      name: viLocale.settings.trash.permanentDeleteButton,
    });
    expect(deleteButtons).toHaveLength(2);

    fireEvent.click(deleteButtons[0]);
    expect(
      screen.getByText(viLocale.settings.trash.permanentDeleteTitle),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", {
        name: viLocale.settings.trash.permanentDeleteConfirm,
      }),
    );

    await waitFor(() => {
      expect(mockPermanentDeleteMutateAsync).toHaveBeenCalledWith({
        entityType: "job",
        id: "job-1",
      });
    });
    expect(mockToastSuccess).toHaveBeenCalled();
  });

  it("clamps page back to totalPages when a cascading deletion empties the current page", async () => {
    const initialItems = mockTrashData.current!.items;
    mockTrashData.current = {
      ...mockTrashData.current!,
      items: initialItems,
      total: 25,
      page: 1,
      limit: 20,
      totalPages: 2,
    };

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const { rerender } = render(
      <QueryClientProvider client={queryClient}>
        <I18nProvider initialLocale="vi" initialDictionary={viLocale}>
          <TrashSettingsPage />
        </I18nProvider>
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: viLocale.common.next }));
    expect(mockUseTrashItems).toHaveBeenLastCalledWith("all", {
      page: 2,
      limit: 20,
    });

    mockTrashData.current = {
      ...mockTrashData.current!,
      items: [],
      total: 15,
      page: 2,
      limit: 20,
      totalPages: 1,
    };
    rerender(
      <QueryClientProvider client={queryClient}>
        <I18nProvider initialLocale="vi" initialDictionary={viLocale}>
          <TrashSettingsPage />
        </I18nProvider>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(mockUseTrashItems).toHaveBeenLastCalledWith("all", {
        page: 1,
        limit: 20,
      });
    });
  });

  it("does not double-decrement page 3 to page 1 when deleting the sole item on page 3", async () => {
    const singleItem = [mockTrashData.current!.items[0]!];
    mockTrashData.current = {
      ...mockTrashData.current!,
      items: singleItem,
      total: 41,
      page: 1,
      limit: 20,
      totalPages: 3,
    };
    mockPermanentDeleteMutateAsync.mockResolvedValue({
      success: true,
      entityType: "job",
      id: "job-1",
    });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const { rerender } = render(
      <QueryClientProvider client={queryClient}>
        <I18nProvider initialLocale="vi" initialDictionary={viLocale}>
          <TrashSettingsPage />
        </I18nProvider>
      </QueryClientProvider>,
    );

    // Move to page 2, then simulate server response for page 2 and move to page 3
    fireEvent.click(screen.getByRole("button", { name: viLocale.common.next }));
    mockTrashData.current = {
      ...mockTrashData.current!,
      page: 2,
    };
    rerender(
      <QueryClientProvider client={queryClient}>
        <I18nProvider initialLocale="vi" initialDictionary={viLocale}>
          <TrashSettingsPage />
        </I18nProvider>
      </QueryClientProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: viLocale.common.next }));
    expect(mockUseTrashItems).toHaveBeenLastCalledWith("all", {
      page: 3,
      limit: 20,
    });

    // Simulate refetch shrinking totalPages from 3 -> 2 while mutation completes
    mockTrashData.current = {
      ...mockTrashData.current!,
      items: [],
      total: 40,
      page: 3,
      limit: 20,
      totalPages: 2,
    };
    fireEvent.click(
      screen.getByRole("button", {
        name: viLocale.settings.trash.permanentDeleteButton,
      }),
    );
    fireEvent.click(
      screen.getByRole("button", {
        name: viLocale.settings.trash.permanentDeleteConfirm,
      }),
    );
    rerender(
      <QueryClientProvider client={queryClient}>
        <I18nProvider initialLocale="vi" initialDictionary={viLocale}>
          <TrashSettingsPage />
        </I18nProvider>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(mockPermanentDeleteMutateAsync).toHaveBeenCalled();
      expect(mockUseTrashItems).toHaveBeenLastCalledWith("all", {
        page: 2,
        limit: 20,
      });
    });
  });
});
