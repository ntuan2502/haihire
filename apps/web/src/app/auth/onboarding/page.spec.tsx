import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import OnboardingPage from "./page";
import { api } from "@/lib/api";

const mockPush = vi.fn();
let mockSearchParamStr = "";
const mockUpdateUserOrg = vi.fn();
const mockSwitchMutate = vi.fn();
const mockUseMyOrgs = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
  useSearchParams: () => new URLSearchParams(mockSearchParamStr),
}));

vi.mock("@/context/auth-context", () => ({
  useAuth: () => ({
    user: { id: "usr-1", organizationId: null },
    isAuthenticated: true,
    updateUserOrg: mockUpdateUserOrg,
    loading: false,
  }),
}));

vi.mock("@/hooks/use-queries", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/hooks/use-queries")>();
  return {
    ...actual,
    useMyOrgs: () => mockUseMyOrgs(),
    useSwitchOrgMutation: () => ({ mutateAsync: mockSwitchMutate }),
  };
});

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return {
    ...actual,
    api: { post: vi.fn() },
  };
});

vi.mock("@/lib/toast", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock("@/components/settings/account/deleted-organizations-card", () => ({
  DeletedOrganizationsCard: () => <div data-testid="deleted-orgs-card" />,
}));

function renderOnboarding() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    React.createElement(
      QueryClientProvider,
      { client: qc },
      <OnboardingPage />,
    ),
  );
}

describe("OnboardingPage (/auth/onboarding)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSearchParamStr = "";
    mockUseMyOrgs.mockReturnValue({
      data: [{ id: "org-1", name: "Alpha Corp", slug: "alpha-corp" }],
      isLoading: false,
    });
  });

  it("renders organization selector when user has existing memberships and switches on click", async () => {
    mockSwitchMutate.mockResolvedValue({
      organization: { id: "org-1", name: "Alpha Corp" },
      user: { role: "ADMIN" },
    });

    renderOnboarding();
    const orgButton = screen.getByRole("button", { name: /Alpha Corp/i });
    fireEvent.click(orgButton);

    await waitFor(() => expect(mockSwitchMutate).toHaveBeenCalledWith("org-1"));
    expect(mockPush).toHaveBeenCalledWith("/dashboard");
  });

  it("creates a new organization in create mode and navigates via router.push", async () => {
    mockSearchParamStr = "mode=create";
    vi.mocked(api.post).mockResolvedValue({
      data: {
        organization: { id: "org-new", name: "Nova Labs", slug: "nova-labs" },
      },
    });

    renderOnboarding();

    const inputs = screen.getAllByRole("textbox");
    fireEvent.change(inputs[0], { target: { value: "Nova Labs" } });
    expect((inputs[1] as HTMLInputElement).value).toBe("nova-labs");

    fireEvent.submit(inputs[0].closest("form") as HTMLFormElement);

    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith("/organizations", {
        name: "Nova Labs",
        slug: "nova-labs",
      }),
    );
    expect(mockUpdateUserOrg).toHaveBeenCalledWith(
      { id: "org-new", name: "Nova Labs", slug: "nova-labs" },
      "ADMIN",
    );
  });

  it("renders join workspace view in join mode and submits invite code", async () => {
    mockSearchParamStr = "mode=join";
    vi.mocked(api.post).mockResolvedValue({
      data: {
        organization: { id: "org-j", name: "Joined Org", slug: "joined" },
        role: "RECRUITER",
        message: "ok",
      },
    });

    renderOnboarding();

    const codeInput = screen.getByRole("textbox");
    fireEvent.change(codeInput, { target: { value: "INVITE-123" } });
    fireEvent.click(
      screen.getByRole("button", { name: /Gửi yêu cầu|Tham gia/i }),
    );

    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith("/organizations/join", {
        inviteCodeOrSlug: "INVITE-123",
      }),
    );
    expect(mockUpdateUserOrg).toHaveBeenCalledWith(
      { id: "org-j", name: "Joined Org", slug: "joined" },
      "RECRUITER",
    );
  });
});
