import type { ReactElement } from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { I18nProvider } from "@/i18n";
import { vi as viLocale } from "@/i18n/locales/vi";
import type { Organization } from "@/types";
import { OrgDataRetentionCard } from "./org-data-retention-card";

const { mockMutateAsync, mockToastSuccess, mockToastError } = vi.hoisted(
  () => ({
    mockMutateAsync: vi.fn(),
    mockToastSuccess: vi.fn(),
    mockToastError: vi.fn(),
  }),
);

vi.mock("@/hooks/use-queries", () => ({
  useUpdateMyOrgMutation: () => ({
    mutateAsync: mockMutateAsync,
    isPending: false,
  }),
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

const baseOrg: Organization = {
  id: "org-1",
  name: "Acme",
  slug: "acme",
  rejectedApplicationRetentionDays: 30,
};

describe("OrgDataRetentionCard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("allows OWNER/ADMIN to pick a preset and save retention days", async () => {
    const onOrgUpdated = vi.fn();
    mockMutateAsync.mockResolvedValue({
      ...baseOrg,
      rejectedApplicationRetentionDays: 60,
    });

    renderCard(
      <OrgDataRetentionCard
        savedOrg={baseOrg}
        canEditRetention
        isOrgLoading={false}
        onOrgUpdated={onOrgUpdated}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "60 ngày" }));
    fireEvent.click(
      screen.getByRole("button", { name: viLocale.common.saveChanges }),
    );

    await waitFor(() => {
      expect(mockMutateAsync).toHaveBeenCalledWith({
        rejectedApplicationRetentionDays: 60,
      });
    });
    expect(onOrgUpdated).toHaveBeenCalledWith(
      expect.objectContaining({ rejectedApplicationRetentionDays: 60 }),
    );
    expect(mockToastSuccess).toHaveBeenCalled();
  });

  it("shows validation error when custom value is outside 7..365", async () => {
    renderCard(
      <OrgDataRetentionCard
        savedOrg={baseOrg}
        canEditRetention
        isOrgLoading={false}
      />,
    );

    const input = screen.getByRole("spinbutton");
    fireEvent.change(input, { target: { value: "3" } });
    fireEvent.click(
      screen.getByRole("button", { name: viLocale.common.saveChanges }),
    );

    expect(mockMutateAsync).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(/7.*365/);
  });

  it("renders read-only notice and disables controls for non-owner/non-admin users", () => {
    renderCard(
      <OrgDataRetentionCard
        savedOrg={baseOrg}
        canEditRetention={false}
        isOrgLoading={false}
      />,
    );

    expect(
      screen.getByText(viLocale.settings.dataRetention.ownerAdminOnlyHint),
    ).toBeInTheDocument();
    expect(screen.getByRole("spinbutton")).toBeDisabled();
    expect(
      screen.queryByRole("button", { name: viLocale.common.saveChanges }),
    ).not.toBeInTheDocument();
  });
});
