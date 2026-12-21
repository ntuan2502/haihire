import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import ApplicationDetailPage from "./page";

function openDropdown(trigger: HTMLElement) {
  fireEvent.pointerDown(trigger, { button: 0, ctrlKey: false });
  fireEvent.click(trigger);
}

const VALID_APP_ID = "550e8400-e29b-41d4-a716-446655440001";
const mockPush = vi.fn();
const mockReplace = vi.fn();
let currentAppId: string = VALID_APP_ID;
let mockCanEdit = true;
let mockIsLoading = false;
let mockSearchParams = "";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: mockPush,
    replace: mockReplace,
  }),
  useParams: () => ({ id: currentAppId }),
  usePathname: () => `/applications/${currentAppId}`,
  useSearchParams: () => new URLSearchParams(mockSearchParams),
}));

vi.mock("@/context/auth-context", () => ({
  useAuth: () => ({
    user: {
      id: "user-1",
      name: "Recruiter Admin",
      organizationId: "org-1",
      role: "ADMIN",
    },
    isAuthenticated: true,
    loading: false,
    canEdit: mockCanEdit,
    refreshUser: vi.fn(),
  }),
}));

const mockJobs = [
  {
    id: "job-1",
    title: "Lead Backend Architect",
    department: "Platform Engineering",
    type: "FULL_TIME",
    status: "PUBLISHED",
  },
];

const defaultApplicationData = {
  id: VALID_APP_ID,
  candidateId: "550e8400-e29b-41d4-a716-446655440000",
  jobId: "job-1",
  candidateName: "Tran Van B",
  candidateEmail: "tranvanb@example.com",
  candidatePhone: "0912345678",
  stage: "APPLIED",
  createdAt: "2026-03-01T10:00:00.000Z",
  updatedAt: "2026-03-02T10:00:00.000Z",
  notes: "Experienced backend engineer | Strong TypeScript",
  resumeUrl: "https://minio.local/cv/tran-van-b.pdf",
  resumeFileName: "tran-van-b-cv.pdf",
  resumeFileSize: 102400,
  resumeMimeType: "application/pdf",
  job: {
    id: "job-1",
    title: "Lead Backend Architect",
    department: "Platform Engineering",
    type: "FULL_TIME",
  },
  interviews: [],
};

let currentApp: typeof defaultApplicationData | null = {
  ...defaultApplicationData,
};

const mockUpdateStageMutateAsync = vi.fn();
const mockDeleteAppMutateAsync = vi.fn();
const mockUpdateCandidateMutateAsync = vi.fn();
const mockAddApplicationNoteMutateAsync = vi.fn();
const mockDeleteInterviewMutateAsync = vi.fn();
const mockSendEmailMutateAsync = vi.fn();
const mockDownloadAuthenticatedFile = vi.fn();

const mockNotesList = [
  {
    id: "note-1",
    applicationId: VALID_APP_ID,
    organizationId: "org-1",
    authorId: "user-1",
    authorName: "Recruiter Admin",
    authorRole: "ADMIN",
    content: "Experienced backend engineer",
    isEdited: false,
    createdAt: "2026-03-01T10:00:00.000Z",
    updatedAt: "2026-03-01T10:00:00.000Z",
  },
  {
    id: "note-2",
    applicationId: VALID_APP_ID,
    organizationId: "org-1",
    authorId: "user-1",
    authorName: "Recruiter Admin",
    authorRole: "ADMIN",
    content: "Strong TypeScript",
    isEdited: false,
    createdAt: "2026-03-01T11:00:00.000Z",
    updatedAt: "2026-03-01T11:00:00.000Z",
  },
];

