import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  render,
  screen,
  fireEvent,
  waitFor,
  act,
} from "@testing-library/react";
import Link from "next/link";
import { JobWizardEditor } from "./job-wizard-editor";
import type { Job } from "@/types";

const mockPush = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: mockPush,
  }),
}));

const mockCreateMutateAsync = vi.fn();
const mockUpdateMutateAsync = vi.fn();
const mockDeleteMutateAsync = vi.fn();

let mockCreateIsPending = false;
let mockUpdateIsPending = false;
let mockDeleteIsPending = false;

vi.mock("@/hooks/use-queries", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/hooks/use-queries")>();
  return {
    ...actual,
    useCreateJobMutation: () => ({
      mutateAsync: mockCreateMutateAsync,
      isPending: mockCreateIsPending,
    }),
    useUpdateJobMutation: () => ({
      mutateAsync: mockUpdateMutateAsync,
      isPending: mockUpdateIsPending,
    }),
    useDeleteJobMutation: () => ({
      mutateAsync: mockDeleteMutateAsync,
      isPending: mockDeleteIsPending,
    }),
    useAiStatusQuery: () => ({
      data: { configured: true, enabled: true, autoScoreApplications: false },
    }),
    useGenerateScreeningQuestionsMutation: () => ({
      mutateAsync: vi.fn(),
      isPending: false,
    }),
    useGenerateScoringCriteriaMutation: () => ({
      mutateAsync: vi.fn(),
      isPending: false,
    }),
  };
});

vi.mock("@/context/auth-context", () => ({
  useAuth: () => ({
    user: {
      id: "user-test-1",
      email: "recruiter@haihire.com",
      organizationId: "org-test-1",
      organization: {
        id: "org-test-1",
        name: "Acme Corp",
      },
      role: "ADMIN",
    },
    canEdit: true,
  }),
}));

const mockInitialJob: Job = {
  id: "job-101",
  title: "Senior Frontend Engineer",
  department: "Product Engineering",
  location: "Da Nang, Vietnam",
  postalCode: "550000",
  type: "FULL_TIME",
  experienceLevel: "SENIOR_LEVEL",
  workplace: "HYBRID",
  status: "PUBLISHED",
  description:
    "<p>Join our frontend core team building modern ATS web applications.</p><p>React 19, TypeScript, Next.js, Tailwind CSS v4</p>",
  applicationDeadline: "2026-12-31",
  startDate: "2027-01-15",
  openings: 3,
  salaryRange: "USD 2000 - 4000 / month",
  organizationId: "org-test-1",
  createdAt: "2026-02-01T00:00:00.000Z",
  updatedAt: "2026-02-05T00:00:00.000Z",
};

