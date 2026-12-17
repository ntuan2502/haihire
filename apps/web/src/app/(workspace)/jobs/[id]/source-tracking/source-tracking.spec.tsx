import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import JobTrackingPage from "./page";
import { SourcingChannel } from "@haihire/shared";

let mockCanViewSourcing = true;
let capturedTrackingOptions: { enabled?: boolean } | undefined;

vi.mock("@/hooks/use-has-permission", () => ({
  usePermissionState: () => ({
    allowed: mockCanViewSourcing,
    isLoading: false,
  }),
  useHasPermission: () => mockCanViewSourcing,
}));

vi.mock("next/navigation", () => ({
  useParams: () => ({ id: "job-1" }),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/jobs/job-1/source-tracking",
}));

vi.mock("@/context/auth-context", () => ({
  useAuth: () => ({
    user: {
      id: "user-1",
      email: "admin@example.com",
      organizationId: "org-1",
      role: "ADMIN",
    },
    canEdit: true,
  }),
}));

vi.mock("@/hooks/use-queries", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/hooks/use-queries")>();
  return {
    ...actual,
    useMyOrg: () => ({
      data: { slug: "acme-corp" },
      isLoading: false,
    }),
    useJob: (id: string) => ({
      data: { id, title: "Senior Frontend Engineer" },
      isLoading: false,
    }),
    useTrackingLinksQuery: (
      _params?: Record<string, unknown>,
      options?: { enabled?: boolean },
    ) => {
      capturedTrackingOptions = options;
      return {
        data: mockLinksData,
        isLoading: false,
      };
    },
    useUpdateTrackingLinkMutation: () => ({
      mutate: vi.fn(),
    }),
    useDeleteTrackingLinkMutation: () => ({
      mutate: vi.fn(),
    }),
    useCreateTrackingLinkMutation: () => ({
      mutateAsync: vi.fn(),
      isPending: false,
    }),
  };
});

const mockLinksData = {
  data: [
    {
      id: "link-1",
      organizationId: "org-1",
      name: "LinkedIn Hiring Campaign",
      token: "lnk-linkedin-1",
      source: SourcingChannel.LINKEDIN,
      customSource: null,
      jobId: "job-1",
      jobTitle: "Senior Frontend Engineer",
      clicksCount: 45,
      applicationsCount: 5,
      conversionRate: 11.11,
      isActive: true,
      createdAt: "2026-09-01T00:00:00.000Z",
      updatedAt: "2026-09-01T00:00:00.000Z",
    },
  ],
  total: 1,
  page: 1,
  limit: 15,
  totalPages: 1,
};

describe("JobTrackingPage", () => {
  beforeEach(() => {
    mockCanViewSourcing = true;
    capturedTrackingOptions = undefined;
  });

  it("renders search input, new link button, KPI cards, direct link card, and hides redundant job column", () => {
    render(<JobTrackingPage />);

    expect(
      screen.getByPlaceholderText(
        "Tìm kiếm theo tên liên kết, token, chiến dịch...",
      ),
    ).toBeDefined();
    expect(
      screen.getByRole("button", { name: "Tạo liên kết mới" }),
    ).toBeDefined();
    expect(screen.getByText("LinkedIn Hiring Campaign")).toBeDefined();
    expect(screen.getByText("?ref=lnk-linkedin-1")).toBeDefined();
    expect(screen.getByText("11.11%")).toBeDefined();
    // 4 job-scoped KPI cards
    expect(screen.getByText("Liên kết đang hoạt động")).toBeDefined();
    expect(screen.getAllByText("Lượt nhấp").length).toBeGreaterThanOrEqual(2);
    expect(
      screen.getAllByText("Tỷ lệ chuyển đổi").length,
    ).toBeGreaterThanOrEqual(2);
    expect(screen.getByText("11.1%")).toBeDefined();
    // Redundant Job column header is hidden in job-scoped view
    expect(
      screen.queryByRole("columnheader", { name: "Tin tuyển dụng" }),
    ).toBeNull();
  });

  it("opens create link modal with locked job when clicking new link button", () => {
    render(<JobTrackingPage />);

    const newLinkBtn = screen.getByRole("button", { name: "Tạo liên kết mới" });
    fireEvent.click(newLinkBtn);

    // Modal opens
    expect(screen.getByText("Tạo liên kết theo dõi mới")).toBeDefined();

    // Job selector is locked
    const dialog = screen.getByRole("dialog");
    expect(
      within(dialog).getByText("Áp dụng cho tin tuyển dụng này"),
    ).toBeDefined();
    const jobButton = within(dialog)
      .getByText("Senior Frontend Engineer")
      .closest("button");
    expect(jobButton).toBeDefined();
    expect(jobButton?.hasAttribute("disabled")).toBe(true);
  });

  it("disables tracking links query and renders 403 when lacking sourcing:view", () => {
    mockCanViewSourcing = false;
    render(<JobTrackingPage />);

    expect(capturedTrackingOptions).toEqual({ enabled: false });
    expect(screen.getByRole("alert")).toBeInTheDocument();
  });
});
