import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import type { TrashListResponse } from "@haihire/shared";
import TrashSettingsPage from "./page";

const {
  mockTrashData,
  mockUseTrashItems,
  mockRestoreMutateAsync,
  mockToastSuccess,
  mockToastError,
} = vi.hoisted(() => ({
  mockTrashData: {
    current: null as TrashListResponse | null,
  },
  mockUseTrashItems: vi.fn(),
  mockRestoreMutateAsync: vi.fn(),
  mockToastSuccess: vi.fn(),
  mockToastError: vi.fn(),
}));

vi.mock("@/i18n", () => ({
  useI18n: () => ({
    t: (key: string) => key,
    locale: "vi",
    setLocale: vi.fn(),
  }),
}));

vi.mock("@/hooks/use-trash-queries", () => ({
  useTrashItems: (type: string) => mockUseTrashItems(type),
  useRestoreTrashItemMutation: () => ({
    mutateAsync: mockRestoreMutateAsync,
    isPending: false,
  }),
}));

vi.mock("@/components/providers/localization-provider", () => ({
  useLocalization: () => ({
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
    }));
  });

  it("renders trash items, blocks restore when parent is deleted, and restores independent items", async () => {
    mockRestoreMutateAsync.mockResolvedValue({
      success: true,
      entityType: "job",
      id: "job-1",
    });

    render(<TrashSettingsPage />);

    expect(screen.getByTestId("trash-page")).toBeInTheDocument();
    expect(screen.getByText("Backend Engineer")).toBeInTheDocument();
    expect(screen.getByText("Minh Le — Backend Engineer")).toBeInTheDocument();

    const restoreButtons = screen.getAllByRole("button", {
      name: "settings.trash.restoreButton",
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

  it("switches filter tabs and passes selected type to useTrashItems", () => {
    render(<TrashSettingsPage />);

    fireEvent.click(
      screen.getByRole("tab", { name: /settings\.trash\.types\.job/ }),
    );
    expect(mockUseTrashItems).toHaveBeenLastCalledWith("job");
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

    render(<TrashSettingsPage />);
    expect(
      screen.getByText("settings.trash.noAccessTitle"),
    ).toBeInTheDocument();
  });
});
