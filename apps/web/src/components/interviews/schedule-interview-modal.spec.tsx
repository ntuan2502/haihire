import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { combineDateTimeInTimezone } from "@haihire/shared";
import { setActiveLocalization, resetActiveLocalization } from "@/lib/utils";
import { ScheduleInterviewModal } from "./schedule-interview-modal";
import type { Application, Job } from "@/types";
import type { ScheduledInterviewInfo } from "@/lib/interviews";
import type { EmailFlowConfig, EmailTemplate } from "@/lib/email-templates";

let mockCanViewEmail = false;
let mockCanSendEmail = true;
let mockEmailTemplates: EmailTemplate[] = [];
let mockEmailFlows: EmailFlowConfig[] = [];

vi.mock("@/hooks/use-has-permission", () => ({
  useHasPermission: (permission?: string) =>
    permission === "email:view"
      ? mockCanViewEmail
      : permission === "email:send"
        ? mockCanSendEmail
        : true,
}));

afterEach(() => {
  resetActiveLocalization();
});

const mockCreateMutateAsync = vi.fn();
const mockUpdateMutateAsync = vi.fn();
const mockUpdateStageMutateAsync = vi.fn();

vi.mock("@/hooks/use-queries", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/hooks/use-queries")>();
  return {
    ...actual,
    useEmailTemplates: () => ({ data: mockEmailTemplates, isLoading: false }),
    useEmailFlows: () => ({ data: mockEmailFlows, isLoading: false }),
    useCreateInterviewMutation: () => ({
      mutateAsync: mockCreateMutateAsync,
      isPending: false,
    }),
    useUpdateInterviewMutation: () => ({
      mutateAsync: mockUpdateMutateAsync,
      isPending: false,
    }),
    useUpdateStageMutation: () => ({
      mutateAsync: mockUpdateStageMutateAsync,
      isPending: false,
    }),
    useOrgInterviewers: () => ({
      data: [
        {
          id: "mem-1",
          name: "Nguyen Recruiter",
          email: "recruiter@haihire.vn",
        },
        { id: "mem-2", name: "Tran Tech Lead", email: "techlead@haihire.vn" },
      ],
      isLoading: false,
    }),
  };
});

vi.mock("@/i18n", () => ({
  useI18n: () => ({
    t: (key: string) => {
      const dict: Record<string, string> = {
        "interviews.modalTitle": "Lên lịch phỏng vấn",
        "interviews.editScheduleBtn": "Chỉnh sửa lịch phỏng vấn",
        "interviews.modalSubtitle":
          "Thiết lập thời gian và người tham gia phỏng vấn",
        "interviews.confirmSchedule": "Xác nhận lên lịch",
        "interviews.updateSchedule": "Cập nhật lịch phỏng vấn",
        "interviews.errors.selectDate": "Vui lòng chọn ngày phỏng vấn.",
        "interviews.errors.selectTime": "Vui lòng chọn giờ phỏng vấn.",
        "interviews.errors.selectType": "Vui lòng chọn hình thức phỏng vấn.",
        "interviews.errors.selectFormat":
          "Vui lòng chọn phương thức phỏng vấn.",
        "interviews.errors.enterInterviewer":
          "Vui lòng nhập tên người phỏng vấn.",
        "interviews.errors.candidateNotFound": "Không tìm thấy ứng viên.",
        "interviews.errors.saveFailed": "Lưu lịch phỏng vấn thất bại.",
        "pipeline.stages.applied": "Ứng tuyển",
      };
      return dict[key] || key;
    },
  }),
}));

