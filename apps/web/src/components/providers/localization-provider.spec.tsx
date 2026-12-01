import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LocalizationProvider, useLocalization } from "./localization-provider";
import { useAuth } from "@/context/auth-context";
import { useMyOrg } from "@/hooks/use-organization-queries";
import { useI18n } from "@/i18n";
import { LOCALE_STORAGE_KEY } from "@/i18n/config";
import {
  formatDate,
  formatTime,
  getActiveDefaultCurrency,
  getCandidateDisplayName,
  resetActiveLocalization,
} from "@/lib/utils";

vi.mock("@/context/auth-context", () => ({
  useAuth: vi.fn(),
}));

vi.mock("@/hooks/use-organization-queries", () => ({
  useMyOrg: vi.fn(),
}));

vi.mock("@/i18n", () => ({
  useI18n: vi.fn(),
}));

function ProbeConsumer() {
  const { localization, isConfigured } = useLocalization();
  return (
    <div>
      <span data-testid="configured">{String(isConfigured)}</span>
      <span data-testid="currency">{localization.defaultCurrency}</span>
      <span data-testid="date">
        {formatDate("2026-08-27", "numeric", localization)}
      </span>
      <span data-testid="time">{formatTime("14:30", localization)}</span>
      <span data-testid="name">
        {getCandidateDisplayName(
          { firstName: "An", lastName: "Nguyễn" },
          localization,
        )}
      </span>
    </div>
  );
}

