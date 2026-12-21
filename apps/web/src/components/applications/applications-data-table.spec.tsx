import {
  render,
  screen,
  fireEvent,
  within,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi, beforeEach } from "vitest";
import { ApplicationsDataTable } from "./applications-data-table";
import type { Job, Application } from "@/types";
import { en } from "@/i18n/locales/en";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const mockPush = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: mockPush,
    replace: vi.fn(),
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

vi.mock("@/context/auth-context", () => ({
  useAuth: () => ({
    user: { id: "user-1", email: "admin@example.com", organizationId: "org-1" },
    canEdit: true,
  }),
}));

const mockToastError = vi.fn();
const mockToastSuccess = vi.fn();
vi.mock("@/lib/toast", () => ({
  toast: {
    error: (...args: unknown[]) => mockToastError(...args),
    success: (...args: unknown[]) => mockToastSuccess(...args),
  },
}));

const mockDownloadAuthenticatedFile = vi.fn().mockResolvedValue(undefined);
const mockFetchAuthenticatedDocumentPreview = vi.fn().mockResolvedValue({
  blobUrl: "blob:http://localhost/app-doc-preview",
  mimeType: "application/pdf",
  kind: "pdf" as const,
});
vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return {
    ...actual,
    downloadAuthenticatedFile: (...args: unknown[]) =>
      mockDownloadAuthenticatedFile(...args),
    fetchAuthenticatedDocumentPreview: (...args: unknown[]) =>
      mockFetchAuthenticatedDocumentPreview(...args),
  };
});

const mockUpdateStage = vi
  .fn()
  .mockResolvedValue({ id: "app-1", stage: "INTERVIEW" });
const mockDeleteApp = vi.fn().mockResolvedValue({ success: true });
const mockUpdateCandidate = vi.fn().mockResolvedValue({ id: "app-1" });
const mockDeleteInterview = vi.fn().mockResolvedValue({ success: true });
const mockCreateInterview = vi.fn().mockResolvedValue({ id: "intv-new" });
const mockUpdateInterview = vi.fn().mockResolvedValue({ id: "intv-1" });
const mockAddApplicationNote = vi.fn().mockResolvedValue({ id: "note-new" });
const mockUpdateApplicationNote = vi.fn().mockResolvedValue({ id: "note-1" });
const mockDeleteApplicationNote = vi
  .fn()
  .mockResolvedValue({ success: true, id: "note-1" });

const mockNotesList = [
  {
    id: "note-1",
    applicationId: "app-1",
    organizationId: "org-1",
    authorId: "user-1",
    authorName: "Recruiter Admin",
    authorRole: "ADMIN",
    content: "Top candidate from referral",
    isEdited: false,
    createdAt: "2026-01-15T10:00:00.000Z",
    updatedAt: "2026-01-15T10:00:00.000Z",
  },
  {
    id: "note-2",
    applicationId: "app-1",
    organizationId: "org-1",
    authorId: "user-1",
    authorName: "Recruiter Admin",
    authorRole: "ADMIN",
    content: "Speaks fluent English",
    isEdited: false,
    createdAt: "2026-01-15T11:00:00.000Z",
    updatedAt: "2026-01-15T11:00:00.000Z",
  },
];