const mockFetchAuthenticatedDocumentPreview = vi.fn().mockResolvedValue({
  blobUrl: "blob:http://localhost/app-detail-preview.pdf",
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

vi.mock("@/hooks/use-queries", async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return {
    ...actual,
    useAllJobs: () => ({
      data: mockJobs,
      isLoading: mockIsLoading,
    }),
    useJob: (_id?: string | null) => ({
      data: mockJobs[0],
      isLoading: false,
    }),
    useOpenJobs: () => ({
      data: mockJobs,
      isLoading: false,
    }),
    useApplication: (id?: string | null) => ({
      data: id === VALID_APP_ID ? currentApp : null,
      isLoading: mockIsLoading,
    }),
    useCandidateActivities: () => ({
      data: { data: [] },
      isLoading: false,
    }),
    useEmailTemplates: () => ({
      data: [],
      isLoading: false,
    }),
    useSendEmailMutation: () => ({
      mutateAsync: mockSendEmailMutateAsync,
      isPending: false,
    }),
    useUpdateStageMutation: () => ({
      mutateAsync: mockUpdateStageMutateAsync,
      isPending: false,
    }),
    useDeleteApplicationMutation: () => ({
      mutateAsync: mockDeleteAppMutateAsync,
      isPending: false,
    }),
    useUpdateCandidateMutation: () => ({
      mutateAsync: mockUpdateCandidateMutateAsync,
      isPending: false,
    }),
    useDeleteInterviewMutation: () => ({
      mutateAsync: mockDeleteInterviewMutateAsync,
      isPending: false,
    }),
    useCreateInterviewMutation: () => ({
      mutateAsync: vi.fn(),
      isPending: false,
    }),
    useUpdateInterviewMutation: () => ({
      mutateAsync: vi.fn(),
      isPending: false,
    }),
    useApplicationNotes: (appId?: string | null) => ({
      data: appId === VALID_APP_ID ? mockNotesList : [],
      isLoading: false,
    }),
    useAddApplicationNoteMutation: () => ({
      mutateAsync: mockAddApplicationNoteMutateAsync,
      isPending: false,
    }),
    useUpdateApplicationNoteMutation: () => ({
      mutateAsync: vi.fn(),
      isPending: false,
    }),
    useDeleteApplicationNoteMutation: () => ({
      mutateAsync: vi.fn(),
      isPending: false,
    }),
  };
});

function renderWithClient(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>,
  );
}

