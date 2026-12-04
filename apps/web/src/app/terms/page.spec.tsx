import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { vi as viLocale } from "@/i18n/locales/vi";
import TermsPage from "./page";

vi.mock("next/navigation", () => ({
  usePathname: () => "/terms",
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

describe("TermsPage (/terms)", () => {
  it("renders navbar, main terms document, and footer links", () => {
    render(<TermsPage />);

    const main = screen.getByRole("main");
    expect(main).toHaveAttribute("id", "main-content");
    expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument();

    const termsLinks = screen.getAllByRole("link", {
      name: viLocale.landing.footerTerms,
    });
    expect(termsLinks.some((el) => el.getAttribute("href") === "/terms")).toBe(
      true,
    );
  });
});
