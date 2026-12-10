import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { InterviewScorecardModal } from "./interview-scorecard-modal";
import type { Application, Job } from "@/types";
import type { ScheduledInterviewInfo } from "@/lib/interviews";
import * as UseHasPermissionModule from "@/hooks/use-has-permission";

const mockSubmitScorecardMutateAsync = vi.fn();

vi.mock("@/context/auth-context", () => ({
  useAuth: () => ({
    user: { id: "user-1", name: "Recruiter Alice" },
  }),
}));

vi.mock("@/hooks/use-queries", () => ({
  useSubmitScorecardMutation: () => ({
    mutateAsync: mockSubmitScorecardMutateAsync,
    isPending: false,
  }),
}));

vi.mock("@/hooks/use-has-permission", () => ({
  useHasPermission: vi.fn().mockReturnValue(true),
}));

vi.mock("@/i18n", () => ({
  useI18n: () => ({
    locale: "vi",
    t: (key: string, params?: Record<string, string | number>) => {
      const dict: Record<string, string> = {
        "interviews.scorecardTitle": "Đánh giá phỏng vấn",
        "interviews.scorecardSubtitle":
          "Ghi nhận nhận xét và điểm số của ứng viên",
        "interviews.hiringRecommendation": "Khuyến nghị tuyển dụng",
        "interviews.recommendations.strongYes": "Tuyển ngay (Strong Yes)",
        "interviews.recommendations.yes": "Tuyển (Yes)",
        "interviews.recommendations.neutral": "Cân nhắc (Neutral)",
        "interviews.recommendations.no": "Từ chối (No)",
        "interviews.detailedFeedback": "Nhận xét chi tiết",
        "interviews.feedbackPlaceholder":
          "Ghi chú về kỹ năng chuyên môn, thái độ...",
        "interviews.saveScorecard": "Lưu đánh giá",
        "common.saving": "Đang lưu...",
        "interviews.scorecardNoPermission":
          "Bạn không có quyền nộp hoặc chỉnh sửa đánh giá phỏng vấn.",
        "interviews.scorecardAssignedOnly":
          "Chỉ người phỏng vấn được phân công mới có quyền chấm điểm và chỉnh sửa phiếu đánh giá này.",
        "interviews.scorecardStageLocked":
          "Hồ sơ đã ở giai đoạn kết thúc, phiếu đánh giá đã được khóa chỉ xem.",
        "interviews.scorecardEditHistory": "Lịch sử chỉnh sửa ({count})",
        "interviews.scorecardEvaluatedBy": "Đánh giá bởi {name}",
        "interviews.scorecardUpdatedAt": "Cập nhật lúc {time}",
        "interviews.scorecardOriginalVersion": "Bản gốc",
        "interviews.scorecardPreviousVersion": "Phiên bản {version}",
        "common.close": "Đóng",
      };
      const base = dict[key] || key;
      if (!params) return base;
      return Object.entries(params).reduce(
        (acc, [paramKey, val]) => acc.replace(`{${paramKey}}`, String(val)),
        base,
      );
    },
  }),
}));