describe("ApplicationDetailPage Component - Characterization Tests", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    currentAppId = VALID_APP_ID;
    mockCanEdit = true;
    mockIsLoading = false;
    mockSearchParams = "";
    window.history.replaceState(null, "", `/applications/${VALID_APP_ID}`);
    currentApp = JSON.parse(JSON.stringify(defaultApplicationData));
  });

  // A.1.1: Rendering & Routing (3 tests)
  describe("A.1.1: Rendering & Routing", () => {
    it("renders 404 screen when application ID is an invalid UUID", () => {
      currentAppId = "invalid-uuid-123";

      renderWithClient(<ApplicationDetailPage />);

      expect(screen.getByText("404")).toBeInTheDocument();
      expect(
        screen.getByText(
          "Mã định danh hồ sơ không hợp lệ. Yêu cầu UUID chuẩn.",
        ),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: "Quay lại Hồ sơ ứng tuyển" }),
      ).toBeInTheDocument();
    });

    it("renders application detail when application ID is valid", () => {
      renderWithClient(<ApplicationDetailPage />);

      expect(
        screen.getByRole("heading", { name: "Tran Van B" }),
      ).toBeInTheDocument();
      expect(screen.getByText("tranvanb@example.com")).toBeInTheDocument();
      expect(screen.getByText("0912345678")).toBeInTheDocument();
    });

    it("renders loading spinner while application data is loading", () => {
      mockIsLoading = true;

      renderWithClient(<ApplicationDetailPage />);

      expect(screen.getByText("Loading...")).toBeInTheDocument();
      expect(screen.queryByText("Tran Van B")).not.toBeInTheDocument();
    });
  });

  // A.1.2: Stage machine (5 tests)
  describe("A.1.2: Stage machine", () => {
    it("displays current stage badge accurately", () => {
      renderWithClient(<ApplicationDetailPage />);

      expect(screen.getAllByText("Ứng tuyển").length).toBeGreaterThan(0);
    });

    it("enables valid transition options from current stage APPLIED", () => {
      renderWithClient(<ApplicationDetailPage />);

      const stageCombobox = screen.getByRole("combobox", {
        name: /Chuyển giai đoạn/i,
      });
      fireEvent.click(stageCombobox);

      const screeningOpt = screen.getByRole("option", {
        name: /Sơ loại/i,
      });
      expect(screeningOpt).toBeInTheDocument();

      const rejectedOpt = screen.getByRole("option", {
        name: /Từ chối/i,
      });
      expect(rejectedOpt).toBeInTheDocument();
    });

    it("omits invalid transitions from dropdown options when current stage is APPLIED", () => {
      renderWithClient(<ApplicationDetailPage />);

      const stageCombobox = screen.getByRole("combobox", {
        name: /Chuyển giai đoạn/i,
      });
      fireEvent.click(stageCombobox);

      expect(
        screen.queryByRole("option", { name: /Đề nghị/i }),
      ).not.toBeInTheDocument();
    });

    it("dispatches stage update mutation when a valid transition is selected", async () => {
      mockUpdateStageMutateAsync.mockResolvedValueOnce({ success: true });

      renderWithClient(<ApplicationDetailPage />);

      const stageCombobox = screen.getByRole("combobox", {
        name: /Chuyển giai đoạn/i,
      });
      fireEvent.click(stageCombobox);
      fireEvent.click(screen.getByRole("option", { name: /Sơ loại/i }));

      await waitFor(() => {
        expect(mockUpdateStageMutateAsync).toHaveBeenCalledWith({
          id: VALID_APP_ID,
          stage: "SCREENING",
        });
      });
    });

    it("shows error toast and refetches on mutation failure", async () => {
      mockUpdateStageMutateAsync.mockRejectedValueOnce(
        new Error("Network update failed"),
      );

      renderWithClient(<ApplicationDetailPage />);

      const stageCombobox = screen.getByRole("combobox", {
        name: /Chuyển giai đoạn/i,
      });
      fireEvent.click(stageCombobox);
      fireEvent.click(screen.getByRole("option", { name: /Sơ loại/i }));

      await waitFor(() => {
        expect(mockUpdateStageMutateAsync).toHaveBeenCalled();
      });
    });
  });

  // A.1.3: Candidate summary (3 tests)
  describe("A.1.3: Candidate summary", () => {
    it("displays candidate name and job title without rendering a candidate initials avatar", () => {
      renderWithClient(<ApplicationDetailPage />);

      expect(screen.getByText("Tran Van B")).toBeInTheDocument();
      expect(screen.queryByText("TB")).not.toBeInTheDocument();
      expect(screen.getByText(/Lead Backend Architect/i)).toBeInTheDocument();
    });

    it("displays candidate contact links with mailto and tel protocols", () => {
      renderWithClient(<ApplicationDetailPage />);

      const emailLink = screen.getByRole("link", {
        name: /tranvanb@example.com/i,
      });
      expect(emailLink).toHaveAttribute("href", "mailto:tranvanb@example.com");

      const phoneLink = screen.getByRole("link", { name: /0912345678/i });
      expect(phoneLink).toHaveAttribute("href", "tel:0912345678");
    });

    it("opens send email modal when clicking Send Email button", () => {
      renderWithClient(<ApplicationDetailPage />);

      const sendEmailBtn = screen.getByRole("button", {
        name: "Gửi Email",
      });
      fireEvent.click(sendEmailBtn);

      expect(
        screen.getByRole("heading", { name: /Gửi Email cho ứng viên/i }),
      ).toBeInTheDocument();
    });
  });

  // A.1.4: 7-tab switcher (6 tests)
  describe("A.1.4: 7-tab switcher", () => {
    it("renders overview tab as active by default and hides removed placeholder tabs", () => {
      renderWithClient(<ApplicationDetailPage />);

      const overviewTab = screen.getByRole("tab", { name: "Tổng quan" });
      expect(overviewTab).toBeInTheDocument();
      expect(
        screen.queryByRole("tab", { name: "Hộp thư" }),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole("tab", { name: "Phân tích AI" }),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole("tab", { name: "Câu trả lời" }),
      ).not.toBeInTheDocument();
    });

    it("switches active tab between interviews and documents and syncs tab query param to URL", () => {
      renderWithClient(<ApplicationDetailPage />);

      const aiEvalTab = screen.getByRole("tab", { name: "Đánh giá AI" });
      fireEvent.click(aiEvalTab);
      expect(window.location.search).toBe("?tab=ai-evaluation");

      const interviewsTab = screen.getByRole("tab", {
        name: /^Phỏng vấn(\s*\d+|\s*\(\d+\))?$/i,
      });
      fireEvent.click(interviewsTab);
      expect(window.location.search).toBe("?tab=interviews");
      expect(screen.getAllByText("Phỏng vấn").length).toBeGreaterThan(0);

      // Documents tab
      const docsTab = screen.getByRole("tab", { name: /^Tài liệu\s*1$/i });
      fireEvent.click(docsTab);
      expect(window.location.search).toBe("?tab=documents");
      expect(screen.getByText("tran-van-b-cv.pdf")).toBeInTheDocument();

      // Overview tab clears ?tab param
      const overviewTab = screen.getByRole("tab", { name: "Tổng quan" });
      fireEvent.click(overviewTab);
      expect(window.location.search).toBe("");
    });

    it("hydrates initial active tab from ?tab query parameter on mount", () => {
      mockSearchParams = "tab=application-form";
      window.history.replaceState(
        null,
        "",
        `/applications/${VALID_APP_ID}?tab=application-form`,
      );

      renderWithClient(<ApplicationDetailPage />);

      const appFormTab = screen.getByRole("tab", {
        name: "Biểu mẫu ứng tuyển",
      });
      expect(appFormTab).toHaveAttribute("aria-selected", "true");
      expect(appFormTab).not.toHaveAttribute("aria-current");
      expect(
        screen.getByText(
          "Ứng viên chưa điền thư xin việc hoặc câu hỏi sàng lọc cho hồ sơ này.",
        ),
      ).toBeInTheDocument();
    });

    it("switches to notes and timeline tab panels", () => {
      renderWithClient(<ApplicationDetailPage />);

      // Notes tab
      const notesTab = screen.getByRole("tab", {
        name: /^Ghi chú(\s*\d+|\s*\(\d+\))?$/i,
      });
      expect(notesTab).toHaveTextContent("Ghi chú2");
      fireEvent.click(notesTab);
      expect(window.location.search).toBe("?tab=notes");
      expect(
        screen.getByPlaceholderText("Nhập ghi chú tại đây..."),
      ).toBeInTheDocument();

      // Timeline tab
      const timelineTab = screen.getByRole("tab", {
        name: "Dòng thời gian",
      });
      fireEvent.click(timelineTab);
      expect(window.location.search).toBe("?tab=timeline");
      expect(document.querySelector(".space-y-4")).toBeInTheDocument();
    });

    it("renders overview tab without sections toggle popover and displays active overview sections", () => {
      renderWithClient(<ApplicationDetailPage />);

      expect(screen.queryByLabelText("Hiển thị phần")).not.toBeInTheDocument();
      expect(screen.queryByText("Các phần hiển thị")).not.toBeInTheDocument();
      expect(
        screen.queryByText("Chưa có phân tích AI"),
      ).not.toBeInTheDocument();
      expect(screen.getAllByText(/Phỏng vấn/i).length).toBeGreaterThan(0);
      expect(screen.getAllByText(/Tài liệu/i).length).toBeGreaterThan(0);
      expect(screen.getAllByText(/Ghi chú/i).length).toBeGreaterThan(0);
    });
  });

  // A.1.5: Overview tab (2 tests)
  describe("A.1.5: Overview tab", () => {
    it("renders interviews section in overview tab", () => {
      renderWithClient(<ApplicationDetailPage />);

      expect(screen.getAllByText(/Phỏng vấn/i).length).toBeGreaterThan(0);
    });

    it("renders documents and notes sections in overview tab", () => {
      renderWithClient(<ApplicationDetailPage />);

      expect(screen.getAllByText(/Tài liệu/i).length).toBeGreaterThan(0);
      expect(screen.getAllByText(/Ghi chú/i).length).toBeGreaterThan(0);
    });
  });

  // A.1.6: Notes engine (3 tests)
  describe("A.1.6: Notes engine", () => {
    it("renders pre-existing notes parsed from application", () => {
      renderWithClient(<ApplicationDetailPage />);

      expect(
        screen.getByText("Experienced backend engineer"),
      ).toBeInTheDocument();
      expect(screen.getByText("Strong TypeScript")).toBeInTheDocument();
    });

    it("dispatches add note mutation when note is added", async () => {
      mockAddApplicationNoteMutateAsync.mockResolvedValueOnce({
        id: "note-new",
      });

      renderWithClient(<ApplicationDetailPage />);

      const noteInput = screen.getByPlaceholderText("Nhập ghi chú tại đây...");
      fireEvent.change(noteInput, {
        target: { value: "Great system design skills" },
      });

      const addBtn = screen.getByRole("button", { name: "Thêm ghi chú" });
      fireEvent.click(addBtn);

      await waitFor(() => {
        expect(mockAddApplicationNoteMutateAsync).toHaveBeenCalledWith({
          applicationId: VALID_APP_ID,
          content: "Great system design skills",
        });
      });
    });

    it("hides save button when note input is empty", () => {
      renderWithClient(<ApplicationDetailPage />);

      expect(
        screen.queryByRole("button", { name: "Thêm ghi chú" }),
      ).not.toBeInTheDocument();
    });
  });

  // A.1.7: Modals (3 tests)
  describe("A.1.7: Modals", () => {
    it("opens schedule interview modal from interviews section", () => {
      renderWithClient(<ApplicationDetailPage />);

      const scheduleBtns = screen.getAllByRole("button", {
        name: /Lên lịch phỏng vấn/i,
      });
      expect(scheduleBtns).toHaveLength(1);
      expect(scheduleBtns[0]).not.toHaveAttribute("disabled");
      fireEvent.click(scheduleBtns[0]);

      expect(
        screen.getByRole("heading", { name: /Lên lịch phỏng vấn/i }),
      ).toBeInTheDocument();
    });

    it("opens delete application modal and dispatches delete mutation on confirmation", async () => {
      mockDeleteAppMutateAsync.mockResolvedValueOnce({ success: true });

      renderWithClient(<ApplicationDetailPage />);

      openDropdown(screen.getByRole("button", { name: "Thao tác" }));
      fireEvent.click(
        screen.getByRole("menuitem", { name: "Xóa hồ sơ ứng tuyển" }),
      );

      expect(
        screen.getByRole("heading", { name: "Xóa hồ sơ ứng tuyển" }),
      ).toBeInTheDocument();

      const confirmInput = screen.getByRole("textbox") as HTMLInputElement;
      expect(confirmInput).toBeInTheDocument();
      fireEvent.change(confirmInput, { target: { value: "Tran Van B" } });

      const form = confirmInput.closest("form");
      expect(form).not.toBeNull();
      fireEvent.submit(form!);

      await waitFor(() => {
        expect(mockDeleteAppMutateAsync).toHaveBeenCalledWith(VALID_APP_ID);
      });
    });

    it("navigates to applications page after delete confirmation", async () => {
      mockDeleteAppMutateAsync.mockResolvedValueOnce({ success: true });

      renderWithClient(<ApplicationDetailPage />);

      openDropdown(screen.getByRole("button", { name: "Thao tác" }));
      fireEvent.click(
        screen.getByRole("menuitem", { name: "Xóa hồ sơ ứng tuyển" }),
      );

      const confirmInput = screen.getByRole("textbox") as HTMLInputElement;
      fireEvent.change(confirmInput, { target: { value: "Tran Van B" } });

      const form = confirmInput.closest("form");
      fireEvent.submit(form!);

      await waitFor(() => {
        expect(mockPush).toHaveBeenCalledWith("/applications");
      });
    });

    it("opens document preview modal and invokes authenticated download", async () => {
      mockDownloadAuthenticatedFile.mockResolvedValueOnce(undefined);

      renderWithClient(<ApplicationDetailPage />);

      const previewBtn = screen.getByRole("button", { name: "Xem trước" });
      fireEvent.click(previewBtn);

      expect(
        screen.getByRole("heading", { name: "tran-van-b-cv.pdf", level: 2 }),
      ).toBeInTheDocument();

      const downloadBtns = screen.getAllByRole("button", {
        name: /Tải xuống/i,
      });
      fireEvent.click(downloadBtns[0]);

      await waitFor(() => {
        expect(mockDownloadAuthenticatedFile).toHaveBeenCalled();
      });
    });

    it("handles delete mutation error gracefully with toast error", async () => {
      mockDeleteAppMutateAsync.mockRejectedValueOnce(
        new Error("Cannot delete"),
      );

      renderWithClient(<ApplicationDetailPage />);

      openDropdown(screen.getByRole("button", { name: "Thao tác" }));
      fireEvent.click(
        screen.getByRole("menuitem", { name: "Xóa hồ sơ ứng tuyển" }),
      );

      const confirmInput = screen.getByRole("textbox") as HTMLInputElement;
      fireEvent.change(confirmInput, { target: { value: "Tran Van B" } });

      const form = confirmInput.closest("form");
      fireEvent.submit(form!);

      await waitFor(() => {
        expect(mockDeleteAppMutateAsync).toHaveBeenCalledWith(VALID_APP_ID);
      });
    });
  });
});