describe("JobWizardEditor Component - Characterization Tests", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCreateIsPending = false;
    mockUpdateIsPending = false;
    mockDeleteIsPending = false;
    localStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  // A.1.1: Rendering
  describe("A.1.1: Rendering", () => {
    it("renders wizard header steps without redundant back link", () => {
      render(<JobWizardEditor mode="create" />);

      // Implemented wizard header steps (1-4)
      expect(screen.getByText("Thông tin vị trí")).toBeInTheDocument();
      expect(screen.getByText("Biểu mẫu ứng tuyển")).toBeInTheDocument();
      expect(screen.getByText("Tiêu chí chấm điểm AI")).toBeInTheDocument();
      expect(screen.getByText("Xuất bản & Phân phối")).toBeInTheDocument();

      // Redundant back link removed (handled by top workspace breadcrumbs)
      expect(screen.queryByText("Tin tuyển dụng")).not.toBeInTheDocument();
    });

    it("displays current step indicator on step 1 with form fields", () => {
      render(<JobWizardEditor mode="create" />);

      // Step 1 Details form labels
      expect(screen.getByText("Chức danh công việc")).toBeInTheDocument();
      expect(screen.getByText("Địa điểm làm việc")).toBeInTheDocument();
      expect(screen.getByText("Mô tả")).toBeInTheDocument();
      expect(screen.getByText("Hình thức làm việc")).toBeInTheDocument();
      expect(screen.getByText("Cấp bậc kinh nghiệm")).toBeInTheDocument();
      expect(screen.getByText("Mô hình làm việc")).toBeInTheDocument();
      expect(
        screen.getByText("Hạn nộp hồ sơ, ngày bắt đầu & số lượng"),
      ).toBeInTheDocument();
    });

    it("shows mobile sticky action bar with action buttons", () => {
      const { container } = render(<JobWizardEditor mode="create" />);

      const mobileBar = container.querySelector(".sm\\:hidden.fixed.bottom-0");
      expect(mobileBar).toBeInTheDocument();
    });
  });

  // A.1.2: Step Navigation
  describe("A.1.2: Step Navigation & Validation Gate", () => {
    it("moves through step 2 to step 4 when continue is clicked with valid required fields", async () => {
      render(<JobWizardEditor mode="create" initialJob={mockInitialJob} />);

      // Step 1 -> Step 2
      fireEvent.click(screen.getAllByRole("button", { name: /Tiếp theo/i })[0]);
      await waitFor(() => {
        expect(screen.getByText("Thông tin cá nhân")).toBeInTheDocument();
      });

      // Step 2 -> Step 3 -> Step 4
      fireEvent.click(screen.getAllByRole("button", { name: /Tiếp theo/i })[0]);
      await waitFor(() => {
        expect(screen.getByText("0 tiêu chí đã cấu hình")).toBeInTheDocument();
      });

      fireEvent.click(screen.getAllByRole("button", { name: /Tiếp theo/i })[0]);
      await waitFor(() => {
        expect(
          screen.getByRole("heading", {
            level: 1,
            name: "Sẵn sàng đăng tuyển?",
          }),
        ).toBeInTheDocument();
      });
    });

    it("shows validation error feedback and stays on step 1 when required fields are empty", () => {
      render(<JobWizardEditor mode="create" />);

      // Try to navigate to step 4 while fields are empty
      const step4Button = screen.getByRole("button", {
        name: /Xuất bản & Phân phối/i,
      });
      fireEvent.click(step4Button);

      // Validation errors become visible
      expect(
        screen.getByText("Vui lòng nhập chức danh công việc."),
      ).toBeInTheDocument();
      expect(
        screen.getByText(/Vui lòng thêm địa điểm\/quốc gia/i),
      ).toBeInTheDocument();
      expect(
        screen.getByText("Vui lòng chọn hình thức làm việc"),
      ).toBeInTheDocument();
      expect(
        screen.getByText("Vui lòng chọn cấp bậc kinh nghiệm"),
      ).toBeInTheDocument();
      expect(
        screen.getByText("Vui lòng chọn mô hình làm việc"),
      ).toBeInTheDocument();
      expect(
        screen.getByText("Vui lòng nhập mô tả công việc."),
      ).toBeInTheDocument();
    });

    it("navigates back to step 1 from step 4 through step 3 and step 2 using back buttons", async () => {
      render(<JobWizardEditor mode="create" initialJob={mockInitialJob} />);

      // Step 1 -> Step 2 -> Step 3 -> Step 4
      fireEvent.click(screen.getAllByRole("button", { name: /Tiếp theo/i })[0]);
      await waitFor(() => {
        expect(screen.getByText("Thông tin cá nhân")).toBeInTheDocument();
      });

      fireEvent.click(screen.getAllByRole("button", { name: /Tiếp theo/i })[0]);
      await waitFor(() => {
        expect(screen.getByText("0 tiêu chí đã cấu hình")).toBeInTheDocument();
      });

      fireEvent.click(screen.getAllByRole("button", { name: /Tiếp theo/i })[0]);
      await waitFor(() => {
        expect(
          screen.getByRole("heading", {
            level: 1,
            name: "Sẵn sàng đăng tuyển?",
          }),
        ).toBeInTheDocument();
      });

      // Step 4 -> Step 3 -> Step 2 -> Step 1
      fireEvent.click(screen.getAllByRole("button", { name: /Quay lại/i })[0]);
      await waitFor(() => {
        expect(screen.getByText("0 tiêu chí đã cấu hình")).toBeInTheDocument();
      });

      fireEvent.click(screen.getAllByRole("button", { name: /Quay lại/i })[0]);
      await waitFor(() => {
        expect(screen.getByText("Thông tin cá nhân")).toBeInTheDocument();
      });

      fireEvent.click(screen.getAllByRole("button", { name: /Quay lại/i })[0]);
      await waitFor(() => {
        expect(screen.getByText("Chức danh công việc")).toBeInTheDocument();
      });
    });

    it("renders Step 3 scoring criteria configuration from header", async () => {
      render(<JobWizardEditor mode="create" initialJob={mockInitialJob} />);

      fireEvent.click(screen.getByText("Tiêu chí chấm điểm AI"));
      await waitFor(() => {
        expect(
          screen.getByRole("button", { name: /Tạo tiêu chí bằng AI/i }),
        ).toBeInTheDocument();
      });
    });
  });

  // A.1.3: Draft Restoration
  describe("A.1.3: Draft Restoration", () => {
    it("restores draft data from localStorage on mount in create mode", async () => {
      const savedDraft = {
        jobTitle: "Draft Cloud Architect",
        location: "Singapore",
        description: "Draft architecture overview",
        requirements: "Legacy requirement section",
        department: "Infrastructure",
        currentStep: 1,
        savedAt: Date.now() - 60000,
      };
      localStorage.setItem(
        "haihire_job_wizard_draft:org-test-1",
        JSON.stringify(savedDraft),
      );

      render(<JobWizardEditor mode="create" />);

      // Restore banner appears
      expect(
        screen.getByText(/Đã khôi phục bản nháp tự động lưu/i),
      ).toBeInTheDocument();
      // Fields are populated from draft (including TipTap merged description)
      expect(
        screen.getByDisplayValue("Draft Cloud Architect"),
      ).toBeInTheDocument();
      expect(screen.getByDisplayValue("Singapore")).toBeInTheDocument();
      await waitFor(() => {
        expect(
          screen.getByText(/Draft architecture overview/i),
        ).toBeInTheDocument();
        expect(
          screen.getByText(/Legacy requirement section/i),
        ).toBeInTheDocument();
      });
    });

    it("clears draft from localStorage and resets form when discard is clicked", () => {
      const savedDraft = {
        jobTitle: "Temporary Title",
        location: "Hanoi",
        description: "Temp description",
        savedAt: Date.now(),
      };
      localStorage.setItem(
        "haihire_job_wizard_draft:org-test-1",
        JSON.stringify(savedDraft),
      );

      render(<JobWizardEditor mode="create" />);

      const discardBtn = screen.getByRole("button", { name: /Xóa bản nháp/i });
      fireEvent.click(discardBtn);

      // LocalStorage draft is removed
      expect(
        localStorage.getItem("haihire_job_wizard_draft:org-test-1"),
      ).toBeNull();
      // Form fields are cleared
      expect(screen.queryByDisplayValue("Temporary Title")).toBeNull();
      // Restore banner is removed
      expect(
        screen.queryByText(/Đã khôi phục bản nháp tự động lưu/i),
      ).toBeNull();
    });

    it("dismisses the draft banner when continue editing is clicked", () => {
      const savedDraft = {
        jobTitle: "Draft Lead",
        location: "Tokyo",
        description: "Draft desc",
        savedAt: Date.now(),
      };
      localStorage.setItem(
        "haihire_job_wizard_draft:org-test-1",
        JSON.stringify(savedDraft),
      );

      render(<JobWizardEditor mode="create" />);

      const continueEditBtn = screen.getByRole("button", {
        name: /Tiếp tục chỉnh sửa/i,
      });
      fireEvent.click(continueEditBtn);

      // Banner is dismissed, but fields remain populated
      expect(
        screen.queryByText(/Đã khôi phục bản nháp tự động lưu/i),
      ).toBeNull();
      expect(screen.getByDisplayValue("Draft Lead")).toBeInTheDocument();
    });
  });

  // A.1.4: Draft Auto-Save
  describe("A.1.4: Draft Auto-Save", () => {
    it("auto-saves modified fields to localStorage after 800ms debounce", () => {
      vi.useFakeTimers();

      render(<JobWizardEditor mode="create" />);

      const titleInput = screen.getByPlaceholderText(/Kỹ sư Frontend/i);
      fireEvent.change(titleInput, {
        target: { value: "Auto-Saved Job Title" },
      });

      // Before 800ms timer
      expect(
        localStorage.getItem("haihire_job_wizard_draft:org-test-1"),
      ).toBeNull();

      // Advance past 800ms debounce
      act(() => {
        vi.advanceTimersByTime(850);
      });

      const storedRaw = localStorage.getItem(
        "haihire_job_wizard_draft:org-test-1",
      );
      expect(storedRaw).not.toBeNull();
      const stored = JSON.parse(storedRaw!);
      expect(stored.jobTitle).toBe("Auto-Saved Job Title");
    });

    it("does not auto-save draft to localStorage when in edit mode", () => {
      vi.useFakeTimers();

      render(<JobWizardEditor mode="edit" initialJob={mockInitialJob} />);

      act(() => {
        vi.advanceTimersByTime(1000);
      });

      expect(
        localStorage.getItem("haihire_job_wizard_draft:org-test-1"),
      ).toBeNull();
    });
  });

  // A.1.5: ATS Preview Modal
  describe("A.1.5: ATS Preview Modal", () => {
    it("opens unified careers preview modal without company chrome when preview button is clicked", () => {
      render(<JobWizardEditor mode="create" initialJob={mockInitialJob} />);

      const previewBtn = screen.getByRole("button", {
        name: "Xem trước tin tuyển dụng",
      });
      fireEvent.click(previewBtn);

      expect(
        screen.getByRole("heading", { name: "Xem trước tin tuyển dụng" }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("heading", { name: "Senior Frontend Engineer" }),
      ).toBeInTheDocument();
      expect(screen.getByText("Da Nang, Vietnam (550000)")).toBeInTheDocument();
      expect(
        screen.getByRole("heading", { name: "Mô tả công việc" }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("heading", { name: "Nộp đơn ứng tuyển" }),
      ).toBeInTheDocument();
      expect(screen.getByText("Thông tin cá nhân")).toBeInTheDocument();
      expect(screen.getByText("Thông tin bổ sung")).toBeInTheDocument();
      expect(
        screen.queryByText("Quy trình tuyển dụng minh bạch"),
      ).not.toBeInTheDocument();

      const previewEmailInput = document.getElementById(
        "preview-career-email",
      ) as HTMLInputElement | null;
      expect(previewEmailInput).not.toBeNull();
      expect(previewEmailInput).toBeDisabled();
    });

    it("shows device preview switcher in the candidate ATS preview modal", () => {
      render(<JobWizardEditor mode="create" initialJob={mockInitialJob} />);

      const previewBtn = screen.getByRole("button", {
        name: "Xem trước tin tuyển dụng",
      });
      fireEvent.click(previewBtn);

      // Desktop, tablet, mobile device switcher buttons
      expect(
        screen.getByRole("button", { name: /^Máy tính$/i }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: /Máy tính bảng/i }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: /Điện thoại/i }),
      ).toBeInTheDocument();
    });
  });

  // A.1.6: Compensation & Salary Configuration
  describe("A.1.6: Compensation & Salary Configuration", () => {
    it("initializes compensation toggles and salary values from initialJob", () => {
      render(<JobWizardEditor mode="create" initialJob={mockInitialJob} />);

      // Salary parsed from "USD 2000 - 4000 / month"
      const minInput = screen.getByDisplayValue("2,000") as HTMLInputElement;
      const maxInput = screen.getByDisplayValue("4,000") as HTMLInputElement;
      expect(minInput).toBeInTheDocument();
      expect(maxInput).toBeInTheDocument();

      // Typing raw digits formats immediately with thousand/million separators
      fireEvent.change(minInput, { target: { value: "25000000" } });
      expect(minInput.value).toBe("25,000,000");
    });

    it("updates salary negotiable state when negotiable toggle is clicked", () => {
      render(<JobWizardEditor mode="create" />);

      // Compensation card is expanded by default in the 2-column Step 1 layout
      const negotiableCheck = screen.getByLabelText(/Mức lương thỏa thuận/i);
      expect(negotiableCheck).toBeInTheDocument();
      fireEvent.click(negotiableCheck);

      expect(negotiableCheck).toBeChecked();
    });
  });

  // A.1.7: Submission (Create & Edit Modes)
  describe("A.1.7: Submission", () => {
    it("calls useCreateJobMutation with status PUBLISHED on step 4 submit in create mode", async () => {
      mockCreateMutateAsync.mockResolvedValueOnce({ id: "job-new-1" });

      render(<JobWizardEditor mode="create" initialJob={mockInitialJob} />);

      // Navigate through step 2 and step 3 to step 4
      fireEvent.click(screen.getAllByRole("button", { name: /Tiếp theo/i })[0]);
      await waitFor(() => {
        expect(screen.getByText("Thông tin cá nhân")).toBeInTheDocument();
      });

      fireEvent.click(screen.getAllByRole("button", { name: /Tiếp theo/i })[0]);
      await waitFor(() => {
        expect(screen.getByText("0 tiêu chí đã cấu hình")).toBeInTheDocument();
      });

      fireEvent.click(screen.getAllByRole("button", { name: /Tiếp theo/i })[0]);
      await waitFor(() => {
        expect(
          screen.getByRole("heading", {
            level: 1,
            name: "Sẵn sàng đăng tuyển?",
          }),
        ).toBeInTheDocument();
      });

      // Click "Đăng tuyển ngay"
      const publishButtons = screen.getAllByRole("button", {
        name: /Đăng tuyển ngay/i,
      });
      fireEvent.click(publishButtons[0]);

      await waitFor(() => {
        expect(mockCreateMutateAsync).toHaveBeenCalledTimes(1);
        expect(mockCreateMutateAsync).toHaveBeenCalledWith(
          expect.objectContaining({
            title: "Senior Frontend Engineer",
            department: "Product Engineering",
            location: "Da Nang, Vietnam",
            status: "PUBLISHED",
            type: "FULL_TIME",
            applicationDeadline: "2026-12-31",
            startDate: "2027-01-15",
            openings: 3,
            organizationId: "org-test-1",
            applicationFormConfig: expect.objectContaining({
              phone: "optional",
              resume: "required",
              coverLetter: "hidden",
              screeningQuestions: [],
            }),
            scoringConfig: {
              criteria: [],
              autoScore: false,
            },
          }),
        );
        expect(mockPush).toHaveBeenCalledWith("/jobs");
      });
    });

    it("calls useCreateJobMutation with status DRAFT when draft mode is selected", async () => {
      mockCreateMutateAsync.mockResolvedValueOnce({ id: "job-new-draft" });

      render(<JobWizardEditor mode="create" initialJob={mockInitialJob} />);

      // Navigate through step 2 and step 3 to step 4
      fireEvent.click(screen.getAllByRole("button", { name: /Tiếp theo/i })[0]);
      await waitFor(() => {
        expect(screen.getByText("Thông tin cá nhân")).toBeInTheDocument();
      });

      fireEvent.click(screen.getAllByRole("button", { name: /Tiếp theo/i })[0]);
      await waitFor(() => {
        expect(screen.getByText("0 tiêu chí đã cấu hình")).toBeInTheDocument();
      });

      fireEvent.click(screen.getAllByRole("button", { name: /Tiếp theo/i })[0]);
      await waitFor(() => {
        expect(
          screen.getByRole("heading", {
            level: 1,
            name: "Sẵn sàng đăng tuyển?",
          }),
        ).toBeInTheDocument();
      });

      // Select Draft radio option
      const draftOption = screen.getByText("Lưu bản nháp");
      fireEvent.click(draftOption);

      // Click "Lưu bản nháp" button
      const saveDraftButtons = screen.getAllByRole("button", {
        name: /Lưu bản nháp/i,
      });
      fireEvent.click(saveDraftButtons[0]);

      await waitFor(() => {
        expect(mockCreateMutateAsync).toHaveBeenCalledWith(
          expect.objectContaining({
            status: "DRAFT",
          }),
        );
      });
    });

    it("calls useUpdateJobMutation when saving changes on step 4 in edit mode", async () => {
      mockUpdateMutateAsync.mockResolvedValueOnce({ id: "job-101" });

      render(<JobWizardEditor mode="edit" initialJob={mockInitialJob} />);

      expect(
        screen.queryByRole("button", { name: /Lưu thay đổi/i }),
      ).not.toBeInTheDocument();

      fireEvent.change(screen.getByDisplayValue("Senior Frontend Engineer"), {
        target: { value: "Staff Frontend Engineer" },
      });

      // Navigate to Step 4 to save
      fireEvent.click(screen.getAllByRole("button", { name: /Tiếp theo/i })[0]);
      await waitFor(() => {
        expect(screen.getByText("Thông tin cá nhân")).toBeInTheDocument();
      });

      fireEvent.click(screen.getAllByRole("button", { name: /Tiếp theo/i })[0]);
      await waitFor(() => {
        expect(screen.getByText("0 tiêu chí đã cấu hình")).toBeInTheDocument();
      });

      fireEvent.click(screen.getAllByRole("button", { name: /Tiếp theo/i })[0]);
      await waitFor(() => {
        expect(
          screen.getAllByRole("button", { name: /Lưu thay đổi/i }).length,
        ).toBeGreaterThan(0);
      });

      const saveBtn = screen.getAllByRole("button", {
        name: /Lưu thay đổi/i,
      })[0];
      expect(saveBtn).toBeEnabled();
      fireEvent.click(saveBtn);

      await waitFor(() => {
        expect(mockUpdateMutateAsync).toHaveBeenCalledTimes(1);
        expect(mockUpdateMutateAsync).toHaveBeenCalledWith({
          id: "job-101",
          data: expect.objectContaining({
            title: "Staff Frontend Engineer",
            department: "Product Engineering",
          }),
        });
      });
    });

    it("BUG-11: preserves unsaved user edits when initialJob refetches with the same id", () => {
      const { rerender } = render(
        <JobWizardEditor mode="edit" initialJob={mockInitialJob} />,
      );

      const titleInput = screen.getByDisplayValue("Senior Frontend Engineer");
      fireEvent.change(titleInput, {
        target: { value: "Unsaved Title Edit" },
      });

      rerender(
        <JobWizardEditor
          mode="edit"
          initialJob={{
            ...mockInitialJob,
            updatedAt: "2026-03-01T00:00:00.000Z",
          }}
        />,
      );

      expect(
        screen.getByDisplayValue("Unsaved Title Edit"),
      ).toBeInTheDocument();
    });
  });

  // A.1.8: Error Handling & Deletion
  describe("A.1.8: Error Handling & Deletion", () => {
    it("displays localized API error or fallback banner when job submission fails (L-06)", async () => {
      mockCreateMutateAsync
        .mockRejectedValueOnce({
          response: {
            status: 400,
            data: { message: "Tên vị trí không hợp lệ" },
          },
        })
        .mockRejectedValueOnce({
          response: { status: 418 },
        });

      render(<JobWizardEditor mode="create" initialJob={mockInitialJob} />);

      // Navigate through step 2 and step 3 to step 4
      fireEvent.click(screen.getAllByRole("button", { name: /Tiếp theo/i })[0]);
      await waitFor(() => {
        expect(screen.getByText("Thông tin cá nhân")).toBeInTheDocument();
      });

      fireEvent.click(screen.getAllByRole("button", { name: /Tiếp theo/i })[0]);
      await waitFor(() => {
        expect(screen.getByText("0 tiêu chí đã cấu hình")).toBeInTheDocument();
      });

      fireEvent.click(screen.getAllByRole("button", { name: /Tiếp theo/i })[0]);
      await waitFor(() => {
        expect(
          screen.getByRole("heading", {
            level: 1,
            name: "Sẵn sàng đăng tuyển?",
          }),
        ).toBeInTheDocument();
      });

      const publishButtons = screen.getAllByRole("button", {
        name: /Đăng tuyển ngay/i,
      });
      fireEvent.click(publishButtons[0]);

      await waitFor(() => {
        expect(screen.getByText("Tên vị trí không hợp lệ")).toBeInTheDocument();
      });

      fireEvent.click(publishButtons[0]);

      await waitFor(() => {
        expect(
          screen.getByText(/Không thể lưu vị trí tuyển dụng/i),
        ).toBeInTheDocument();
      });
    });

    it("opens delete confirmation modal and calls delete mutation in edit mode", async () => {
      mockDeleteMutateAsync.mockResolvedValueOnce(undefined);

      render(<JobWizardEditor mode="edit" initialJob={mockInitialJob} />);

      // Navigate through step 2 and step 3 to step 4
      fireEvent.click(screen.getAllByRole("button", { name: /Tiếp theo/i })[0]);
      await waitFor(() => {
        expect(screen.getByText("Thông tin cá nhân")).toBeInTheDocument();
      });

      fireEvent.click(screen.getAllByRole("button", { name: /Tiếp theo/i })[0]);
      await waitFor(() => {
        expect(screen.getByText("0 tiêu chí đã cấu hình")).toBeInTheDocument();
      });

      fireEvent.click(screen.getAllByRole("button", { name: /Tiếp theo/i })[0]);
      await waitFor(() => {
        expect(screen.getByText("Xóa vị trí")).toBeInTheDocument();
      });

      // Click delete button
      const deleteBtn = screen.getByRole("button", { name: /Xóa vị trí/i });
      fireEvent.click(deleteBtn);

      // Delete confirmation dialog is open
      expect(
        screen.getByText(/Bạn có chắc chắn muốn xóa/i),
      ).toBeInTheDocument();

      // Find confirmation input inside open dialog
      const confirmInput = screen.getByRole("textbox") as HTMLInputElement;
      expect(confirmInput).toBeInTheDocument();
      fireEvent.change(confirmInput, {
        target: { value: "Senior Frontend Engineer" },
      });

      const confirmDeleteBtn = screen.getByRole("button", {
        name: /Đồng ý, Xóa vị trí/i,
      });
      fireEvent.click(confirmDeleteBtn);

      await waitFor(() => {
        expect(mockDeleteMutateAsync).toHaveBeenCalledWith("job-101");
        expect(mockPush).toHaveBeenCalledWith("/jobs");
      });
    });

    it("does not prompt on outside link click when form has no unsaved changes", () => {
      render(
        <div>
          <Link href="/jobs">Outside Jobs Link</Link>
          <JobWizardEditor mode="create" />
        </div>,
      );

      expect(
        screen.queryByRole("button", { name: /^Hủy$/i }),
      ).not.toBeInTheDocument();

      fireEvent.click(screen.getByRole("link", { name: "Outside Jobs Link" }));
      expect(
        screen.queryByText("Hủy thay đổi chưa lưu?"),
      ).not.toBeInTheDocument();
    });

    it("prompts before leaving via outside link when form has unsaved changes", async () => {
      render(
        <div>
          <Link href="/jobs">Outside Jobs Link</Link>
          <JobWizardEditor mode="create" />
        </div>,
      );

      fireEvent.change(
        screen.getByPlaceholderText("VD: Kỹ sư Frontend React"),
        {
          target: { value: "Unsaved Draft Role" },
        },
      );

      fireEvent.click(screen.getByRole("link", { name: "Outside Jobs Link" }));
      expect(screen.getByText("Hủy thay đổi chưa lưu?")).toBeInTheDocument();
      expect(mockPush).not.toHaveBeenCalled();

      // Staying keeps user in the editor
      fireEvent.click(
        screen.getByRole("button", { name: "Tiếp tục chỉnh sửa" }),
      );
      await waitFor(() => {
        expect(
          screen.queryByText("Hủy thay đổi chưa lưu?"),
        ).not.toBeInTheDocument();
      });
      expect(mockPush).not.toHaveBeenCalled();

      // Confirming leave navigates to clicked target
      fireEvent.click(screen.getByRole("link", { name: "Outside Jobs Link" }));
      fireEvent.click(screen.getByRole("button", { name: "Rời khỏi trang" }));
      expect(mockPush).toHaveBeenCalledWith("/jobs");
    });
  });
});