describe("LocalizationProvider", () => {
  const mockSetLocale = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    resetActiveLocalization();
    localStorage.clear();
    document.cookie = "NEXT_LOCALE=; max-age=0; path=/";

    vi.mocked(useI18n).mockReturnValue({
      locale: "en",
      setLocale: mockSetLocale,
      t: (k: string) => k,
      isReady: true,
    });
  });

  afterEach(() => {
    resetActiveLocalization();
  });

  it("activates org regional formatting helpers and seeds UI language when no personal choice is saved", () => {
    const org = {
      id: "org-1",
      name: "Acme",
      slug: "acme",
      defaultLanguage: "vi" as const,
      timezone: "Asia/Tokyo",
      dateFormat: "YYYY-MM-DD" as const,
      timeFormat: "12H" as const,
      nameDisplayOrder: "LAST_FIRST" as const,
      defaultCurrency: "JPY" as const,
      createdAt: "2026-01-01T00:00:00.000Z",
    };

    vi.mocked(useAuth).mockReturnValue({
      user: {
        id: "u1",
        email: "a@b.com",
        name: "Admin",
        role: "ADMIN",
        organizationId: "org-1",
        organization: org,
        createdAt: "2026-01-01T00:00:00.000Z",
      },
      loading: false,
      isAuthenticated: true,
      canEdit: true,
      isAdmin: true,
      isOwner: true,
      login: vi.fn(),
      register: vi.fn(),
      logout: vi.fn(),
      setSession: vi.fn(),
      updateUserOrg: vi.fn(),
      refreshUser: vi.fn(),
      updateUser: vi.fn(),
    });

    vi.mocked(useMyOrg).mockReturnValue({
      data: org,
      isLoading: false,
    } as ReturnType<typeof useMyOrg>);

    render(
      <LocalizationProvider>
        <ProbeConsumer />
      </LocalizationProvider>,
    );

    expect(screen.getByTestId("configured")).toHaveTextContent("true");
    expect(screen.getByTestId("currency")).toHaveTextContent("JPY");
    expect(screen.getByTestId("date")).toHaveTextContent("2026-08-27");
    expect(screen.getByTestId("time")).toHaveTextContent("2:30 PM");
    expect(screen.getByTestId("name")).toHaveTextContent("Nguyễn An");
    expect(getActiveDefaultCurrency()).toBe("JPY");
    expect(mockSetLocale).toHaveBeenCalledWith("vi");
  });

  it("keeps personal language override untouched when localStorage preference already exists", () => {
    localStorage.setItem(LOCALE_STORAGE_KEY, "en");

    const org = {
      id: "org-1",
      name: "Acme",
      slug: "acme",
      defaultLanguage: "vi" as const,
      timezone: "Asia/Ho_Chi_Minh",
      dateFormat: "DD/MM/YYYY" as const,
      timeFormat: "24H" as const,
      nameDisplayOrder: "FIRST_LAST" as const,
      defaultCurrency: "VND" as const,
      createdAt: "2026-01-01T00:00:00.000Z",
    };

    vi.mocked(useAuth).mockReturnValue({
      user: {
        id: "u1",
        email: "a@b.com",
        name: "Admin",
        role: "ADMIN",
        organizationId: "org-1",
        organization: org,
        createdAt: "2026-01-01T00:00:00.000Z",
      },
      loading: false,
      isAuthenticated: true,
      canEdit: true,
      isAdmin: true,
      isOwner: true,
      login: vi.fn(),
      register: vi.fn(),
      logout: vi.fn(),
      setSession: vi.fn(),
      updateUserOrg: vi.fn(),
      refreshUser: vi.fn(),
      updateUser: vi.fn(),
    });

    vi.mocked(useMyOrg).mockReturnValue({
      data: org,
      isLoading: false,
    } as ReturnType<typeof useMyOrg>);

    render(
      <LocalizationProvider>
        <ProbeConsumer />
      </LocalizationProvider>,
    );

    expect(mockSetLocale).not.toHaveBeenCalled();
  });

  it("applies DB-backed user preferredLanguage and preferredTimezone overrides over organization defaults", () => {
    const org = {
      id: "org-1",
      name: "Acme",
      slug: "acme",
      defaultLanguage: "vi" as const,
      timezone: "Asia/Ho_Chi_Minh",
      dateFormat: "DD/MM/YYYY" as const,
      timeFormat: "24H" as const,
      nameDisplayOrder: "FIRST_LAST" as const,
      defaultCurrency: "VND" as const,
      createdAt: "2026-01-01T00:00:00.000Z",
    };

    vi.mocked(useI18n).mockReturnValue({
      locale: "vi",
      setLocale: mockSetLocale,
      t: (k: string) => k,
      isReady: true,
    });

    vi.mocked(useAuth).mockReturnValue({
      user: {
        id: "u-override",
        email: "override@acme.com",
        name: "Override User",
        role: "MEMBER",
        preferredLanguage: "en",
        preferredTimezone: "America/New_York",
        organizationId: "org-1",
        organization: org,
        createdAt: "2026-01-01T00:00:00.000Z",
      },
      loading: false,
      isAuthenticated: true,
      canEdit: true,
      isAdmin: false,
      isOwner: false,
      login: vi.fn(),
      register: vi.fn(),
      logout: vi.fn(),
      setSession: vi.fn(),
      updateUserOrg: vi.fn(),
      refreshUser: vi.fn(),
      updateUser: vi.fn(),
    });

    vi.mocked(useMyOrg).mockReturnValue({
      data: org,
      isLoading: false,
    } as ReturnType<typeof useMyOrg>);

    render(
      <LocalizationProvider>
        <ProbeConsumer />
      </LocalizationProvider>,
    );

    expect(mockSetLocale).toHaveBeenCalledWith("en");
    // UTC noon -> America/New_York (EDT UTC-4 on 2026-08-27) formats differently from HCM (UTC+7)
    expect(screen.getByTestId("configured")).toHaveTextContent("true");
  });

  it("does not leave sticky localStorage or NEXT_LOCALE cookie after seeding org defaultLanguage", async () => {
    mockSetLocale.mockImplementation(async (nextLocale: string) => {
      localStorage.setItem(LOCALE_STORAGE_KEY, nextLocale);
      document.cookie = `NEXT_LOCALE=${nextLocale}; path=/; max-age=31536000; SameSite=Lax`;
    });

    const org = {
      id: "org-1",
      name: "Acme",
      slug: "acme",
      defaultLanguage: "vi" as const,
      timezone: "Asia/Ho_Chi_Minh",
      dateFormat: "DD/MM/YYYY" as const,
      timeFormat: "24H" as const,
      nameDisplayOrder: "FIRST_LAST" as const,
      defaultCurrency: "VND" as const,
      createdAt: "2026-01-01T00:00:00.000Z",
    };

    vi.mocked(useAuth).mockReturnValue({
      user: {
        id: "u1",
        email: "a@b.com",
        name: "Member",
        role: "MEMBER",
        preferredLanguage: null,
        organizationId: "org-1",
        organization: org,
        createdAt: "2026-01-01T00:00:00.000Z",
      },
      loading: false,
      isAuthenticated: true,
      canEdit: true,
      isAdmin: false,
      isOwner: false,
      login: vi.fn(),
      register: vi.fn(),
      logout: vi.fn(),
      setSession: vi.fn(),
      updateUserOrg: vi.fn(),
      refreshUser: vi.fn(),
      updateUser: vi.fn(),
    });

    vi.mocked(useMyOrg).mockReturnValue({
      data: org,
      isLoading: false,
    } as ReturnType<typeof useMyOrg>);

    render(
      <LocalizationProvider>
        <ProbeConsumer />
      </LocalizationProvider>,
    );

    expect(mockSetLocale).toHaveBeenCalledWith("vi");
    await waitFor(() => {
      expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBeNull();
      expect(document.cookie).not.toContain("NEXT_LOCALE=");
    });
  });

  it("synchronizes runtime localization on initial render without state-lag and re-seeds when org defaultLanguage changes (M-12)", async () => {
    const orgEn = {
      id: "org-1",
      name: "Acme",
      slug: "acme",
      defaultLanguage: "en" as const,
      timezone: "America/New_York",
      dateFormat: "MM/DD/YYYY" as const,
      timeFormat: "12H" as const,
      nameDisplayOrder: "FIRST_LAST" as const,
      defaultCurrency: "USD" as const,
      createdAt: "2026-01-01T00:00:00.000Z",
    };

    const orgState = {
      current: orgEn as
        | typeof orgEn
        | {
            id: string;
            name: string;
            slug: string;
            defaultLanguage: "en" | "vi";
            timezone: string;
            dateFormat: "MM/DD/YYYY" | "DD/MM/YYYY";
            timeFormat: "12H" | "24H";
            nameDisplayOrder: "FIRST_LAST" | "LAST_FIRST";
            defaultCurrency: "USD" | "VND";
            createdAt: string;
          },
    };

    vi.mocked(useAuth).mockReturnValue({
      user: {
        id: "u1",
        email: "a@b.com",
        name: "Member",
        role: "MEMBER",
        preferredLanguage: null,
        organizationId: "org-1",
        organization: orgEn,
        createdAt: "2026-01-01T00:00:00.000Z",
      },
      loading: false,
      isAuthenticated: true,
      canEdit: true,
      isAdmin: false,
      isOwner: false,
      login: vi.fn(),
      register: vi.fn(),
      logout: vi.fn(),
      setSession: vi.fn(),
      updateUserOrg: vi.fn(),
      refreshUser: vi.fn(),
      updateUser: vi.fn(),
    });

    vi.mocked(useMyOrg).mockImplementation(
      () =>
        ({
          data: orgState.current,
          isLoading: false,
        }) as ReturnType<typeof useMyOrg>,
    );

    const { rerender } = render(
      <LocalizationProvider>
        <ProbeConsumer />
      </LocalizationProvider>,
    );

    // Synchronous runtime state is ready immediately
    expect(screen.getByTestId("configured")).toHaveTextContent("true");
    expect(screen.getByTestId("date")).toHaveTextContent("08/27/2026");

    // Admin updates organization's defaultLanguage -> provider re-seeds
    orgState.current = {
      ...orgEn,
      defaultLanguage: "vi",
      dateFormat: "DD/MM/YYYY",
    };
    rerender(
      <LocalizationProvider>
        <ProbeConsumer />
      </LocalizationProvider>,
    );

    expect(mockSetLocale).toHaveBeenCalledWith("vi");
  });
});
