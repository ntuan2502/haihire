import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import SourceTrackingPage from "./page";

const mockHasPerm = vi.fn(() => true);
const mockSetParams = vi.fn();
let mockActiveTab = "overview";

vi.mock("@/context/auth-context", () => ({
  useAuth: () => ({
    user: {
      id: "usr-1",
      organizationId: "org-1",
      organization: { slug: "alpha" },
    },
    canEdit: true,
  }),
}));

vi.mock("@/hooks/use-has-permission", () => ({
  useHasPermission: () => mockHasPerm(),
}));

vi.mock("@/hooks/use-queries", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/hooks/use-queries")>();
  return {
    ...actual,
    useMyOrg: () => ({ data: { id: "org-1", slug: "alpha" } }),
    useAllJobs: () => ({ data: [{ id: "job-1", title: "Frontend Dev" }] }),
    useSourcingStatsQuery: () => ({
      data: { totalLinksCount: 2, trackedCount: 5, clicks: 20 },
      isLoading: false,
    }),
    useTrackingLinksQuery: () => ({
      data: { data: [], total: 2 },
      isLoading: false,
    }),
    useAttributionLogQuery: () => ({
      data: { data: [], total: 5 },
      isLoading: false,
    }),
    useUpdateTrackingLinkMutation: () => ({ mutateAsync: vi.fn() }),
    useDeleteTrackingLinkMutation: () => ({ mutateAsync: vi.fn() }),
  };
});

vi.mock("@/hooks/use-table-params", () => ({
  useTableParams: () => ({
    page: 1,
    limit: 15,
    search: "",
    setSearch: vi.fn(),
    setPage: vi.fn(),
    setLimit: vi.fn(),
    getParam: (k: string, def = "") => (k === "tab" ? mockActiveTab : def),
    setParams: mockSetParams,
  }),
}));

vi.mock("@/components/sourcing", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/components/sourcing")>();
  return {
    TimeRangeSelect: actual.TimeRangeSelect,
    SourcingStatsCards: () => <div data-testid="sourcing-stats-cards" />,
    OverviewTab: () => <div data-testid="sourcing-overview-tab" />,
    TrackingLinksTab: () => <div data-testid="sourcing-links-tab" />,
    AttributionLogTab: () => <div data-testid="sourcing-attribution-tab" />,
    CreateLinkModal: ({ isOpen }: { isOpen: boolean }) =>
      isOpen ? <div data-testid="create-link-modal" /> : null,
    EditLinkModal: () => null,
  };
});

describe("SourceTrackingPage (/source-tracking)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockHasPerm.mockReturnValue(true);
    mockActiveTab = "overview";
  });

  it("renders 403 StatusState when user lacks sourcing:view", () => {
    mockHasPerm.mockReturnValue(false);
    render(<SourceTrackingPage />);
    expect(
      screen.queryByTestId("sourcing-overview-tab"),
    ).not.toBeInTheDocument();
  });

  it("renders overview, opens create link modal, and hides time-range selector on links tab", () => {
    const { rerender } = render(<SourceTrackingPage />);

    expect(screen.getByTestId("sourcing-overview-tab")).toBeInTheDocument();
    expect(screen.getByLabelText("Khoảng thời gian")).toBeInTheDocument();

    const createBtn = screen.getByRole("button", { name: /Tạo liên kết/i });
    fireEvent.click(createBtn);
    expect(screen.getByTestId("create-link-modal")).toBeInTheDocument();

    mockActiveTab = "links";
    rerender(<SourceTrackingPage />);
    expect(screen.getByTestId("sourcing-links-tab")).toBeInTheDocument();
    expect(screen.queryByLabelText("Khoảng thời gian")).not.toBeInTheDocument();

    mockActiveTab = "attribution";
    rerender(<SourceTrackingPage />);
    expect(screen.getByTestId("sourcing-attribution-tab")).toBeInTheDocument();
    expect(screen.getByLabelText("Khoảng thời gian")).toBeInTheDocument();
  });
});