vi.mock("@/hooks/use-queries", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/hooks/use-queries")>();
  return {
    ...actual,
    useEmailFlows: () => ({ data: [], isLoading: false }),
    useApplication: () => ({ data: undefined }),
    useEmailTemplates: () => ({ data: [], isLoading: false }),
    useSendEmailMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
    useApplicationActivities: () => ({ data: { data: [] }, isLoading: false }),
    useCandidateActivities: () => ({ data: { data: [] }, isLoading: false }),
    useUpdateStageMutation: () => ({
      mutateAsync: mockUpdateStage,
      isPending: false,
    }),
    useDeleteApplicationMutation: () => ({
      mutateAsync: mockDeleteApp,
      isPending: false,
    }),
    useUpdateCandidateMutation: () => ({
      mutateAsync: mockUpdateCandidate,
      isPending: false,
    }),
    useDeleteInterviewMutation: () => ({
      mutateAsync: mockDeleteInterview,
      isPending: false,
    }),
    useCreateInterviewMutation: () => ({
      mutateAsync: mockCreateInterview,
      isPending: false,
    }),
    useUpdateInterviewMutation: () => ({
      mutateAsync: mockUpdateInterview,
      isPending: false,
    }),
    useOrgInterviewers: () => ({
      data: [
        {
          id: "mem-1",
          role: "ADMIN",
          user: { id: "u-1", name: "Alice Recruiter", email: "alice@test.com" },
        },
      ],
      isLoading: false,
    }),
    useApplicationNotes: (appId?: string) => ({
      data: appId === "app-1" ? mockNotesList : [],
      isLoading: false,
    }),
    useAddApplicationNoteMutation: () => ({
      mutateAsync: mockAddApplicationNote,
      isPending: false,
    }),
    useUpdateApplicationNoteMutation: () => ({
      mutateAsync: mockUpdateApplicationNote,
      isPending: false,
    }),
    useDeleteApplicationNoteMutation: () => ({
      mutateAsync: mockDeleteApplicationNote,
      isPending: false,
    }),
  };
});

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
  },
  {
    id: "job-2",
    title: "Product Designer",
    department: "Design",
    location: "Ho Chi Minh City",
    type: "PART_TIME",
    experienceLevel: "MID_LEVEL",
    workplace: "REMOTE",
    status: "PUBLISHED",
    description: "Design intuitive interfaces",
    createdAt: "2026-01-02T00:00:00.000Z",
  },
];

const mockApplications: Application[] = [
  {
    id: "app-1",
    jobId: "job-1",
    candidateName: "Nguyen Van An",
    candidateEmail: "an.nguyen@example.com",
    candidatePhone: "+84901234567",
    stage: "APPLIED",
    matchScore: 85,
    orderIndex: 0,
    notes: "Top candidate from referral | Speaks fluent English",
    resumeUrl: "https://minio.haihire.vn/resumes/an.pdf",
    resumeFileName: "Nguyen_Van_An_CV.pdf",
    resumeFileSize: 102400,
    resumeMimeType: "application/pdf",
    interviews: [
      {
        id: "intv-1",
        applicationId: "app-1",
        round: "Technical Interview",
        scheduledAt: "2026-10-20T10:00:00.000Z",
        status: "SCHEDULED",
        interviewer: "Alice Recruiter",
      },
    ],
    createdAt: "2026-01-10T10:00:00.000Z",
    updatedAt: "2026-01-10T10:00:00.000Z",
  },
  {
    id: "app-2",
    jobId: "job-2",
    candidateName: "Tran Thi Binh",
    candidateEmail: "binh.tran@example.com",
    candidatePhone: "+84912345678",
    stage: "SCREENING",
    matchScore: 70,
    orderIndex: 1,
    notes: "Strong UI portfolio",
    createdAt: "2026-01-12T14:00:00.000Z",
    updatedAt: "2026-01-12T14:00:00.000Z",
  },
  {
    id: "app-3",
    jobId: "job-1",
    candidateName: "Le Van Cuong",
    candidateEmail: "cuong.le@example.com",
    candidatePhone: "+84923456789",
    stage: "OFFER",
    matchScore: 92,
    orderIndex: 2,
    createdAt: "2026-01-15T09:00:00.000Z",
    updatedAt: "2026-01-15T09:00:00.000Z",
  },
];

