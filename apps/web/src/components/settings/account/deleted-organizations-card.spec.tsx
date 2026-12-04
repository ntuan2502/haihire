import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import {
  APP_ERROR_CODES,
  ORG_SLUG_MAX_LENGTH,
  isValidOrganizationSlug,
  type DeletedOrganizationItem,
} from "@haihire/shared";
import { DeletedOrganizationsCard } from "./deleted-organizations-card";

const {
  mockPush,
  mockDeletedOrgs,
  mockRestoreMutateAsync,
  mockToastSuccess,
  mockToastError,
} = vi.hoisted(() => ({
  mockPush: vi.fn(),
  mockDeletedOrgs: { current: [] as DeletedOrganizationItem[] },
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

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
}));

vi.mock("@/hooks/use-organization-queries", () => ({
  useDeletedOrgs: () => ({
    data: mockDeletedOrgs.current,
    isLoading: false,
  }),
  useRestoreOrgMutation: () => ({
    mutateAsync: mockRestoreMutateAsync,
    isPending: false,
  }),
}));

vi.mock("@/lib/toast", () => ({
  toast: {
    success: mockToastSuccess,
    error: mockToastError,
  },
}));

describe("DeletedOrganizationsCard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockDeletedOrgs.current = [];
  });

  it("renders nothing when there are no deleted organizations", () => {
    const { container } = render(<DeletedOrganizationsCard />);
    expect(container.firstChild).toBeNull();
  });

  it("restores a deleted organization directly when slug is available", async () => {
    mockDeletedOrgs.current = [
      {
        id: "org-del-1",
        name: "Acme Deleted",
        slug: "acme-deleted",
        logoUrl: null,
        deletedAt: "2026-11-25T00:00:00.000Z",
        expiresAt: "2026-12-25T00:00:00.000Z",
        daysRemaining: 27,
        slugAvailable: true,
      },
    ];
    mockRestoreMutateAsync.mockResolvedValue({
      success: true,
      organization: {
        id: "org-del-1",
        name: "Acme Deleted",
        slug: "acme-deleted",
      },
    });

    render(<DeletedOrganizationsCard redirectToDashboard />);

    expect(screen.getByTestId("deleted-orgs-card")).toBeInTheDocument();
    expect(screen.getByText("Acme Deleted")).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", {
        name: "settings.deletedOrgs.restoreButton",
      }),
    );

    await waitFor(() => {
      expect(mockRestoreMutateAsync).toHaveBeenCalledWith({
        id: "org-del-1",
        newSlug: undefined,
      });
    });
    expect(mockToastSuccess).toHaveBeenCalled();
    expect(mockPush).toHaveBeenCalledWith("/dashboard");
  });

  it("prompts for a new slug when slugAvailable is false or RESTORE_CONFLICT_SLUG occurs", async () => {
    mockDeletedOrgs.current = [
      {
        id: "org-del-2",
        name: "Conflict Org",
        slug: "conflict-slug",
        logoUrl: null,
        deletedAt: "2026-11-25T00:00:00.000Z",
        expiresAt: "2026-12-25T00:00:00.000Z",
        daysRemaining: 20,
        slugAvailable: false,
      },
    ];
    mockRestoreMutateAsync.mockRejectedValueOnce({
      response: { data: { code: APP_ERROR_CODES.RESTORE_CONFLICT_SLUG } },
    });
    mockRestoreMutateAsync.mockResolvedValueOnce({
      success: true,
      organization: {
        id: "org-del-2",
        name: "Conflict Org",
        slug: "conflict-new",
      },
    });

    render(<DeletedOrganizationsCard />);

    const input = screen.getByPlaceholderText(
      "settings.deletedOrgs.newSlugPlaceholder",
    );
    fireEvent.change(input, { target: { value: "conflict-new" } });
    fireEvent.click(
      screen.getByRole("button", {
        name: "settings.deletedOrgs.confirmRestoreSlug",
      }),
    );

    await waitFor(() => {
      expect(mockRestoreMutateAsync).toHaveBeenCalledWith({
        id: "org-del-2",
        newSlug: "conflict-new",
      });
    });
  });

  it("truncates long base slugs before appending -restored to stay within ORG_SLUG_MAX_LENGTH", () => {
    const longSlug = "a".repeat(ORG_SLUG_MAX_LENGTH);
    mockDeletedOrgs.current = [
      {
        id: "org-del-3",
        name: "Very Long Slug Org",
        slug: longSlug,
        logoUrl: null,
        deletedAt: "2026-11-25T00:00:00.000Z",
        expiresAt: "2026-12-25T00:00:00.000Z",
        daysRemaining: 10,
        slugAvailable: false,
      },
    ];

    render(<DeletedOrganizationsCard />);

    const input = screen.getByPlaceholderText(
      "settings.deletedOrgs.newSlugPlaceholder",
    ) as HTMLInputElement;
    expect(input.value.length).toBeLessThanOrEqual(ORG_SLUG_MAX_LENGTH);
    expect(input.value.endsWith("-restored")).toBe(true);
    expect(isValidOrganizationSlug(input.value)).toBe(true);
  });
});