describe("ScheduleInterviewModal Component", () => {
  let queryClient: QueryClient;
  let invalidateSpy: ReturnType<typeof vi.spyOn>;

  const mockJob: Job = {
    id: "job-1",
    title: "Senior Fullstack Engineer",
    department: "Engineering",
    status: "PUBLISHED",
    type: "FULL_TIME",
    workplaceType: "REMOTE",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const mockCandidate: Application = {
    id: "app-1",
    jobId: "job-1",
    candidateName: "Nguyen Van A",
    candidateEmail: "nguyen@example.com",
    stage: "APPLIED",
    orderIndex: 0,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  function renderWithClient(ui: React.ReactElement) {
    return render(
      <QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>,
    );
  }

  beforeEach(() => {
    vi.clearAllMocks();
    mockCanViewEmail = false;
    mockCanSendEmail = true;
    mockEmailTemplates = [];
    mockEmailFlows = [];
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    });
    invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
  });

  it("does not render when isOpen is false", () => {
    renderWithClient(
      <ScheduleInterviewModal
        isOpen={false}
        onClose={vi.fn()}
        jobs={[mockJob]}
        applications={[mockCandidate]}
      />,
    );

    expect(screen.queryByText("Lên lịch phỏng vấn")).not.toBeInTheDocument();
  });

  it("renders modal header and fields when isOpen is true", () => {
    renderWithClient(
      <ScheduleInterviewModal
        isOpen={true}
        onClose={vi.fn()}
        jobs={[mockJob]}
        applications={[mockCandidate]}
        selectedApplicationId="app-1"
        selectedJobId="job-1"
      />,
    );

    expect(screen.getByText("Lên lịch phỏng vấn")).toBeInTheDocument();
    expect(screen.getByText(/Nguyen Van A/)).toBeInTheDocument();
    expect(screen.getByText("Ứng tuyển")).toBeInTheDocument();
    expect(screen.queryByText("APPLIED")).not.toBeInTheDocument();
  });

  it("disables submit when required fields (date, time, type, format, interviewer) are missing", () => {
    renderWithClient(
      <ScheduleInterviewModal
        isOpen={true}
        onClose={vi.fn()}
        jobs={[mockJob]}
        applications={[mockCandidate]}
        selectedApplicationId="app-1"
        selectedJobId="job-1"
      />,
    );

    const cancelBtn = screen.getByRole("button", { name: "common.cancel" });
    const submitBtn = screen.getByRole("button", { name: "Xác nhận lên lịch" });
    expect(submitBtn).toBeDisabled();
    // Cancel appears before Submit inside footer
    expect(
      cancelBtn.compareDocumentPosition(submitBtn) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    fireEvent.submit(submitBtn.closest("form")!);
    expect(mockCreateMutateAsync).not.toHaveBeenCalled();
  });

  it("submits update when editing an existing interview", async () => {
    setActiveLocalization({ timezone: "Asia/Ho_Chi_Minh" });
    mockUpdateMutateAsync.mockResolvedValueOnce({ id: "int-existing" });
    const handleClose = vi.fn();

    const expectedIso = combineDateTimeInTimezone(
      "2026-10-20",
      "15:00",
      "Asia/Ho_Chi_Minh",
    );
    const existingInterview: ScheduledInterviewInfo = {
      id: "int-existing",
      applicationId: "app-1",
      scheduledAt: expectedIso,
      type: "TECHNICAL",
      format: "MEET",
      interviewer: "Tran Tech Lead",
      interviewerId: "mem-2",
    };

    renderWithClient(
      <ScheduleInterviewModal
        isOpen={true}
        onClose={handleClose}
        jobs={[mockJob]}
        applications={[mockCandidate]}
        selectedApplicationId="app-1"
        selectedJobId="job-1"
        editingInterview={existingInterview}
      />,
    );

    expect(screen.getByText("Chỉnh sửa lịch phỏng vấn")).toBeInTheDocument();
    expect(document.getElementById("schedule-interview-date")).toHaveAttribute(
      "required",
    );
    expect(document.getElementById("schedule-interview-date")).toHaveAttribute(
      "aria-required",
      "true",
    );
    expect(document.getElementById("schedule-interview-time")).toHaveAttribute(
      "required",
    );
    expect(document.getElementById("schedule-interview-time")).toHaveAttribute(
      "aria-required",
      "true",
    );
    const updateBtn = screen.getByRole("button", {
      name: "Cập nhật lịch phỏng vấn",
    });
    expect(updateBtn).toBeDisabled();

    fireEvent.change(
      document.getElementById(
        "schedule-interview-notes",
      ) as HTMLTextAreaElement,
      { target: { value: "Focus on system design" } },
    );
    expect(updateBtn).toBeEnabled();
    fireEvent.click(updateBtn);

    await waitFor(() => {
      expect(mockUpdateMutateAsync).toHaveBeenCalledWith({
        id: "int-existing",
        data: expect.objectContaining({
          scheduledAt: "2026-10-20T08:00:00.000Z",
          interviewerId: "mem-2",
          notes: "Focus on system design",
        }),
      });
      expect(handleClose).toHaveBeenCalledTimes(1);
    });
  });

  it("sends empty notes string on edit so clearing an existing interview note is persisted", async () => {
    mockUpdateMutateAsync.mockResolvedValueOnce({ id: "int-clear-note" });
    const handleClose = vi.fn();
    const existingInterview: ScheduledInterviewInfo = {
      id: "int-clear-note",
      applicationId: "app-1",
      scheduledAt: "2026-10-20T08:00:00.000Z",
      type: "TECHNICAL",
      format: "MEET",
      linkOrLocation: "",
      interviewer: "Tran Tech Lead",
      interviewerId: "mem-2",
      notes: "Previous note",
    };

    renderWithClient(
      <ScheduleInterviewModal
        isOpen={true}
        onClose={handleClose}
        jobs={[mockJob]}
        applications={[mockCandidate]}
        selectedApplicationId="app-1"
        selectedJobId="job-1"
        editingInterview={existingInterview}
      />,
    );

    const notesEl = document.getElementById(
      "schedule-interview-notes",
    ) as HTMLTextAreaElement;
    fireEvent.change(notesEl, { target: { value: "   " } });

    const updateBtn = screen.getByRole("button", {
      name: "Cập nhật lịch phỏng vấn",
    });
    fireEvent.click(updateBtn);

    await waitFor(() => {
      expect(mockUpdateMutateAsync).toHaveBeenCalledWith({
        id: "int-clear-note",
        data: expect.objectContaining({
          notes: "",
        }),
      });
    });
  });

  it("decodes and re-encodes scheduledAt in non-local organization timezone (America/New_York)", async () => {
    setActiveLocalization({ timezone: "America/New_York" });
    mockUpdateMutateAsync.mockResolvedValueOnce({ id: "int-ny" });
    const handleClose = vi.fn();

    // 2026-10-20 15:00 EDT (UTC-4) = 19:00:00Z
    const existingInterview: ScheduledInterviewInfo = {
      id: "int-ny",
      applicationId: "app-1",
      scheduledAt: "2026-10-20T19:00:00.000Z",
      type: "TECHNICAL",
      format: "MEET",
      interviewer: "Tran Tech Lead",
      interviewerId: "mem-2",
    };

    renderWithClient(
      <ScheduleInterviewModal
        isOpen={true}
        onClose={handleClose}
        jobs={[mockJob]}
        applications={[mockCandidate]}
        selectedApplicationId="app-1"
        selectedJobId="job-1"
        editingInterview={existingInterview}
      />,
    );

    const updateBtn = screen.getByRole("button", {
      name: "Cập nhật lịch phỏng vấn",
    });
    expect(updateBtn).toBeDisabled();

    fireEvent.change(
      document.getElementById(
        "schedule-interview-notes",
      ) as HTMLTextAreaElement,
      { target: { value: "NY panel review" } },
    );
    expect(updateBtn).toBeEnabled();
    fireEvent.click(updateBtn);

    await waitFor(() => {
      expect(mockUpdateMutateAsync).toHaveBeenCalledWith({
        id: "int-ny",
        data: expect.objectContaining({
          scheduledAt: "2026-10-20T19:00:00.000Z",
          interviewerId: "mem-2",
        }),
      });
      expect(handleClose).toHaveBeenCalledTimes(1);
    });
  });

  it("invalidates queries on error in catch block (e.g. 409 conflict)", async () => {
    setActiveLocalization({ timezone: "Asia/Ho_Chi_Minh" });
    mockUpdateMutateAsync.mockRejectedValueOnce(new Error("Conflict 409"));

    const existingInterview: ScheduledInterviewInfo = {
      id: "int-existing",
      applicationId: "app-1",
      scheduledAt: "2026-10-20T08:00:00.000Z",
      type: "TECHNICAL",
      format: "MEET",
      interviewer: "Tran Tech Lead",
      interviewerId: "mem-2",
    };

    renderWithClient(
      <ScheduleInterviewModal
        isOpen={true}
        onClose={vi.fn()}
        jobs={[mockJob]}
        applications={[mockCandidate]}
        selectedApplicationId="app-1"
        selectedJobId="job-1"
        editingInterview={existingInterview}
      />,
    );

    const updateBtn = screen.getByRole("button", {
      name: "Cập nhật lịch phỏng vấn",
    });
    fireEvent.change(
      document.getElementById(
        "schedule-interview-notes",
      ) as HTMLTextAreaElement,
      { target: { value: "Conflict trigger" } },
    );
    fireEvent.click(updateBtn);

    await waitFor(() => {
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["interviews"] });
      expect(invalidateSpy).toHaveBeenCalledWith({
        queryKey: ["applications"],
      });
    });
  });

  it("allows overriding the INTERVIEW_SCHEDULED email template when scheduling a new interview", async () => {
    setActiveLocalization({ timezone: "Asia/Ho_Chi_Minh" });
    mockCanViewEmail = true;
    mockEmailTemplates = [
      {
        id: "tpl-intv-r1",
        type: "INTERVIEW_INVITATION",
        name: "Phỏng vấn Vòng 1",
        subject: "Invite {{candidate_name}}",
        body: "<p>R1</p>",
        enabled: true,
        isSystem: true,
      },
      {
        id: "tpl-intv-r2",
        type: "INTERVIEW_INVITATION",
        name: "Phỏng vấn Vòng 2",
        subject: "Invite R2 {{candidate_name}}",
        body: "<p>R2</p>",
        enabled: true,
        isSystem: false,
      },
      {
        id: "tpl-reject-other",
        type: "REJECTION",
        name: "Từ chối ứng viên",
        subject: "Rejection {{candidate_name}}",
        body: "<p>Sorry</p>",
        enabled: true,
        isSystem: true,
      },
      {
        id: "tpl-offer-other",
        type: "OFFER",
        name: "Đề nghị nhận việc",
        subject: "Offer {{candidate_name}}",
        body: "<p>Offer</p>",
        enabled: true,
        isSystem: true,
      },
      {
        id: "tpl-custom-other",
        type: "CUSTOM",
        name: "Mẫu tùy chỉnh",
        subject: "Custom {{candidate_name}}",
        body: "<p>Custom</p>",
        enabled: true,
        isSystem: false,
      },
    ];
    mockEmailFlows = [
      {
        id: "flow-intv",
        flowKey: "INTERVIEW_SCHEDULED",
        templateId: "tpl-intv-r1",
        enabled: true,
        template: mockEmailTemplates[0],
      },
    ];
    mockCreateMutateAsync.mockResolvedValueOnce({ id: "int-new" });
    const handleClose = vi.fn();

    renderWithClient(
      <ScheduleInterviewModal
        isOpen={true}
        onClose={handleClose}
        jobs={[mockJob]}
        applications={[mockCandidate]}
        selectedApplicationId="app-1"
        selectedJobId="job-1"
      />,
    );

    const dateInput = document.querySelector(
      'input[type="date"]',
    ) as HTMLInputElement;
    const timeInput = document.querySelector(
      'input[type="time"]',
    ) as HTMLInputElement;
    fireEvent.change(dateInput, { target: { value: "2027-10-25" } });
    fireEvent.change(timeInput, { target: { value: "14:00" } });

    fireEvent.click(
      screen.getByText("interviews.placeholders.selectRoundType"),
    );
    fireEvent.click((await screen.findAllByRole("option"))[0]);

    fireEvent.click(screen.getByText("interviews.placeholders.selectFormat"));
    fireEvent.click((await screen.findAllByRole("option"))[0]);

    fireEvent.click(screen.getByLabelText("interviews.primaryInterviewer"));
    fireEvent.click(
      await screen.findByRole("option", { name: /Tran Tech Lead/ }),
    );

    const inviteSwitch = document.getElementById("sendEmailInviteCheckbox")!;
    expect(inviteSwitch).toBeChecked();

    const templateTrigger = document.getElementById(
      "interview-email-template-select-trigger",
    );
    expect(templateTrigger).toBeTruthy();
    fireEvent.click(templateTrigger!);

    const r2Option = await screen.findByText(/Phỏng vấn Vòng 2/);
    expect(screen.queryByText(/Từ chối ứng viên/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Đề nghị nhận việc/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Mẫu tùy chỉnh/)).not.toBeInTheDocument();
    fireEvent.click(r2Option);

    const submitBtn = screen.getByRole("button", { name: "Xác nhận lên lịch" });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(mockCreateMutateAsync).toHaveBeenCalledWith(
        expect.objectContaining({
          applicationId: "app-1",
          sendInvitationEmail: true,
          templateId: "tpl-intv-r2",
          interviewerId: "mem-2",
        }),
      );
      expect(handleClose).toHaveBeenCalledTimes(1);
    });
  });

  it("defaults invitation email checkbox to unchecked when INTERVIEW_SCHEDULED flow is disabled or unloaded", async () => {
    setActiveLocalization({ timezone: "Asia/Ho_Chi_Minh" });
    mockCanViewEmail = true;
    mockEmailFlows = [
      {
        id: "flow-intv-off",
        organizationId: "org-1",
        flowKey: "INTERVIEW_SCHEDULED",
        templateId: "tpl-intv-r1",
        enabled: false,
        template: null,
      },
    ];
    mockCreateMutateAsync.mockResolvedValueOnce({ id: "int-no-email" });
    const handleClose = vi.fn();

    renderWithClient(
      <ScheduleInterviewModal
        isOpen={true}
        onClose={handleClose}
        jobs={[mockJob]}
        applications={[mockCandidate]}
        selectedApplicationId="app-1"
        selectedJobId="job-1"
      />,
    );

    const inviteSwitch = document.getElementById("sendEmailInviteCheckbox")!;
    expect(inviteSwitch).not.toBeChecked();

    const dateInput = document.querySelector(
      'input[type="date"]',
    ) as HTMLInputElement;
    const timeInput = document.querySelector(
      'input[type="time"]',
    ) as HTMLInputElement;
    fireEvent.change(dateInput, { target: { value: "2027-10-25" } });
    fireEvent.change(timeInput, { target: { value: "14:00" } });

    fireEvent.click(
      screen.getByText("interviews.placeholders.selectRoundType"),
    );
    fireEvent.click((await screen.findAllByRole("option"))[0]);

    fireEvent.click(screen.getByText("interviews.placeholders.selectFormat"));
    fireEvent.click((await screen.findAllByRole("option"))[0]);

    fireEvent.click(screen.getByLabelText("interviews.primaryInterviewer"));
    fireEvent.click(
      await screen.findByRole("option", { name: /Tran Tech Lead/ }),
    );

    fireEvent.click(screen.getByRole("button", { name: "Xác nhận lên lịch" }));

    await waitFor(() => {
      expect(mockCreateMutateAsync).toHaveBeenCalledWith(
        expect.objectContaining({
          applicationId: "app-1",
          sendInvitationEmail: false,
        }),
      );
      const sentPayload = mockCreateMutateAsync.mock.calls[0]?.[0] as {
        templateId?: string;
      };
      expect(sentPayload.templateId).toBeUndefined();
      expect(handleClose).toHaveBeenCalledTimes(1);
    });
  });

  it("renders optional Google Maps URL input for OFFICE format, validates invalid URLs, and submits locationMapUrl", async () => {
    setActiveLocalization({ timezone: "Asia/Ho_Chi_Minh" });
    mockCanViewEmail = false;
    mockCreateMutateAsync.mockResolvedValueOnce({ id: "int-office" });
    const handleClose = vi.fn();

    renderWithClient(
      <ScheduleInterviewModal
        isOpen={true}
        onClose={handleClose}
        jobs={[mockJob]}
        applications={[mockCandidate]}
        selectedApplicationId="app-1"
        selectedJobId="job-1"
      />,
    );

    const dateInput = document.querySelector(
      'input[type="date"]',
    ) as HTMLInputElement;
    const timeInput = document.querySelector(
      'input[type="time"]',
    ) as HTMLInputElement;
    fireEvent.change(dateInput, { target: { value: "2027-10-25" } });
    fireEvent.change(timeInput, { target: { value: "10:00" } });

    fireEvent.click(
      screen.getByText("interviews.placeholders.selectRoundType"),
    );
    fireEvent.click((await screen.findAllByRole("option"))[0]);

    // Map URL input hidden before OFFICE is chosen
    expect(
      document.getElementById("schedule-interview-map-url"),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByText("interviews.placeholders.selectFormat"));
    fireEvent.click(
      await screen.findByRole("option", { name: "interviews.formats.office" }),
    );

    const mapInput = document.getElementById(
      "schedule-interview-map-url",
    ) as HTMLInputElement;
    expect(mapInput).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText("interviews.primaryInterviewer"));
    fireEvent.click(
      await screen.findByRole("option", { name: /Tran Tech Lead/ }),
    );

    // Invalid map URL triggers validation error
    fireEvent.change(mapInput, { target: { value: "not-a-valid-url" } });
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận lên lịch" }));
    expect(
      await screen.findByText("interviews.errors.invalidMapUrl"),
    ).toBeInTheDocument();
    expect(mockCreateMutateAsync).not.toHaveBeenCalled();

    // Valid https:// map URL passes and is forwarded
    const locationInput = document.getElementById(
      "schedule-interview-location",
    ) as HTMLInputElement;
    fireEvent.change(locationInput, {
      target: { value: "Tầng 5, 123 Cầu Giấy" },
    });
    fireEvent.change(mapInput, {
      target: { value: "https://maps.google.com/?q=Cau+Giay" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận lên lịch" }));

    await waitFor(() => {
      expect(mockCreateMutateAsync).toHaveBeenCalledWith(
        expect.objectContaining({
          applicationId: "app-1",
          format: "OFFICE",
          linkOrLocation: "Tầng 5, 123 Cầu Giấy",
          locationMapUrl: "https://maps.google.com/?q=Cau+Giay",
        }),
      );
      expect(handleClose).toHaveBeenCalledTimes(1);
    });
  });

  it("allows resending schedule email in Edit mode (default unchecked, enables submit, passes templateId)", async () => {
    setActiveLocalization({ timezone: "Asia/Ho_Chi_Minh" });
    mockCanViewEmail = true;
    mockEmailTemplates = [
      {
        id: "tpl-intv-r1",
        type: "INTERVIEW_INVITATION",
        name: "Mời phỏng vấn V1",
        subject: "Invite V1",
        body: "<p>V1</p>",
        enabled: true,
        isSystem: true,
      },
      {
        id: "tpl-intv-r2",
        type: "INTERVIEW_INVITATION",
        name: "Thông báo đổi lịch",
        subject: "Reschedule",
        body: "<p>New time</p>",
        enabled: true,
        isSystem: false,
      },
      {
        id: "tpl-offer-other",
        type: "OFFER",
        name: "Mẫu Offer khác",
        subject: "Offer",
        body: "<p>Offer</p>",
        enabled: true,
        isSystem: true,
      },
    ];
    mockEmailFlows = [
      {
        id: "flow-intv",
        flowKey: "INTERVIEW_SCHEDULED",
        templateId: "tpl-intv-r1",
        enabled: true,
        template: mockEmailTemplates[0],
      },
    ];
    mockUpdateMutateAsync.mockResolvedValueOnce({ id: "intv-edit-1" });
    const handleClose = vi.fn();

    const existingInterview: ScheduledInterviewInfo = {
      id: "intv-edit-1",
      applicationId: "app-1",
      scheduledAt: "2026-10-25T07:00:00.000Z",
      type: "TECHNICAL",
      format: "OFFICE",
      linkOrLocation: "Tầng 5",
      locationMapUrl: "https://maps.google.com/?q=Old",
      interviewer: "Tran Tech Lead",
      interviewerId: "mem-2",
      notes: "",
    };

    renderWithClient(
      <ScheduleInterviewModal
        isOpen={true}
        onClose={handleClose}
        jobs={[mockJob]}
        applications={[mockCandidate]}
        selectedApplicationId="app-1"
        selectedJobId="job-1"
        editingInterview={existingInterview}
      />,
    );

    const resendSwitch = document.getElementById("sendEmailInviteCheckbox")!;
    expect(resendSwitch).toBeInTheDocument();
    expect(resendSwitch).not.toBeChecked();
    expect(
      screen.getByText("email.resendInterviewScheduleCheckbox"),
    ).toBeInTheDocument();

    const submitBtn = screen.getByRole("button", {
      name: "Cập nhật lịch phỏng vấn",
    }) as HTMLButtonElement;
    expect(submitBtn.disabled).toBe(true);

    // Toggling resend switch ON enables Update without requiring other field edits
    fireEvent.click(resendSwitch);
    expect(resendSwitch).toBeChecked();
    expect(submitBtn.disabled).toBe(false);

    const templateTrigger = document.getElementById(
      "interview-email-template-select-trigger",
    );
    fireEvent.click(templateTrigger!);
    const rescheduleOption = await screen.findByText(/Thông báo đổi lịch/);
    expect(screen.queryByText(/Mẫu Offer khác/)).not.toBeInTheDocument();
    fireEvent.click(rescheduleOption);

    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(mockUpdateMutateAsync).toHaveBeenCalledWith({
        id: "intv-edit-1",
        data: expect.objectContaining({
          sendInvitationEmail: true,
          templateId: "tpl-intv-r2",
          locationMapUrl: "https://maps.google.com/?q=Old",
        }),
      });
      expect(handleClose).toHaveBeenCalledTimes(1);
    });
  });

  it("rejects scheduling an interview in the past on Create, while allowing notes update on an existing past interview", async () => {
    setActiveLocalization({ timezone: "Asia/Ho_Chi_Minh" });
    mockCreateMutateAsync.mockResolvedValueOnce({ id: "int-future" });

    const { unmount } = renderWithClient(
      <ScheduleInterviewModal
        isOpen={true}
        onClose={vi.fn()}
        jobs={[mockJob]}
        applications={[mockCandidate]}
        selectedApplicationId="app-1"
        selectedJobId="job-1"
      />,
    );

    const dateInput = document.getElementById(
      "schedule-interview-date",
    ) as HTMLInputElement;
    const timeInput = document.getElementById(
      "schedule-interview-time",
    ) as HTMLInputElement;
    fireEvent.change(dateInput, { target: { value: "2020-01-01" } });
    fireEvent.change(timeInput, { target: { value: "09:00" } });

    fireEvent.click(
      screen.getByText("interviews.placeholders.selectRoundType"),
    );
    fireEvent.click((await screen.findAllByRole("option"))[0]);
    fireEvent.click(screen.getByText("interviews.placeholders.selectFormat"));
    fireEvent.click((await screen.findAllByRole("option"))[0]);
    fireEvent.click(screen.getByLabelText("interviews.primaryInterviewer"));
    fireEvent.click(
      await screen.findByRole("option", { name: /Tran Tech Lead/ }),
    );

    fireEvent.click(screen.getByRole("button", { name: "Xác nhận lên lịch" }));

    expect(
      await screen.findByText("interviews.errors.pastDateTime"),
    ).toBeInTheDocument();
    expect(mockCreateMutateAsync).not.toHaveBeenCalled();

    unmount();

    // Editing notes on a past interview without changing scheduledAt succeeds
    mockUpdateMutateAsync.mockResolvedValueOnce({ id: "int-past-1" });
    const handleEditClose = vi.fn();
    renderWithClient(
      <ScheduleInterviewModal
        isOpen={true}
        onClose={handleEditClose}
        jobs={[mockJob]}
        applications={[mockCandidate]}
        selectedApplicationId="app-1"
        selectedJobId="job-1"
        editingInterview={{
          id: "int-past-1",
          applicationId: "app-1",
          scheduledAt: "2025-05-01T08:00:00.000Z",
          type: "TECHNICAL",
          format: "MEET",
          interviewer: "Tran Tech Lead",
          interviewerId: "mem-2",
        }}
      />,
    );

    const notesEl = document.getElementById(
      "schedule-interview-notes",
    ) as HTMLTextAreaElement;
    fireEvent.change(notesEl, { target: { value: "Added internal note" } });
    fireEvent.click(
      screen.getByRole("button", { name: "Cập nhật lịch phỏng vấn" }),
    );

    await waitFor(() => {
      expect(mockUpdateMutateAsync).toHaveBeenCalledTimes(1);
      expect(handleEditClose).toHaveBeenCalledTimes(1);
    });
  });

  it("disables Candidate select until Job is selected and hides OFFER, HIRED, REJECTED applications while keeping custom stages", async () => {
    const candidatesByStage: Application[] = [
      {
        ...mockCandidate,
        id: "app-applied",
        candidateName: "Applied Cand",
        stage: "APPLIED",
      },
      {
        ...mockCandidate,
        id: "app-screen",
        candidateName: "Screening Cand",
        stage: "SCREENING",
      },
      {
        ...mockCandidate,
        id: "app-custom",
        candidateName: "Custom Cand",
        stage: "TECHNICAL_TEST",
      },
      {
        ...mockCandidate,
        id: "app-offer",
        candidateName: "Offer Cand",
        stage: "OFFER",
      },
      {
        ...mockCandidate,
        id: "app-hired",
        candidateName: "Hired Cand",
        stage: "HIRED",
      },
      {
        ...mockCandidate,
        id: "app-rejected",
        candidateName: "Rejected Cand",
        stage: "REJECTED",
      },
    ];

    renderWithClient(
      <ScheduleInterviewModal
        isOpen={true}
        onClose={vi.fn()}
        jobs={[mockJob]}
        applications={candidatesByStage}
      />,
    );

    const candidateTrigger = document.getElementById(
      "schedule-interview-candidate-trigger",
    ) as HTMLButtonElement;
    expect(candidateTrigger).toBeDisabled();

    fireEvent.click(document.getElementById("schedule-interview-job-trigger")!);
    fireEvent.click(await screen.findByText(/Senior Fullstack Engineer/));

    expect(candidateTrigger).not.toBeDisabled();
    fireEvent.click(candidateTrigger);

    expect(await screen.findByText(/Applied Cand/)).toBeInTheDocument();
    expect(screen.getByText(/Screening Cand/)).toBeInTheDocument();
    expect(screen.getByText(/Custom Cand/)).toBeInTheDocument();
    expect(screen.queryByText(/Offer Cand/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Hired Cand/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Rejected Cand/)).not.toBeInTheDocument();
  });
});