describe("ApplicationsDataTable Component", () => {
  let queryClient: QueryClient;

  function renderTable(
    props: Partial<Parameters<typeof ApplicationsDataTable>[0]> = {},
  ) {
    return render(
      <QueryClientProvider client={queryClient}>
        <ApplicationsDataTable
          applications={mockApplications}
          jobs={mockJobs}
          loading={false}
          {...props}
        />
      </QueryClientProvider>,
    );
  }

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    });
  });

  // B.3.1: Table Rendering (5 tests)
  describe("1. Rendering & Layout", () => {
    it("renders applications table headers and rows", () => {
      renderTable();
      const table = screen.getByRole("table");
      expect(within(table).getByText("Candidate")).toBeInTheDocument();
      expect(within(table).getByText("Email")).toBeInTheDocument();
      expect(within(table).getByText("Job")).toBeInTheDocument();
      expect(within(table).getByText("Status")).toBeInTheDocument();
      expect(within(table).getByText("Score")).toBeInTheDocument();
      expect(
        within(table).getByRole("button", { name: "Applied" }),
      ).toBeInTheDocument();
      expect(within(table).getByText("Actions")).toBeInTheDocument();

      expect(screen.getByText("Nguyen Van An")).toBeInTheDocument();
      expect(screen.getByText("Tran Thi Binh")).toBeInTheDocument();
      expect(screen.getByText("Le Van Cuong")).toBeInTheDocument();
    });

    it("displays candidate name, email, and associated job title", () => {
      renderTable();
      expect(screen.getByText("an.nguyen@example.com")).toBeInTheDocument();
      expect(screen.getByText("binh.tran@example.com")).toBeInTheDocument();
      expect(
        screen.getAllByText(/Senior Full-Stack Engineer/).length,
      ).toBeGreaterThan(0);
      expect(screen.getByText(/Product Designer/)).toBeInTheDocument();
    });

    it("displays stage badge and status indicator", () => {
      renderTable();
      // Table rows display localized StageBadge label: Applied (for APPLIED), Screening, Offer
      expect(screen.getAllByText("Applied").length).toBeGreaterThan(0);
      expect(screen.getAllByText("Screening").length).toBeGreaterThan(0);
      expect(screen.getAllByText("Offer").length).toBeGreaterThan(0);
    });

    it("displays total count and pagination footer", () => {
      renderTable({ totalCount: 3 });
      expect(
        screen.getByText(
          (_, element) =>
            element?.tagName === "SPAN" &&
            element.classList.contains("text-foreground") &&
            /Showing 1–3 of 3 applications/i.test(element.textContent ?? ""),
        ),
      ).toBeInTheDocument();
    });

    it("shows empty state when no applications exist", () => {
      renderTable({ applications: [] });
      expect(screen.getByText("No applications yet")).toBeInTheDocument();
      const viewJobsBtn = screen.getByRole("button", {
        name: "View Active Jobs",
      });
      expect(viewJobsBtn).toBeInTheDocument();
      fireEvent.click(viewJobsBtn);
      expect(mockPush).toHaveBeenCalledWith("/jobs");
    });
  });

  // B.3.2: Sorting (4 tests)
  describe("2. Sorting Behavior", () => {
    it("sorts by candidate name ascending and descending", () => {
      renderTable();
      const table = screen.getByRole("table");
      const candidateHeader = within(table).getByText("Candidate");

      // First click: asc -> Le Van Cuong, Nguyen Van An, Tran Thi Binh
      fireEvent.click(candidateHeader);
      let rows = screen.getAllByRole("row");
      expect(rows[1]).toHaveTextContent("Le Van Cuong");

      // Second click: desc -> Tran Thi Binh, Nguyen Van An, Le Van Cuong
      fireEvent.click(candidateHeader);
      rows = screen.getAllByRole("row");
      expect(rows[1]).toHaveTextContent("Tran Thi Binh");
    });

    it("sorts by email column", () => {
      renderTable();
      const table = screen.getByRole("table");
      const emailHeader = within(table).getByText("Email");
      fireEvent.click(emailHeader); // asc: an.nguyen
      let rows = screen.getAllByRole("row");
      expect(rows[1]).toHaveTextContent("an.nguyen@example.com");

      fireEvent.click(emailHeader); // desc: cuong.le
      rows = screen.getAllByRole("row");
      expect(rows[1]).toHaveTextContent("cuong.le@example.com");
    });

    it("sorts by job title", () => {
      renderTable();
      const table = screen.getByRole("table");
      const jobHeader = within(table).getByText("Job");
      fireEvent.click(jobHeader); // asc: Product Designer (Tran Thi Binh)
      const rows = screen.getAllByRole("row");
      expect(rows[1]).toHaveTextContent("Product Designer");
    });

    it("sorts by applied date default descending", () => {
      renderTable();
      const table = screen.getByRole("table");
      const appliedHeader = within(table).getByRole("button", {
        name: "Applied",
      });
      // Default is desc: app-3 (Jan 15) is first
      let rows = screen.getAllByRole("row");
      expect(rows[1]).toHaveTextContent("Le Van Cuong");

      // Click toggles to asc: app-1 (Jan 10) is first
      fireEvent.click(appliedHeader);
      rows = screen.getAllByRole("row");
      expect(rows[1]).toHaveTextContent("Nguyen Van An");
    });
  });

  // B.3.3: Column Visibility (2 tests)
  describe("3. Column Visibility Dropdown", () => {
    it("opens columns dropdown and allows toggling column visibility", async () => {
      renderTable();
      const columnsBtn = screen.getByRole("button", { name: /columns/i });
      fireEvent.pointerDown(columnsBtn, { button: 0, ctrlKey: false });
      fireEvent.click(columnsBtn);

      expect(await screen.findByText("TOGGLE COLUMNS")).toBeInTheDocument();
      const emailItem = screen.getByRole("menuitemcheckbox", {
        name: "Email",
      });
      expect(emailItem).toHaveAttribute("aria-checked", "true");

      // Toggle email off and dismiss menu before inspecting table
      fireEvent.click(emailItem);
      expect(emailItem).toHaveAttribute("aria-checked", "false");
      fireEvent.keyDown(document, { key: "Escape" });

      const table = screen.getByRole("table");
      expect(within(table).queryByText("Email")).not.toBeInTheDocument();
    });

    it("prevents unchecking locked candidate column", async () => {
      renderTable();
      const columnsBtn = screen.getByRole("button", { name: /columns/i });
      fireEvent.pointerDown(columnsBtn, { button: 0, ctrlKey: false });
      fireEvent.click(columnsBtn);

      const candidateItem = await screen.findByRole("menuitemcheckbox", {
        name: "Candidate",
      });
      expect(candidateItem).toHaveAttribute("aria-disabled", "true");
    });
  });

  // B.3.4: Filters (4 tests)
  describe("4. Filtering & Search", () => {
    it("filters applications by search input text across name and email", async () => {
      renderTable();
      const searchInput = screen.getByPlaceholderText(
        "Search applications by candidate name or email...",
      );
      fireEvent.change(searchInput, { target: { value: "cuong" } });

      await waitFor(() => {
        expect(screen.getByText("Le Van Cuong")).toBeInTheDocument();
        expect(screen.queryByText("Nguyen Van An")).not.toBeInTheDocument();
        expect(screen.queryByText("Tran Thi Binh")).not.toBeInTheDocument();
      });
    });

    it("toggles stage filter in SegmentedTabs", () => {
      renderTable();
      const filterGroup = screen.getByRole("group", {
        name: /filter status tabs/i,
      });
      const appliedTab = within(filterGroup).getByRole("button", {
        name: /^applied/i,
      });
      fireEvent.click(appliedTab);

      // Only Nguyen Van An is in APPLIED stage
      expect(screen.getByText("Nguyen Van An")).toBeInTheDocument();
      expect(screen.queryByText("Tran Thi Binh")).not.toBeInTheDocument();
      expect(screen.queryByText("Le Van Cuong")).not.toBeInTheDocument();
    });

    it("opens filter drawer and filters by job", () => {
      renderTable();
      const filterBtn = screen.getByRole("button", { name: /filter/i });
      fireEvent.click(filterBtn);

      expect(
        screen.getByRole("heading", { name: "Filters" }),
      ).toBeInTheDocument();
      expect(screen.getByText("Filter by job")).toBeInTheDocument();
    });

    it("filters by match score in filter drawer and resets secondary filters", async () => {
      renderTable();
      const filterBtn = screen.getByRole("button", { name: /filter/i });
      fireEvent.click(filterBtn);

      // Select score filter: ≥ 80% (Excellent)
      const scoreTrigger = screen.getByRole("combobox", { name: "Score" });
      fireEvent.click(scoreTrigger);
      const score80Opt = await screen.findByRole("option", {
        name: /≥ 80% \(Excellent\)/i,
      });
      fireEvent.click(score80Opt);

      // Close drawer with Done
      const doneBtn = screen.getByRole("button", { name: "Done" });
      fireEvent.click(doneBtn);

      // Should show active filter chip
      expect(screen.getByText("≥ 80% (Excellent)")).toBeInTheDocument();
      // Le Van Cuong (92) and Nguyen Van An (85) match; Tran Thi Binh (70) excluded
      expect(screen.getByText("Le Van Cuong")).toBeInTheDocument();
      expect(screen.getByText("Nguyen Van An")).toBeInTheDocument();
      expect(screen.queryByText("Tran Thi Binh")).not.toBeInTheDocument();

      // Reset all filters
      const resetBtn = screen.getByRole("button", { name: /reset all/i });
      fireEvent.click(resetBtn);
      expect(screen.getByText("Tran Thi Binh")).toBeInTheDocument();
    });

    it("distinguishes unscored applications from 0 and does not match BELOW_60 when unscored (M-06)", async () => {
      const appsWithUnscored = [
        ...mockApplications,
        {
          id: "app-4",
          jobId: "job-1",
          candidateName: "Unscored Candidate",
          candidateEmail: "unscored@example.com",
          candidatePhone: "+84933333333",
          stage: "APPLIED" as const,
          matchScore: null,
          orderIndex: 3,
          createdAt: "2026-01-16T09:00:00.000Z",
          updatedAt: "2026-01-16T09:00:00.000Z",
        },
        {
          id: "app-5",
          jobId: "job-1",
          candidateName: "Zero Score Candidate",
          candidateEmail: "zero@example.com",
          candidatePhone: "+84944444444",
          stage: "APPLIED" as const,
          matchScore: 0,
          orderIndex: 4,
          createdAt: "2026-01-16T10:00:00.000Z",
          updatedAt: "2026-01-16T10:00:00.000Z",
        },
      ];

      renderTable({ applications: appsWithUnscored });
      const filterBtn = screen.getByRole("button", { name: /filter/i });
      fireEvent.click(filterBtn);

      const scoreTrigger = screen.getByRole("combobox", { name: "Score" });
      fireEvent.click(scoreTrigger);
      const below60Opt = await screen.findByRole("option", {
        name: /< 60% \(Needs Review\)/i,
      });
      fireEvent.click(below60Opt);

      const doneBtn = screen.getByRole("button", { name: "Done" });
      fireEvent.click(doneBtn);

      expect(screen.getByText("Zero Score Candidate")).toBeInTheDocument();
      expect(screen.queryByText("Unscored Candidate")).not.toBeInTheDocument();
    });
  });

  // B.3.5: Drawer (3 tests)
  describe("5. Candidate Quick Drawer", () => {
    it("opens drawer when clicking an application row", () => {
      renderTable();
      const row = screen.getByText("Nguyen Van An");
      fireEvent.click(row);

      const drawer = screen.getByRole("dialog");
      expect(
        within(drawer).getAllByRole("heading", {
          level: 2,
          name: "Nguyen Van An",
        }).length,
      ).toBeGreaterThanOrEqual(1);
      expect(
        within(drawer).getAllByText("+84901234567").length,
      ).toBeGreaterThan(0);
      expect(
        within(drawer).getByText("Application Details"),
      ).toBeInTheDocument();
    });

    it("switches drawer tabs across overview, ai-evaluation, application-form, notes, and documents", () => {
      renderTable();
      fireEvent.click(screen.getByText("Nguyen Van An"));

      // Overview active (tab button + card header both show "AI Evaluation")
      const drawer = screen.getByRole("dialog");
      const aiEvalTab = within(drawer).getByRole("tab", {
        name: "AI Evaluation",
      });
      const appFormTab = within(drawer).getByRole("tab", {
        name: "Application Form",
      });
      const notesTab = within(drawer).getByRole("tab", {
        name: /^Notes(\s*\d+|\s*\(\d+\))?$/i,
      });
      expect(aiEvalTab).toBeInTheDocument();
      expect(appFormTab).toBeInTheDocument();
      expect(notesTab).toHaveTextContent("Notes2");
      expect(
        within(drawer).getByRole("button", { name: "Send Email" }),
      ).toBeInTheDocument();
      expect(within(drawer).getByText("85")).toBeInTheDocument();
      expect(within(drawer).getByText("/100")).toBeInTheDocument();

      // Switch to AI Evaluation tab
      fireEvent.click(aiEvalTab);
      expect(aiEvalTab.className).toContain("border-primary");
      expect(within(drawer).getByText("85")).toBeInTheDocument();

      // Switch to Application Form tab
      fireEvent.click(appFormTab);
      expect(appFormTab.className).toContain("border-primary");
      expect(
        within(drawer).getByText(
          "No cover letter or screening answers were submitted for this application.",
        ),
      ).toBeInTheDocument();

      // Switch to notes tab
      fireEvent.click(notesTab);
      expect(screen.getByPlaceholderText("Type a note...")).toBeInTheDocument();
    });

    it("closes drawer when clicking Close button", () => {
      renderTable();
      fireEvent.click(screen.getByText("Nguyen Van An"));
      const drawer = screen.getByRole("dialog");
      expect(
        within(drawer).getByText("Application Details"),
      ).toBeInTheDocument();

      fireEvent.click(within(drawer).getByRole("button", { name: "Close" }));
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    it("links open full page action directly on desktop", () => {
      renderTable();
      fireEvent.click(screen.getByText("Nguyen Van An"));
      const drawer = screen.getByRole("dialog");
      const links = within(drawer).getAllByRole("link", {
        name: /Open full page/i,
      });
      expect(links[0]).toHaveAttribute("href", "/applications/app-1");
    });
  });

  // B.3.6: Notes (2 tests)
  describe("6. Notes Tab in Drawer", () => {
    it("displays parsed existing candidate notes in overview and notes tabs", () => {
      renderTable();
      fireEvent.click(screen.getByText("Nguyen Van An"));

      // Notes in Overview
      expect(
        screen.getByText("Top candidate from referral"),
      ).toBeInTheDocument();
      expect(screen.getByText("Speaks fluent English")).toBeInTheDocument();
    });

    it("submits a new note and calls addApplicationNoteMutation", async () => {
      renderTable();
      fireEvent.click(screen.getByText("Nguyen Van An"));

      const notesTab = screen.getByRole("tab", {
        name: /^notes(\s*\d+|\s*\(\d+\))?$/i,
      });
      fireEvent.click(notesTab);

      const noteInput = screen.getByPlaceholderText("Type a note...");
      fireEvent.change(noteInput, {
        target: { value: "Completed background check" },
      });

      const addBtn = screen.getByRole("button", { name: "Add note" });
      fireEvent.click(addBtn);

      await waitFor(() => {
        expect(mockAddApplicationNote).toHaveBeenCalledWith({
          applicationId: "app-1",
          content: "Completed background check",
        });
      });
    });
  });

  // B.3.7: Interview Modals (2 tests)
  describe("7. Interviews Management", () => {
    it("displays scheduled interview info and allows canceling interview", async () => {
      renderTable();
      fireEvent.click(screen.getByText("Nguyen Van An"));

      const drawer = screen.getByRole("dialog");
      expect(
        within(drawer).getByText(/Technical Interview/),
      ).toBeInTheDocument();
      expect(within(drawer).getByText("Alice Recruiter")).toBeInTheDocument();

      const cancelBtn = within(drawer).getByRole("button", {
        name: "Delete this interview",
      });
      fireEvent.click(cancelBtn);

      // Confirm in destructive modal
      const cancelInput = screen.getByPlaceholderText(
        'Type exactly "DELETE"...',
      );
      fireEvent.change(cancelInput, { target: { value: "DELETE" } });

      const confirmBtn = screen.getByRole("button", {
        name: "Delete this interview",
      });
      fireEvent.click(confirmBtn);

      await waitFor(() => {
        expect(mockDeleteInterview).toHaveBeenCalledWith("intv-1");
      });
    });

    it("opens Schedule Interview modal from drawer", () => {
      renderTable();
      fireEvent.click(screen.getByText("Nguyen Van An"));

      const scheduleBtns = screen.getAllByRole("button", {
        name: /\+?\s*Schedule interview/i,
      });
      expect(scheduleBtns).toHaveLength(1);
      fireEvent.click(scheduleBtns[0]);

      expect(screen.getByText("Schedule Interview")).toBeInTheDocument();
    });
  });

  // B.3.8: Documents (3 tests)
  describe("8. Documents Section", () => {
    it("displays uploaded candidate resume document", () => {
      renderTable();
      fireEvent.click(screen.getByText("Nguyen Van An"));

      expect(screen.getByText("Nguyen_Van_An_CV.pdf")).toBeInTheDocument();
    });

    it("opens document preview modal on preview click", async () => {
      renderTable();
      fireEvent.click(screen.getByText("Nguyen Van An"));

      const drawer = screen.getByRole("dialog");
      const previewBtn = within(drawer).getByRole("button", {
        name: "Preview",
      });
      fireEvent.click(previewBtn);

      const dialogs = screen.getAllByRole("dialog");
      const previewModal = dialogs[dialogs.length - 1];
      const previewIframe = await within(previewModal).findByTitle(
        "Nguyen_Van_An_CV.pdf",
      );
      expect(previewIframe).toBeInTheDocument();
      expect(previewIframe).toHaveAttribute(
        "src",
        "blob:http://localhost/app-doc-preview",
      );
      expect(previewIframe).not.toHaveAttribute("sandbox");
    });

    it("triggers authenticated file download when clicking download button", async () => {
      renderTable();
      fireEvent.click(screen.getByText("Nguyen Van An"));

      const drawer = screen.getByRole("dialog");
      const downloadBtn = within(drawer).getByRole("button", {
        name: "Download",
      });
      fireEvent.click(downloadBtn);

      await waitFor(() => {
        expect(mockDownloadAuthenticatedFile).toHaveBeenCalled();
      });
    });
  });

  // B.3.9: Delete Application (2 tests)
  describe("9. Delete Application Flow", () => {
    it("opens delete confirmation modal when clicking trash button", () => {
      renderTable();
      const deleteButtons = screen.getAllByTitle("Delete");
      fireEvent.click(deleteButtons[0]);

      expect(
        screen.getByRole("heading", { name: "Delete Application" }),
      ).toBeInTheDocument();
      expect(screen.getAllByText("Le Van Cuong").length).toBeGreaterThan(1);
    });

    it("confirms deletion and calls deleteAppMutation", async () => {
      renderTable();
      // First row is Le Van Cuong (app-3)
      const deleteButtons = screen.getAllByTitle("Delete");
      fireEvent.click(deleteButtons[0]);

      // ConfirmDestructiveModal requires typing the candidate name
      const confirmInput = screen.getByPlaceholderText(
        'Type exactly "Le Van Cuong"...',
      );
      fireEvent.change(confirmInput, { target: { value: "Le Van Cuong" } });

      const confirmDeleteBtn = screen.getByRole("button", {
        name: "Delete Application",
      });
      expect(confirmDeleteBtn).not.toBeDisabled();
      fireEvent.click(confirmDeleteBtn);

      await waitFor(() => {
        expect(mockDeleteApp).toHaveBeenCalledWith("app-3");
      });
    });
  });

  // B.3.10: Stage Transition (2 tests)
  describe("10. Stage Transitions", () => {
    it("updates stage via StageSelector dropdown in drawer and calls updateStageMutation", async () => {
      renderTable();
      fireEvent.click(screen.getByText("Nguyen Van An"));

      const drawer = screen.getByRole("dialog");
      const stageTrigger = within(drawer).getByRole("combobox", {
        name: /move to stage/i,
      });
      fireEvent.click(stageTrigger);
      const screeningOption = await screen.findByRole("option", {
        name: /screening/i,
      });
      fireEvent.click(screeningOption);

      await waitFor(() => {
        expect(mockUpdateStage).toHaveBeenCalledWith({
          id: "app-1",
          stage: "SCREENING",
        });
      });
    });

    it("excludes invalid stage transitions from StageSelector dropdown", async () => {
      renderTable();
      fireEvent.click(screen.getByText("Nguyen Van An"));

      const drawer = screen.getByRole("dialog");
      const stageTrigger = within(drawer).getByRole("combobox", {
        name: /move to stage/i,
      });
      fireEvent.click(stageTrigger);

      // Direct transition from APPLIED -> HIRED is disallowed by recruitment workflow
      expect(
        screen.queryByRole("option", { name: /hired/i }),
      ).not.toBeInTheDocument();
      expect(mockUpdateStage).not.toHaveBeenCalledWith(
        expect.objectContaining({ stage: "HIRED" }),
      );
    });
  });

  // B.3.11: Navigation & Pipelines (2 tests)
  describe("11. Navigation & Pipeline Actions", () => {
    it("calls onViewInPipeline when clicking View in Pipeline button in drawer", () => {
      const mockOnViewInPipeline = vi.fn();
      renderTable({ onViewInPipeline: mockOnViewInPipeline });

      fireEvent.click(screen.getByText("Nguyen Van An"));
      const viewPipelineBtn = screen.getByRole("button", {
        name: "View in pipeline",
      });
      fireEvent.click(viewPipelineBtn);

      expect(mockOnViewInPipeline).toHaveBeenCalledWith("app-1", "APPLIED");
    });

    it("links quick view eye button to application detail page", () => {
      renderTable();
      // First row is Le Van Cuong (app-3)
      const viewLinks = screen.getAllByTitle("View");
      expect(viewLinks[0]).toHaveAttribute("href", "/applications/app-3");
    });
  });

  describe("12. Mobile Card Overflow Menu", () => {
    const originalInnerWidth = window.innerWidth;
    const originalMatchMedia = window.matchMedia;

    afterEach(() => {
      Object.defineProperty(window, "innerWidth", {
        configurable: true,
        writable: true,
        value: originalInnerWidth,
      });
      Object.defineProperty(window, "matchMedia", {
        configurable: true,
        writable: true,
        value: originalMatchMedia,
      });
    });

    it("renders mobile cards with top-right overflow menu without opening drawer", () => {
      Object.defineProperty(window, "innerWidth", {
        configurable: true,
        writable: true,
        value: 375,
      });
      Object.defineProperty(window, "matchMedia", {
        configurable: true,
        writable: true,
        value: vi.fn().mockImplementation((query: string) => ({
          matches: true,
          media: query,
          addEventListener: vi.fn(),
          removeEventListener: vi.fn(),
        })),
      });

      renderTable();

      expect(screen.queryByRole("table")).not.toBeInTheDocument();

      const overflowTrigger = screen.getByRole("button", {
        name: "Actions: Le Van Cuong",
      });
      fireEvent.pointerDown(overflowTrigger, { button: 0, ctrlKey: false });
      fireEvent.click(overflowTrigger);

      // Opening menu must not bubble up to open the CandidateQuickDrawer
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

      expect(screen.getByRole("menuitem", { name: "View" })).toHaveAttribute(
        "href",
        "/applications/app-3",
      );
      expect(
        screen.getByRole("menuitem", { name: "Delete" }),
      ).toBeInTheDocument();
    });

    it("hides the Job column header when fixedJobId is provided", () => {
      renderTable({ fixedJobId: "job-1" });
      const table = screen.getByRole("table");
      expect(within(table).getByText("Candidate")).toBeInTheDocument();
      expect(within(table).queryByText("Job")).not.toBeInTheDocument();
    });

    it("renders custom emptyStateAction and extraActions when provided", () => {
      renderTable({
        applications: [],
        fixedJobId: "job-1",
        extraActions: <button type="button">Batch Score Action</button>,
        emptyStateAction: <button type="button">Copy Apply Link</button>,
      });
      expect(
        screen.getByRole("button", { name: "Batch Score Action" }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: "Copy Apply Link" }),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: "View Active Jobs" }),
      ).not.toBeInTheDocument();
    });
  });
});
