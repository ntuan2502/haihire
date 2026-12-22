import type { ReactElement } from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { APP_ERROR_CODES } from "@haihire/shared";
import { I18nProvider } from "@/i18n";
import { vi as viLocale } from "@/i18n/locales/vi";
import { AccountDataPrivacyCard } from "./account-data-privacy-card";

const {
  mockExportMyData,
  mockDeleteMyAccount,
  mockReplace,
  mockToastSuccess,
  mockToastError,
} = vi.hoisted(() => ({
  mockExportMyData: vi.fn(),
  mockDeleteMyAccount: vi.fn(),
  mockReplace: vi.fn(),
  mockToastSuccess: vi.fn(),
  mockToastError: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: mockReplace }),
}));

vi.mock("@/lib/api", () => ({
  authApi: {
    exportMyData: mockExportMyData,
    deleteMyAccount: mockDeleteMyAccount,
  },
}));

vi.mock("@/lib/toast", () => ({
  toast: {
    success: mockToastSuccess,
    error: mockToastError,
  },
}));

function renderCard(ui: ReactElement) {
  return render(
    <I18nProvider initialLocale="vi" initialDictionary={viLocale}>
      {ui}
    </I18nProvider>,
  );
}

describe("AccountDataPrivacyCard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.defineProperty(URL, "createObjectURL", {
      writable: true,
      value: vi.fn(() => "blob:mock-export"),
    });
    Object.defineProperty(URL, "revokeObjectURL", {
      writable: true,
      value: vi.fn(),
    });
  });

  it("exports user data as JSON download", async () => {
    mockExportMyData.mockResolvedValue({
      exportedAt: "2026-12-22T00:00:00.000Z",
      schemaVersion: "1.0",
      user: { id: "u-1", email: "alice@example.com" },
    });

    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});

    renderCard(<AccountDataPrivacyCard />);
    fireEvent.click(
      screen.getByRole("button", {
        name: viLocale.settings.accountPrivacy.exportButton,
      }),
    );

    await waitFor(() => {
      expect(mockExportMyData).toHaveBeenCalledTimes(1);
    });
    expect(clickSpy).toHaveBeenCalled();
    expect(mockToastSuccess).toHaveBeenCalled();
    clickSpy.mockRestore();
  });

  it("shows active-org owner blocker when delete API returns ACCOUNT_DELETE_ACTIVE_ORG_OWNER", async () => {
    mockDeleteMyAccount.mockRejectedValueOnce({
      response: {
        data: {
          code: APP_ERROR_CODES.ACCOUNT_DELETE_ACTIVE_ORG_OWNER,
          message: "Active org owner",
          params: { activeOrganizationCount: 1 },
        },
      },
    });

    renderCard(<AccountDataPrivacyCard />);
    fireEvent.click(
      screen.getByRole("button", {
        name: viLocale.settings.accountPrivacy.deleteButton,
      }),
    );

    fireEvent.change(
      screen.getByLabelText(
        viLocale.settings.accountPrivacy.deletePasswordLabel,
      ),
      { target: { value: "MyPass123!" } },
    );
    fireEvent.click(
      screen.getByRole("button", {
        name: viLocale.settings.accountPrivacy.deleteConfirmButton,
      }),
    );

    await waitFor(() => {
      expect(
        screen.getByText(
          viLocale.settings.accountPrivacy.deleteActiveOrgBlocker,
        ),
      ).toBeInTheDocument();
    });
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("reveals trash-org purge confirmation checkbox and retries with purgeSoftDeletedOrganizations=true", async () => {
    mockDeleteMyAccount
      .mockRejectedValueOnce({
        response: {
          data: {
            code: APP_ERROR_CODES.ACCOUNT_DELETE_TRASH_ORG_CONFIRM_REQUIRED,
            message: "Confirm trash org purge",
            params: { softDeletedOrganizationCount: 1 },
          },
        },
      })
      .mockResolvedValueOnce({ success: true, purgedOrganizationsCount: 1 });

    renderCard(<AccountDataPrivacyCard />);
    fireEvent.click(
      screen.getByRole("button", {
        name: viLocale.settings.accountPrivacy.deleteButton,
      }),
    );

    fireEvent.change(
      screen.getByLabelText(
        viLocale.settings.accountPrivacy.deletePasswordLabel,
      ),
      { target: { value: "MyPass123!" } },
    );
    const confirmBtn = screen.getByRole("button", {
      name: viLocale.settings.accountPrivacy.deleteConfirmButton,
    });
    fireEvent.click(confirmBtn);

    const checkbox = await screen.findByLabelText(
      viLocale.settings.accountPrivacy.deleteTrashOrgConfirmLabel,
    );
    expect(confirmBtn).toBeDisabled();

    fireEvent.click(checkbox);
    expect(confirmBtn).toBeEnabled();
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(mockDeleteMyAccount).toHaveBeenLastCalledWith({
        password: "MyPass123!",
        purgeSoftDeletedOrganizations: true,
      });
    });
    expect(mockReplace).toHaveBeenCalledWith("/auth/login");
  });
});
