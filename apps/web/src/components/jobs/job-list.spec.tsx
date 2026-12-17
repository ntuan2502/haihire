import { render, screen, fireEvent, within, act } from "@testing-library/react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { JobList } from "./job-list";
import type { Job } from "@/types";
import { en } from "@/i18n/locales/en";

const mockPush = vi.fn();
let mockIsMobile = false;

vi.mock("@/hooks/use-mobile", () => ({
  useIsMobile: () => mockIsMobile,
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: mockPush,
    replace: vi.fn(),
  }),
}));

vi.mock("@/context/auth-context", () => ({
  useAuth: () => ({
    user: {
      id: "user-1",
      name: "Recruiter",
      role: "ADMIN",
      organizationId: "org-1",
      organization: {
        id: "org-1",
        name: "Acme Corp",
        slug: "acme-corp",
      },
    },
  }),
}));

function resolveKey(path: string, obj: Record<string, unknown>): string {
  const parts = path.split(".");
  let cur: unknown = obj;
  for (const p of parts) {
    if (cur && typeof cur === "object")
      cur = (cur as Record<string, unknown>)[p];
    else return path;
  }
  return typeof cur === "string" ? cur : path;
}

vi.mock("@/i18n", () => ({
  useI18n: () => ({
    t: (key: string, params?: Record<string, string | number>) => {
      let val = resolveKey(key, en);
      if (params) {
        for (const [k, v] of Object.entries(params)) {
          val = val.replace(`{${k}}`, String(v));
        }
      }
      return val;
    },
  }),
}));

const mockJobs: Job[] = [
  {
    id: "job-1",
    title: "Senior Full-Stack Engineer",
    department: "Engineering",
    location: "Hanoi",
    type: "FULL_TIME",
    experienceLevel: "SENIOR_LEVEL",
    workplace: "HYBRID",
    status: "PUBLISHED",
    description: "Build scalable web applications",
    createdAt: "2026-01-01T00:00:00.000Z",
    applicationsCount: 15,
    applicationsByStage: {
      APPLIED: 5,
      SCREENING: 4,
      INTERVIEW: 3,
      OFFER: 2,
      HIRED: 1,
      REJECTED: 0,
    },
    organizationId: "org-1",
  },
  {
    id: "job-2",
    title: "Product Designer",
    department: "Design",
    location: "Remote",
    type: "CONTRACT",
    experienceLevel: "MID_LEVEL",
    workplace: "REMOTE",
    status: "DRAFT",
    description: "Design intuitive and delightful UX flows",
    createdAt: "2026-01-10T00:00:00.000Z",
    applicationsCount: 0,
    applicationsByStage: {},
    organizationId: "org-1",
  },
  {
    id: "job-3",
    title: "DevOps Architect",
    department: "Infrastructure",
    location: "Ho Chi Minh City",
    type: "FULL_TIME",
    experienceLevel: "LEAD",
    workplace: "ON_SITE",
    status: "CLOSED",
    description: "Manage Kubernetes clusters and pipelines",
    createdAt: "2025-12-01T00:00:00.000Z",
    applicationsCount: 8,
    applicationsByStage: {
      APPLIED: 0,
      SCREENING: 2,
      INTERVIEW: 2,
      OFFER: 2,
      HIRED: 2,
      REJECTED: 0,
    },
    organizationId: "org-1",
  },
];

