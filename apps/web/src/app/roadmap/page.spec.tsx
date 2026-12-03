import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { vi as viLocale } from "@/i18n/locales/vi";
import RoadmapPage from "./page";

vi.mock("next/navigation", () => ({
  usePathname: () => "/roadmap",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

vi.mock("@/context/auth-context", () => ({
  useAuth: () => ({
    isAuthenticated: false,
    user: null,
  }),
}));

vi.mock("@/components/layout", () => ({
  UserMenu: () => null,
  MobileDrawer: ({ children }: { children?: React.ReactNode }) => (
    <div data-testid="mobile-drawer">{children}</div>
  ),
  EnterDashboardButton: () => null,
}));

describe("RoadmapPage (/roadmap)", () => {
  it("renders public navbar link with current page state, main roadmap, and footer link", () => {
    render(<RoadmapPage />);

    const main = screen.getByRole("main");
    expect(main).toHaveAttribute("id", "main-content");

    const navLinks = screen.getAllByRole("link", {
      name: viLocale.landing.navRoadmap,
    });
    expect(navLinks.length).toBeGreaterThanOrEqual(1);
    expect(navLinks[0]).toHaveAttribute("href", "/roadmap");
    expect(navLinks[0]).toHaveAttribute("aria-current", "page");

    expect(
      screen.getByRole("link", { name: viLocale.landing.footerRoadmap }),
    ).toHaveAttribute("href", "/roadmap");
  });
});
