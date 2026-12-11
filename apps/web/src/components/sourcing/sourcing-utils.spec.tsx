import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SourcingChannel, type TrackingLinkItem } from "@haihire/shared";
import { buildTrackingLinkUrl, getChannelLabel } from "./sourcing-utils";
import { TrackingLinksTab } from "./tabs/tracking-links-tab";

const mockIsMobile = vi.fn(() => false);

vi.mock("@/hooks/use-mobile", () => ({
  useIsMobile: () => mockIsMobile(),
}));

const sampleLink: TrackingLinkItem = {
  id: "lnk-1",
  organizationId: "org-1",
  name: "LinkedIn Senior Backend",
  token: "tok-be-1",
  source: SourcingChannel.LINKEDIN,
  customSource: null,
  jobId: "12345678-abcd-efgh",
  jobTitle: "Senior Backend Engineer",
  clicksCount: 42,
  applicationsCount: 6,
  conversionRate: 14.3,
  isActive: true,
  utmSource: "linkedin",
  utmMedium: "social",
  utmCampaign: "q4-hiring",
  createdAt: "2026-09-01T00:00:00.000Z",
  updatedAt: "2026-09-01T00:00:00.000Z",
};

describe("sourcing-utils & responsive TrackingLinksTab", () => {
  beforeEach(() => {
    mockIsMobile.mockReturnValue(false);
  });

  it("buildTrackingLinkUrl generates canonical career slug with shortId and UTM params", () => {
    const url = buildTrackingLinkUrl(
      "https://app.haihire.vn",
      "acme",
      sampleLink,
    );

    expect(url).toContain(
      "https://app.haihire.vn/careers/acme/senior-backend-engineer-12345678",
    );
    expect(url).toContain("ref=tok-be-1");
    expect(url).toContain("utm_campaign=q4-hiring");
  });

  it("getChannelLabel prefers non-empty custom labels and resolves dictionary labels", () => {
    const fakeT = ((key: string) =>
      key === "sourcing.channels.OTHER" ? "Khác" : key) as (
      key: never,
    ) => string;

    expect(getChannelLabel(fakeT, SourcingChannel.OTHER, "Career Fair")).toBe(
      "Career Fair",
    );
    expect(getChannelLabel(fakeT, SourcingChannel.OTHER, "   ")).toBe("Khác");
  });

  it("renders mobile card layout instead of table when on mobile viewport", () => {
    mockIsMobile.mockReturnValue(true);

    const { container } = render(
      <TrackingLinksTab
        data={{
          data: [sampleLink],
          total: 1,
          page: 1,
          limit: 20,
          totalPages: 1,
        }}
        page={1}
        onPageChange={vi.fn()}
        orgSlug="acme"
        onToggleStatus={vi.fn()}
        onEditLink={vi.fn()}
        onDeleteLink={vi.fn()}
      />,
    );

    expect(container.querySelector("table")).toBeNull();
    expect(screen.getByText("LinkedIn Senior Backend")).toBeDefined();
    expect(
      screen.getByRole("button", { name: "Thao tác: LinkedIn Senior Backend" }),
    ).toBeDefined();
  });
});
