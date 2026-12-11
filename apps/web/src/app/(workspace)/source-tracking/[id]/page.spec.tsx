import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import SourceTrackingDetailPage from "./page";

const mockPush = vi.fn();
const mockReplace = vi.fn();
const mockHasPerm = vi.fn(() => true);
const mockUseDetail = vi.fn();
const mockCopy = vi.fn().mockResolvedValue(true);

vi.mock("next/navigation", () => ({
  useParams: () => ({ id: "lnk-1" }),
  useRouter: () => ({ push: mockPush, replace: mockReplace }),
  useSearchParams: () => new URLSearchParams("timeRange=30d"),
}));

vi.mock("@/context/auth-context", () => ({
  useAuth: () => ({
    user: {
      id: "usr-1",
      organizationId: "org-1",
      organization: { slug: "alpha" },
    },
  }),
}));

vi.mock("@/hooks/use-has-permission", () => ({
  useHasPermission: () => mockHasPerm(),
  usePermissionState: () => ({ allowed: mockHasPerm(), isLoading: false }),
}));

vi.mock("@/hooks/use-queries", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/hooks/use-queries")>();
  return {
    ...actual,
    useMyOrg: () => ({ data: { id: "org-1", slug: "alpha" } }),
    useAllJobs: () => ({ data: [{ id: "job-1", title: "Staff Engineer" }] }),
    useTrackingLinkDetailQuery: () => mockUseDetail(),
  };
});

vi.mock("@/hooks/use-copy-to-clipboard", () => ({
  useCopyToClipboard: () => ({ copied: false, copy: mockCopy }),
}));

vi.mock("@/lib/toast", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock("@/components/sourcing", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/components/sourcing")>();
  return {
    buildTrackingLinkUrl: actual.buildTrackingLinkUrl,
    LinkHeader: ({
      onOpenEdit,
      onTimeRangeChange,
    }: {
      onOpenEdit?: () => void;
      onTimeRangeChange: (r: string) => void;
    }) => (
      <div data-testid="link-header">
        <button type="button" onClick={() => onTimeRangeChange("7d")}>
          Range 7d
        </button>
        {onOpenEdit && (
          <button type="button" onClick={onOpenEdit}>
            Edit Link
          </button>
        )}
      </div>
    ),
    LinkUrlBanner: ({ url, onCopy }: { url: string; onCopy: () => void }) => (
      <div data-testid="link-url-banner">
        <span>{url}</span>
        <button type="button" onClick={onCopy}>
          Copy URL
        </button>
      </div>
    ),
    LinkStatsCards: () => <div data-testid="link-stats-cards" />,
    LinkPipelineCard: () => <div data-testid="link-pipeline-card" />,
    LinkTrendCard: () => <div data-testid="link-trend-card" />,
    LinkAttributedTable: () => <div data-testid="link-attributed-table" />,
    LinkConfigCard: () => <div data-testid="link-config-card" />,
    LinkReferrersCard: () => <div data-testid="link-referrers-card" />,
    EditLinkModal: ({ isOpen }: { isOpen: boolean }) =>
      isOpen ? <div data-testid="edit-link-modal" /> : null,
  };
});

describe("SourceTrackingDetailPage (/source-tracking/[id])", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockHasPerm.mockReturnValue(true);
    mockUseDetail.mockReturnValue({
      isLoading: false,
      isError: false,
      data: {
        link: {
          id: "lnk-1",
          token: "tok-abc",
          jobId: "job-1",
          jobTitle: "Staff Engineer",
          utmSource: "linkedin",
        },
        stats: {},
        pipeline: { stages: [], total: 0 },
        applicationsOverTime: [],
        attributedApplications: [],
        referrerDomains: [],
      },
    });
  });

  it("renders 404 card when link query errors or returns null", () => {
    mockUseDetail.mockReturnValue({
      isLoading: false,
      isError: true,
      data: null,
    });
    render(<SourceTrackingDetailPage />);

    const backBtn = screen.getByRole("button");
    fireEvent.click(backBtn);
    expect(mockPush).toHaveBeenCalledWith("/source-tracking");
  });

  it("renders full tracking link analytics, copies URL, switches range, and opens edit modal", async () => {
    render(<SourceTrackingDetailPage />);

    const banner = screen.getByTestId("link-url-banner");
    expect(banner).toHaveTextContent("tok-abc");
    expect(banner).toHaveTextContent("/careers/alpha/staff-engineer-job-1");
    fireEvent.click(screen.getByRole("button", { name: "Copy URL" }));
    await waitFor(() => expect(mockCopy).toHaveBeenCalled());

    fireEvent.click(screen.getByRole("button", { name: "Range 7d" }));
    expect(mockReplace).toHaveBeenCalledWith("?timeRange=7d");

    fireEvent.click(screen.getByRole("button", { name: "Edit Link" }));
    expect(screen.getByTestId("edit-link-modal")).toBeInTheDocument();
  });
});
