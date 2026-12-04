import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { vi as viLocale } from "@/i18n/locales/vi";
import PrivacyPage from "./page";

vi.mock("next/navigation", () => ({
  usePathname: () => "/privacy",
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

describe("PrivacyPage (/privacy)", () => {
  it("renders navbar, main privacy document, and footer links", () => {
    render(<PrivacyPage />);

    const main = screen.getByRole("main");
    expect(main).toHaveAttribute("id", "main-content");
    expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument();

    const privacyLinks = screen.getAllByRole("link", {
      name: viLocale.landing.footerPrivacy,
    });
    expect(
      privacyLinks.some((el) => el.getAttribute("href") === "/privacy"),
    ).toBe(true);
  });
});
