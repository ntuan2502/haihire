import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import JobApplicationsPage from "./page";

const mockPush = vi.fn();
const mockReplace = vi.fn();
let mockSearchParamString = "";
let capturedTableProps: Record<string, unknown> = {};
let mockCanViewApplications = true;

vi.mock("next/navigation", () => ({
  useParams: () => ({ id: "job-1" }),
  useRouter: () => ({ push: mockPush, replace: mockReplace }),
  useSearchParams: () => new URLSearchParams(mockSearchParamString),
  usePathname: () => "/jobs/job-1/applications",
}));

vi.mock("@/context/auth-context", () => ({
  useAuth: () => ({
    user: { id: "user-1", email: "admin@example.com", organizationId: "org-1" },
    canEdit: true,
  }),
}));

let capturedApplicationsParams: Record<string, unknown> | undefined;

vi.mock("@/hooks/use-has-permission", () => ({
  usePermissionState: () => ({
    allowed: mockCanViewApplications,
    isLoading: false,
  }),
  useAnyPermissionState: () => ({
    allowed: mockCanViewApplications,
    isLoading: false,
  }),
  useHasPermission: () => mockCanViewApplications,
  useHasAnyPermission: () => mockCanViewApplications,
}));

vi.mock("@/hooks/use-queries", () => ({
  useJob: (id: string) => ({
    data: { id, title: "Senior Frontend Engineer" },
    isLoading: false,
  }),
  useApplications: (params?: Record<string, unknown>) => {
    capturedApplicationsParams = params;
    return {
      data: {
        data: [],
        total: 0,
        page: 1,
        limit: 20,
        totalPages: 1,
      },
      isLoading: false,
    };
  },
  useApplicationStats: () => ({
    data: undefined,
  }),
  useAiStatusQuery: () => ({
    data: undefined,
  }),
  useBatchAiScoreMutation: () => ({
    mutateAsync: vi.fn(),
    isPending: false,
  }),
}));

vi.mock("@/components/applications/applications-data-table", () => ({
  ApplicationsDataTable: (props: Record<string, unknown>) => {
    capturedTableProps = props;
    return <div data-testid="applications-data-table">Table</div>;
  },
}));

describe("JobApplicationsPage", () => {
  beforeEach(() => {
    mockCanViewApplications = true;
    capturedApplicationsParams = undefined;
  });

  it("renders full-width container without nested main or max-w-7xl constraint", () => {
    mockSearchParamString = "";
    const { container } = render(<JobApplicationsPage />);

    const wrapper = container.firstElementChild;
    expect(container.querySelector("main")).toBeNull();
    expect(wrapper).not.toBeNull();
    expect(wrapper).toHaveAttribute("data-layout", "full-width");
  });

  it("hydrates all filter, sort, pagination, and drawer fields from URL query params", () => {
    mockSearchParamString =
      "page=2&limit=50&search=Lan&stage=SCREENING,INTERVIEW&score=80&sortBy=score&sortOrder=asc&applicationId=app-9&tab=documents";
    render(<JobApplicationsPage />);

    expect(capturedTableProps.currentPage).toBe(2);
    expect(capturedTableProps.rowsPerPage).toBe(50);
    expect(capturedTableProps.search).toBe("Lan");
    expect(capturedTableProps.stageFilter).toBe("SCREENING,INTERVIEW");
    expect(capturedTableProps.scoreFilter).toBe("80");
    expect(capturedTableProps.sortField).toBe("score");
    expect(capturedTableProps.sortDirection).toBe("asc");
    expect(capturedTableProps.selectedAppId).toBe("app-9");
    expect(capturedTableProps.drawerTab).toBe("documents");
    expect(capturedApplicationsParams).toEqual({
      organizationId: "org-1",
      jobId: "job-1",
      enabled: true,
      page: 2,
      limit: 50,
      search: "Lan",
      stage: "SCREENING,INTERVIEW",
      score: "80",
      sortBy: "score",
      sortOrder: "asc",
    });
  });

  it("renders 403 StatusState and disables application queries when lacking application:view", () => {
    mockCanViewApplications = false;
    render(<JobApplicationsPage />);

    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(capturedApplicationsParams?.enabled).toBe(false);
  });
});