describe("JobList Component - Characterization Tests", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockIsMobile = false;
    localStorage.clear();
  });

  // 1. RENDERING TESTS
  describe("1. Rendering & Layout", () => {
    it("renders job table with job titles, departments and locations", () => {
      render(<JobList jobs={mockJobs} loading={false} onDeleteJob={vi.fn()} />);

      expect(screen.getByText("Senior Full-Stack Engineer")).toBeDefined();
      expect(screen.getByText("Product Designer")).toBeDefined();
      expect(screen.getByText("DevOps Architect")).toBeDefined();
      expect(screen.getByText("Engineering")).toBeDefined();
      expect(screen.getByText("Design")).toBeDefined();
      expect(screen.getByText("Hanoi")).toBeDefined();
    });

    it("displays status counts in status tabs", () => {
      render(
        <JobList
          jobs={mockJobs}
          loading={false}
          onDeleteJob={vi.fn()}
          statusCounts={{
            all: 3,
            published: 1,
            draft: 1,
            closed: 1,
          }}
        />,
      );

      const statusGroup = screen.getByRole("group", {
        name: /filter status tabs/i,
      });
      expect(within(statusGroup).getByText("All")).toBeDefined();
      expect(within(statusGroup).getByText("Open")).toBeDefined();
      expect(within(statusGroup).getByText("Draft")).toBeDefined();
      expect(within(statusGroup).getByText("Closed")).toBeDefined();
    });

    it("shows empty state when no jobs match or jobs array is empty", () => {
      render(<JobList jobs={[]} loading={false} onDeleteJob={vi.fn()} />);

      expect(screen.getByText(en.jobs.noJobsYet)).toBeDefined();
      expect(screen.getByText(en.jobs.noJobsYetDesc)).toBeDefined();
      expect(screen.queryByText(en.jobs.resetAll)).toBeNull();
    });
  });

  // 2. FILTERING TESTS (CLIENT-SIDE)
  describe("2. Filtering & Search (Client-Side)", () => {
    it("filters jobs by search input text", () => {
      render(<JobList jobs={mockJobs} loading={false} onDeleteJob={vi.fn()} />);

      const searchInput = screen.getByPlaceholderText(en.jobs.searchJobs);
      fireEvent.change(searchInput, { target: { value: "Designer" } });
      fireEvent.keyDown(searchInput, { key: "Enter" });

      expect(screen.getByText("Product Designer")).toBeDefined();
      expect(screen.queryByText("Senior Full-Stack Engineer")).toBeNull();
      expect(screen.queryByText("DevOps Architect")).toBeNull();
    });

    it("filters jobs by location in search input", () => {
      render(<JobList jobs={mockJobs} loading={false} onDeleteJob={vi.fn()} />);

      const searchInput = screen.getByPlaceholderText(en.jobs.searchJobs);
      fireEvent.change(searchInput, { target: { value: "Ho Chi Minh" } });
      fireEvent.keyDown(searchInput, { key: "Enter" });

      expect(screen.getByText("DevOps Architect")).toBeDefined();
      expect(screen.queryByText("Senior Full-Stack Engineer")).toBeNull();
    });

    it("calls onSearchChange when search is controlled", () => {
      const handleSearchChange = vi.fn();
      render(
        <JobList
          jobs={mockJobs}
          loading={false}
          onDeleteJob={vi.fn()}
          search=""
          onSearchChange={handleSearchChange}
        />,
      );

      const searchInput = screen.getByPlaceholderText(en.jobs.searchJobs);
      fireEvent.change(searchInput, { target: { value: "Engineer" } });
      fireEvent.keyDown(searchInput, { key: "Enter" });

      expect(handleSearchChange).toHaveBeenCalledWith("Engineer");
    });

    it("resets search and filters when clicking reset button in empty state", () => {
      render(<JobList jobs={mockJobs} loading={false} onDeleteJob={vi.fn()} />);

      const searchInput = screen.getByPlaceholderText(en.jobs.searchJobs);
      fireEvent.change(searchInput, {
        target: { value: "NonExistentJob12345" },
      });
      fireEvent.keyDown(searchInput, { key: "Enter" });

      expect(screen.getByText(en.jobs.noJobsFound)).toBeDefined();

      const resetBtn = screen.getByText(en.jobs.resetAll);
      fireEvent.click(resetBtn);

      expect(screen.getByText("Senior Full-Stack Engineer")).toBeDefined();
    });
  });

  // 3. SORTING TESTS
  describe("3. Sorting", () => {
    it("sorts jobs by title ascending and descending", () => {
      const { rerender } = render(
        <JobList
          jobs={mockJobs}
          loading={false}
          onDeleteJob={vi.fn()}
          sortBy="title"
          sortOrder="asc"
        />,
      );

      const rows = screen.getAllByRole("row");
      // Header row is index 0. Row 1 should be DevOps Architect (D < P < S)
      expect(rows[1].textContent).toContain("DevOps Architect");

      rerender(
        <JobList
          jobs={mockJobs}
          loading={false}
          onDeleteJob={vi.fn()}
          sortBy="title"
          sortOrder="desc"
        />,
      );

      const rowsDesc = screen.getAllByRole("row");
      // Row 1 should be Senior Full-Stack Engineer (S > P > D)
      expect(rowsDesc[1].textContent).toContain("Senior Full-Stack Engineer");
    });

    it("sorts jobs by applicants count", () => {
      render(
        <JobList
          jobs={mockJobs}
          loading={false}
          onDeleteJob={vi.fn()}
          sortBy="applicants"
          sortOrder="desc"
        />,
      );

      const rows = screen.getAllByRole("row");
      // Job 1 has 15 applicants (highest), Job 3 has 8, Job 2 has 0
      expect(rows[1].textContent).toContain("Senior Full-Stack Engineer");
      expect(rows[2].textContent).toContain("DevOps Architect");
      expect(rows[3].textContent).toContain("Product Designer");
    });
  });

  // 4. STAGE COUNTS & PIPELINE
  describe("4. Stage Counts & Pipeline Funnel", () => {
    it("renders stage metric pills and navigates when clicked", () => {
      render(<JobList jobs={mockJobs} loading={false} onDeleteJob={vi.fn()} />);

      // Find the pill for job-1 with APPLIED count = 5
      const appliedCount = screen.getByText("5");
      expect(appliedCount).toBeDefined();

      // Click the pill
      fireEvent.click(appliedCount.parentElement!);

      expect(mockPush).toHaveBeenCalledWith(
        "/jobs/job-1/pipeline?stage=APPLIED",
      );
    });

    it("renders pipeline column before status column and omits new applicants column", () => {
      render(<JobList jobs={mockJobs} loading={false} onDeleteJob={vi.fn()} />);

      const headers = screen
        .getAllByRole("columnheader")
        .map((th) => th.textContent);
      expect(headers).toEqual([
        en.jobs.jobTitle,
        en.jobs.columns.hiringTarget,
        en.dashboard.hiringPipeline,
        en.common.status,
        en.common.actions,
      ]);
      expect(screen.queryByText(/5 new/i)).toBeNull();
    });

    it("shows empty applications placeholder for 0-applicant draft jobs", () => {
      render(<JobList jobs={mockJobs} loading={false} onDeleteJob={vi.fn()} />);

      expect(screen.getByText(en.jobs.noApplicationsInJob)).toBeInTheDocument();
    });

    it("renders hiring target progress and deadline urgency badges when set", () => {
      const soonDate = new Date(Date.now() + 3 * 86_400_000).toISOString();
      const jobWithTarget: Job = {
        ...mockJobs[0],
        openings: 3,
        applicationDeadline: soonDate,
      };
      render(
        <JobList
          jobs={[jobWithTarget]}
          loading={false}
          onDeleteJob={vi.fn()}
        />,
      );

      expect(screen.getByText("Hired 1/3")).toBeInTheDocument();
      expect(screen.getByText("3d left")).toBeInTheDocument();
    });

    it("renders Create Job CTA in unfiltered empty state when canCreateJob is true", () => {
      render(
        <JobList
          jobs={[]}
          loading={false}
          canCreateJob
          onDeleteJob={vi.fn()}
        />,
      );

      const createLink = screen.getByRole("link", { name: en.jobs.createJob });
      expect(createLink).toHaveAttribute("href", "/jobs/new");
    });
  });

  // 5. COLUMN VISIBILITY DROPDOWN
  describe("5. Column Visibility Dropdown", () => {
    it("opens columns toggle dropdown and allows toggling status column", async () => {
      render(<JobList jobs={mockJobs} loading={false} onDeleteJob={vi.fn()} />);

      const columnsBtn = screen.getByRole("button", {
        name: en.common.columns,
      });
      fireEvent.pointerDown(columnsBtn, { button: 0, ctrlKey: false });
      fireEvent.click(columnsBtn);

      expect(await screen.findByText(en.common.toggleColumns)).toBeDefined();

      // Find menuitemcheckbox for Status
      const statusItem = screen.getByRole("menuitemcheckbox", {
        name: en.common.status,
      });
      expect(statusItem).toHaveAttribute("aria-checked", "true");

      fireEvent.click(statusItem);
      expect(statusItem).toHaveAttribute("aria-checked", "false");
    });

    it("prevents unchecking locked Title column", async () => {
      render(<JobList jobs={mockJobs} loading={false} onDeleteJob={vi.fn()} />);

      const columnsBtn = screen.getByRole("button", {
        name: en.common.columns,
      });
      fireEvent.pointerDown(columnsBtn, { button: 0, ctrlKey: false });
      fireEvent.click(columnsBtn);

      const titleItem = await screen.findByRole("menuitemcheckbox", {
        name: en.jobs.columns.title,
      });
      expect(titleItem).toHaveAttribute("aria-disabled", "true");
    });
  });

  // 6. FILTER SLIDEOVER DRAWER
  describe("6. SlideOver Filter Drawer", () => {
    it("opens filter drawer when clicking filter button and displays categories", () => {
      render(<JobList jobs={mockJobs} loading={false} onDeleteJob={vi.fn()} />);

      const filterBtn = screen.getByText(en.common.filter);
      fireEvent.click(filterBtn);

      expect(screen.getByText(en.jobs.filterJobs)).toBeDefined();
      expect(screen.getByText(en.jobs.employmentTypeUpper)).toBeDefined();
      expect(screen.getByText(en.jobs.experienceLevelUpper)).toBeDefined();
      expect(screen.getByText(en.jobs.workArrangementUpper)).toBeDefined();
    });

    it("toggles employment type filter inside drawer and updates active chips", () => {
      render(<JobList jobs={mockJobs} loading={false} onDeleteJob={vi.fn()} />);

      // Open drawer
      fireEvent.click(screen.getByText(en.common.filter));

      // Click "Full-time" button inside drawer
      const drawer = screen.getByRole("dialog");
      const fullTimeBtn = within(drawer).getByRole("button", {
        name: en.jobs.fullTime,
      });
      fireEvent.click(fullTimeBtn);

      // Close drawer with Done button
      fireEvent.click(screen.getByText(en.jobs.done));

      // Active chip should be rendered with remove button
      expect(screen.getByTitle(en.common.removeFilter)).toBeDefined();
      expect(screen.getAllByText(en.jobs.fullTime).length).toBeGreaterThan(0);
      // Product Designer is CONTRACT, so it shouldn't be in the table
      expect(screen.queryByText("Product Designer")).toBeNull();
      expect(screen.getByText("Senior Full-Stack Engineer")).toBeDefined();
    });

    it("closes the filter drawer with the done button", () => {
      render(<JobList jobs={mockJobs} loading={false} onDeleteJob={vi.fn()} />);

      fireEvent.click(screen.getByText(en.common.filter));
      const drawer = screen.getByRole("dialog");
      expect(within(drawer).queryByText("Save as view")).toBeNull();

      fireEvent.click(within(drawer).getByText(en.jobs.done));
      expect(screen.queryByRole("dialog")).toBeNull();
    });

    it("calls onFilterChange when filters update in controlled mode", () => {
      const handleFilterChange = vi.fn();
      render(
        <JobList
          jobs={mockJobs}
          loading={false}
          onDeleteJob={vi.fn()}
          onFilterChange={handleFilterChange}
        />,
      );

      fireEvent.click(screen.getByText(en.common.filter));
      const drawer = screen.getByRole("dialog");
      const remoteBtn = within(drawer).getByRole("button", {
        name: en.jobs.workplace.remote,
      });
      fireEvent.click(remoteBtn);

      expect(handleFilterChange).toHaveBeenCalledWith(
        expect.objectContaining({
          workplace: "REMOTE",
        }),
      );
    });
  });

  // 7. ACTIONS & INTERACTIONS
  describe("7. Actions: Copy Link, View, Edit, Delete", () => {
    it("calls onDeleteJob with job.id when clicking delete button", () => {
      const handleDelete = vi.fn();
      render(
        <JobList jobs={mockJobs} loading={false} onDeleteJob={handleDelete} />,
      );

      // When sorted by createdAt desc (default):
      // row 1 is job-2 (2026-01-10), row 2 is job-1 (2026-01-01), row 3 is job-3 (2025-12-01)
      const deleteButtons = screen.getAllByTitle(en.common.delete);
      expect(deleteButtons.length).toBe(3);

      fireEvent.click(deleteButtons[0]);
      expect(handleDelete).toHaveBeenCalledWith("job-2");

      fireEvent.click(deleteButtons[1]);
      expect(handleDelete).toHaveBeenCalledWith("job-1");
    });

    it("renders view public job page link and copy public link action", async () => {
      const writeTextMock = vi.fn().mockResolvedValue(undefined);
      Object.defineProperty(navigator, "clipboard", {
        value: { writeText: writeTextMock },
        configurable: true,
      });

      render(<JobList jobs={mockJobs} loading={false} onDeleteJob={vi.fn()} />);

      const publicLinks = screen.getAllByTitle(en.jobs.viewPublicPage);
      expect(publicLinks.length).toBeGreaterThan(0);
      expect(publicLinks[0].getAttribute("href")).toContain("/careers/");

      const copyButtons = screen.getAllByTitle(en.jobs.copyPublicLink);
      expect(copyButtons.length).toBe(mockJobs.length);
      await act(async () => {
        fireEvent.click(copyButtons[0]);
      });
      expect(writeTextMock).toHaveBeenCalledWith(
        expect.stringContaining("/careers/acme-corp/"),
      );
    });
  });

  // 8. PAGINATION
  describe("8. Pagination", () => {
    it("renders pagination controls and calls onPageChange when page clicked", () => {
      const handlePageChange = vi.fn();
      render(
        <JobList
          jobs={mockJobs}
          total={30}
          currentPage={1}
          totalPages={3}
          pageSize={10}
          onPageChange={handlePageChange}
          loading={false}
          onDeleteJob={vi.fn()}
        />,
      );

      // Pagination button for page 2
      const page2Btn = screen.getByRole("button", { name: /^Page 2$|^2$/ });
      fireEvent.click(page2Btn);

      expect(handlePageChange).toHaveBeenCalledWith(2);
    });
  });

  // 9. MOBILE PARITY, SORTABLE HEADERS & EDGE CASES
  describe("9. Mobile Card View, Sortable Headers & Edge Cases", () => {
    it("renders compact mobile cards with MobileOverflowMenu actions on mobile viewports", () => {
      mockIsMobile = true;
      const handleDelete = vi.fn();
      render(
        <JobList jobs={mockJobs} loading={false} onDeleteJob={handleDelete} />,
      );

      expect(screen.queryByRole("table")).not.toBeInTheDocument();

      const menuTrigger = screen.getByRole("button", {
        name: `${en.common.actions}: Product Designer`,
      });
      fireEvent.pointerDown(menuTrigger, { button: 0, ctrlKey: false });
      fireEvent.click(menuTrigger);

      expect(
        screen.getByRole("menuitem", { name: en.common.view }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("menuitem", { name: en.jobs.viewPublicPage }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("menuitem", { name: en.common.edit }),
      ).toBeInTheDocument();

      fireEvent.click(screen.getByRole("menuitem", { name: en.common.delete }));
      expect(handleDelete).toHaveBeenCalledWith("job-2");
    });

    it("triggers sorting when clicking sortable table headers and displays active sort chip", () => {
      render(
        <JobList
          jobs={mockJobs}
          loading={false}
          onDeleteJob={vi.fn()}
          sortBy="title"
          sortOrder="asc"
        />,
      );

      expect(
        screen.getByText(
          `${en.common.sortBy}: ${en.jobs.jobTitle} (${en.jobs.ascending})`,
        ),
      ).toBeInTheDocument();

      const handleFilterChange = vi.fn();
      render(
        <JobList
          jobs={mockJobs}
          loading={false}
          onDeleteJob={vi.fn()}
          onFilterChange={handleFilterChange}
        />,
      );

      const titleSortBtns = screen.getAllByRole("button", {
        name: en.jobs.jobTitle,
      });
      fireEvent.click(titleSortBtns[titleSortBtns.length - 1]);
      expect(handleFilterChange).toHaveBeenCalledWith(
        expect.objectContaining({ sortBy: "title", sortOrder: "asc" }),
      );
    });

    it("omits empty employment type bullet when job.type is empty", () => {
      const noTypeJob: Job = {
        ...mockJobs[0],
        id: "job-no-type",
        title: "No Type Role",
        type: "" as Job["type"],
        workplace: undefined,
      };
      const { container } = render(
        <JobList jobs={[noTypeJob]} loading={false} onDeleteJob={vi.fn()} />,
      );

      const rowText = container.querySelector("tbody")?.textContent || "";
      expect(rowText).toContain("Engineering");
      expect(rowText).toContain("Hanoi");
      expect(rowText).not.toContain("•");
    });
  });
});