describe("InterviewScorecardModal Component", () => {
  const mockApplication: Application = {
    id: "app-1",
    jobId: "job-1",
    candidateName: "Tran Van Candidate",
    candidateEmail: "candidate@haihire.vn",
    stage: "INTERVIEW",
    orderIndex: 0,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const mockInterview: ScheduledInterviewInfo = {
    id: "int-100",
    applicationId: "app-1",
    scheduledAt: "2026-10-15T03:00:00.000Z",
    type: "TECHNICAL",
    format: "MEET",
    interviewer: "Recruiter Alice",
    interviewerId: "user-1",
  };

  const mockJob: Job = {
    id: "job-1",
    title: "Senior Backend Engineer",
    department: "Engineering",
    status: "PUBLISHED",
    type: "FULL_TIME",
    workplaceType: "REMOTE",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(UseHasPermissionModule.useHasPermission).mockReturnValue(true);
  });

  it("does not render when isOpen is false or missing interview/application", () => {
    const { container } = render(
      <InterviewScorecardModal
        isOpen={false}
        onClose={vi.fn()}
        application={mockApplication}
        interview={mockInterview}
        job={mockJob}
      />,
    );

    expect(screen.queryByText("Đánh giá phỏng vấn")).not.toBeInTheDocument();
    expect(container.firstChild).toBeNull();
  });

  it("renders candidate name, modal title, and recommendation buttons", () => {
    render(
      <InterviewScorecardModal
        isOpen={true}
        onClose={vi.fn()}
        application={mockApplication}
        interview={mockInterview}
        job={mockJob}
      />,
    );

    expect(screen.getByText("Đánh giá phỏng vấn")).toBeInTheDocument();
    expect(
      screen.getAllByText("Tran Van Candidate").length,
    ).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("Tuyển ngay (Strong Yes)")).toBeInTheDocument();
    expect(screen.getByText("Tuyển (Yes)")).toBeInTheDocument();
  });

  it("allows selecting recommendation and filling feedback before saving via submitScorecard", async () => {
    mockSubmitScorecardMutateAsync.mockResolvedValueOnce({ id: "int-100" });
    const handleClose = vi.fn();
    const handleSaved = vi.fn();

    render(
      <InterviewScorecardModal
        isOpen={true}
        onClose={handleClose}
        application={mockApplication}
        interview={mockInterview}
        job={mockJob}
        onSaved={handleSaved}
      />,
    );

    // Select Strong Yes
    const strongYesBtn = screen
      .getByText("Tuyển ngay (Strong Yes)")
      .closest("button");
    if (strongYesBtn) {
      fireEvent.click(strongYesBtn);
    }

    // Type feedback
    const feedbackInput = screen.getByPlaceholderText(
      "Ghi chú về kỹ năng chuyên môn, thái độ...",
    );
    fireEvent.change(feedbackInput, {
      target: {
        value: "Excellent knowledge of TypeScript and distributed systems.",
      },
    });

    // Click Save
    const saveBtn = screen.getByText("Lưu đánh giá").closest("button");
    if (saveBtn) {
      fireEvent.click(saveBtn);
    }

    await waitFor(() => {
      expect(mockSubmitScorecardMutateAsync).toHaveBeenCalledWith({
        id: "int-100",
        scorecard: expect.objectContaining({
          recommendation: "STRONG_YES",
          feedback:
            "Excellent knowledge of TypeScript and distributed systems.",
          evaluatedBy: "Recruiter Alice",
        }),
      });
      expect(handleSaved).toHaveBeenCalledTimes(1);
      expect(handleClose).toHaveBeenCalledTimes(1);
    });
  });

  it("disables save button and displays warning banner when user lacks interview:scorecard_submit permission", () => {
    vi.mocked(UseHasPermissionModule.useHasPermission).mockReturnValue(false);

    render(
      <InterviewScorecardModal
        isOpen={true}
        onClose={vi.fn()}
        application={mockApplication}
        interview={mockInterview}
        job={mockJob}
      />,
    );

    expect(
      screen.getByText(
        "Bạn không có quyền nộp hoặc chỉnh sửa đánh giá phỏng vấn.",
      ),
    ).toBeInTheDocument();

    const saveBtn = screen.getByText("Lưu đánh giá").closest("button");
    expect(saveBtn).toBeDisabled();
  });

  it("forces read-only mode when logged-in user is not the assigned interviewer", () => {
    render(
      <InterviewScorecardModal
        isOpen={true}
        onClose={vi.fn()}
        application={mockApplication}
        interview={{ ...mockInterview, interviewerId: "other-interviewer" }}
        job={mockJob}
      />,
    );

    expect(
      screen.getByText(
        "Chỉ người phỏng vấn được phân công mới có quyền chấm điểm và chỉnh sửa phiếu đánh giá này.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("Lưu đánh giá").closest("button")).toBeDisabled();
  });

  it("forces read-only mode when interview has no assigned interviewerId (no fallback)", () => {
    render(
      <InterviewScorecardModal
        isOpen={true}
        onClose={vi.fn()}
        application={mockApplication}
        interview={{ ...mockInterview, interviewerId: null }}
        job={mockJob}
      />,
    );

    expect(
      screen.getByText(
        "Chỉ người phỏng vấn được phân công mới có quyền chấm điểm và chỉnh sửa phiếu đánh giá này.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("Lưu đánh giá").closest("button")).toBeDisabled();
  });

  it.each(["HIRED", "REJECTED"])(
    "locks scorecard in read-only mode when application stage is %s",
    (terminalStage) => {
      render(
        <InterviewScorecardModal
          isOpen={true}
          onClose={vi.fn()}
          application={{ ...mockApplication, stage: terminalStage }}
          interview={mockInterview}
          job={mockJob}
        />,
      );

      expect(
        screen.getByText(
          "Hồ sơ đã ở giai đoạn kết thúc, phiếu đánh giá đã được khóa chỉ xem.",
        ),
      ).toBeInTheDocument();
      expect(screen.getByText("Lưu đánh giá").closest("button")).toBeDisabled();
    },
  );

  it("renders collapsible scorecard edit history when previous revisions exist", () => {
    render(
      <InterviewScorecardModal
        isOpen={true}
        onClose={vi.fn()}
        application={mockApplication}
        interview={{
          ...mockInterview,
          scorecard: {
            overallRating: 5,
            recommendation: "STRONG_YES",
            feedback: "Updated assessment",
            evaluatedBy: "Recruiter Alice",
            updatedAt: "2026-10-16T08:00:00.000Z",
            editHistory: [
              {
                editedAt: "2026-10-16T08:00:00.000Z",
                editedById: "user-1",
                editedByName: "Recruiter Alice",
                overallRating: 4,
                recommendation: "YES",
                feedback: "Initial assessment",
              },
            ],
          },
        }}
        job={mockJob}
      />,
    );

    expect(
      screen.getByText("Đánh giá bởi Recruiter Alice"),
    ).toBeInTheDocument();
    const toggleBtn = screen.getByRole("button", {
      name: "Lịch sử chỉnh sửa (1)",
    });
    expect(toggleBtn).toHaveAttribute("aria-expanded", "false");

    fireEvent.click(toggleBtn);
    expect(toggleBtn).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Bản gốc")).toBeInTheDocument();
    expect(screen.getByText("4/5")).toBeInTheDocument();
    expect(screen.getByText("Initial assessment")).toBeInTheDocument();
  });
});
