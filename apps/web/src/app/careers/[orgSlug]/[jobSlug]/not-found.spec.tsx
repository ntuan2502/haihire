import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import CareerJobNotFound from "./not-found";
import { organizationsApi } from "@/lib/api";

const mockUseParams = vi.fn();
const mockUsePathname = vi.fn();

vi.mock("next/navigation", () => ({
  useParams: () => mockUseParams(),
  usePathname: () => mockUsePathname(),
}));

vi.mock("@/i18n", () => ({
  useI18n: () => ({
    t: (key: string, params?: Record<string, string | number>) =>
      params ? `${key}:${JSON.stringify(params)}` : key,
    locale: "en",
    setLocale: vi.fn(),
  }),
  SUPPORTED_LOCALES: {
    en: { name: "English", flag: "🇺🇸" },
    vi: { name: "Tiếng Việt", flag: "🇻🇳" },
  },
}));

vi.mock("@/context/auth-context", () => ({
  useAuth: () => ({ isAuthenticated: false, user: null, logout: vi.fn() }),
}));

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return {
    ...actual,
    organizationsApi: {
      getPublicOrg: vi.fn(),
    },
  };
});

describe("CareerJobNotFound", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseParams.mockReturnValue({
      orgSlug: "demo-1",
      jobSlug: "missing-role",
    });
    mockUsePathname.mockReturnValue("/careers/demo-1/missing-role");
  });

  it("renders company-branded 404 notice card inside unified max-w-4xl shell without internal dashboard CTA when org resolves", async () => {
    vi.mocked(organizationsApi.getPublicOrg).mockResolvedValueOnce({
      id: "org-1",
      name: "Demo 1",
      slug: "demo-1",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    } as never);

    render(<CareerJobNotFound />);

    await waitFor(() => {
      expect(screen.getAllByText("Demo 1").length).toBeGreaterThanOrEqual(1);
    });

    const main = screen.getByRole("main");
    expect(main).toHaveClass("max-w-4xl");
    expect(screen.getByTestId("career-job-not-found")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "careers.jobNotFound",
    );

    const viewOtherJobsLink = screen.getByRole("link", {
      name: "careers.jobClosed.viewOtherJobs",
    });
    expect(viewOtherJobsLink).toHaveAttribute("href", "/careers/demo-1");

    const allCompaniesLinks = screen.getAllByRole("link", {
      name: "careers.allCompanies",
    });
    expect(
      allCompaniesLinks.some((el) => el.getAttribute("href") === "/careers"),
    ).toBe(true);

    expect(
      document.querySelector('a[href="/dashboard"]'),
    ).not.toBeInTheDocument();
  });

  it("falls back to neutral HaiHire Careers 404 layout when public org lookup fails", async () => {
    vi.mocked(organizationsApi.getPublicOrg).mockRejectedValueOnce(
      new Error("Not found"),
    );

    render(<CareerJobNotFound />);

    await waitFor(() => {
      expect(organizationsApi.getPublicOrg).toHaveBeenCalledWith("demo-1");
    });

    const main = screen.getByRole("main");
    expect(main).toHaveClass("max-w-4xl");
    expect(screen.getByTestId("career-job-not-found")).toBeInTheDocument();

    const primaryLinks = screen.getAllByRole("link", {
      name: "careers.allCompanies",
    });
    expect(
      primaryLinks.some((el) => el.getAttribute("href") === "/careers"),
    ).toBe(true);
    expect(
      document.querySelector('a[href="/dashboard"]'),
    ).not.toBeInTheDocument();
  });
});
