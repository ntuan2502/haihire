import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { vi as viLocale } from "@/i18n/locales/vi";
import {
  getRoadmapCounts,
  ROADMAP_ITEMS,
  RoadmapView,
} from "@/components/roadmap";

const mockUseAuth = vi.fn();

vi.mock("@/context/auth-context", () => ({
  useAuth: () => mockUseAuth(),
}));

describe("RoadmapView", () => {
  beforeEach(() => {
    mockUseAuth.mockReturnValue({
      isAuthenticated: false,
      user: null,
    });
  });

  it("renders heading, three status sections, and all shipped/upcoming items", () => {
    render(<RoadmapView />);

    expect(
      screen.getByRole("heading", { level: 1, name: viLocale.roadmap.title }),
    ).toBeInTheDocument();

    expect(
      screen.getByRole("heading", {
        level: 2,
        name: viLocale.roadmap.statuses.shipped,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", {
        level: 2,
        name: viLocale.roadmap.statuses.inProgress,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", {
        level: 2,
        name: viLocale.roadmap.statuses.planned,
      }),
    ).toBeInTheDocument();

    const articles = screen.getAllByRole("article");
    expect(articles).toHaveLength(ROADMAP_ITEMS.length);
  });

  it("filters roadmap items by status tab and links tabpanel via aria-controls", () => {
    render(<RoadmapView />);
    const counts = getRoadmapCounts(ROADMAP_ITEMS);

    const panel = screen.getByRole("tabpanel");
    expect(panel).toHaveAttribute("id", "roadmap-results-panel");
    expect(panel).toHaveAttribute("tabindex", "0");
    expect(panel).toHaveAttribute("aria-labelledby", "roadmap-status-tab-ALL");

    const shippedTab = screen.getByRole("tab", {
      name: new RegExp(viLocale.roadmap.statuses.shipped),
    });
    expect(shippedTab).toHaveAttribute(
      "aria-controls",
      "roadmap-results-panel",
    );
    expect(shippedTab).toHaveAttribute("id", "roadmap-status-tab-shipped");

    fireEvent.click(shippedTab);

    expect(shippedTab).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tabpanel")).toHaveAttribute(
      "aria-labelledby",
      "roadmap-status-tab-shipped",
    );
    expect(screen.getAllByRole("article")).toHaveLength(counts.shipped);
    expect(
      screen.queryByRole("heading", {
        level: 2,
        name: viLocale.roadmap.statuses.planned,
      }),
    ).not.toBeInTheDocument();
  });

  it("filters by functional pillar and shows resettable empty state when unmatched", () => {
    render(<RoadmapView />);

    const compliancePill = screen.getByRole("button", {
      name: viLocale.roadmap.pillars.complianceSecurity,
    });
    fireEvent.click(compliancePill);

    expect(compliancePill).toHaveAttribute("aria-pressed", "true");
    const expectedComplianceCount = ROADMAP_ITEMS.filter(
      (item) => item.pillar === "compliance_security",
    ).length;
    expect(screen.getAllByRole("article")).toHaveLength(
      expectedComplianceCount,
    );

    const plannedTab = screen.getByRole("tab", {
      name: new RegExp(viLocale.roadmap.statuses.planned),
    });
    fireEvent.click(plannedTab);

    expect(screen.queryAllByRole("article")).toHaveLength(0);
    expect(
      screen.getByRole("heading", {
        level: 2,
        name: viLocale.roadmap.emptyTitle,
      }),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: viLocale.roadmap.resetFilters }),
    );
    expect(screen.getAllByRole("article")).toHaveLength(ROADMAP_ITEMS.length);
  });

  it("links guest CTA to register and authenticated CTA to workspace dashboard", () => {
    const { rerender } = render(<RoadmapView />);

    expect(
      screen.getByRole("link", { name: viLocale.landing.ctaButton }),
    ).toHaveAttribute("href", "/auth/register");

    mockUseAuth.mockReturnValue({
      isAuthenticated: true,
      user: { id: "u1", organizationId: "org1" },
    });
    rerender(<RoadmapView />);

    expect(
      screen.getByRole("link", { name: viLocale.landing.enterDashboard }),
    ).toHaveAttribute("href", "/dashboard");
  });
});
