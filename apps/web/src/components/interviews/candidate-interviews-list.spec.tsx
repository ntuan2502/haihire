import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { CandidateInterviewsList } from "./candidate-interviews-list";
import type { ScheduledInterviewInfo } from "@/lib/interviews";

vi.mock("@/context/auth-context", () => ({
  useAuth: () => ({
    user: { id: "user-1", name: "Admin HR", role: "ADMIN" },
    canEdit: true,
  }),
}));

// Mock i18n
vi.mock("@/i18n", () => ({
  useI18n: () => ({
    t: (key: string, params?: Record<string, string | number>) => {
      const translations: Record<string, string> = {
        "applications.noInterviews": "Chưa có lịch phỏng vấn",
        "applications.noInterviewsDesc":
          "Lên lịch phỏng vấn đầu tiên cho ứng viên này.",
        "applications.scheduleInterview": "Lên lịch phỏng vấn",
        "applications.sections.interviews": "Phỏng vấn",
        "applications.aiEvaluation.expandAll": "Mở rộng tất cả",
        "applications.aiEvaluation.collapseAll": "Thu gọn tất cả",
        "interviews.roundsCount": `${params?.count ?? 0} vòng`,
        "interviews.roundBadge": `Vòng ${params?.round ?? 1}`,
        "interviews.types.hrScreening": "HR Sơ loại",
        "interviews.types.technical": "Kỹ thuật",
        "interviews.scorecardAction": "Chấm điểm phỏng vấn",
        "interviews.scorecardTitle": "Đánh giá phỏng vấn",
        "interviews.viewEvaluation": "Xem đánh giá",
        "interviews.viewOnMap": "Xem bản đồ",
        "interviews.recommendations.no": "Từ chối (No)",
        "interviews.cancelThisSchedule": "Xóa lịch này",
        "interviews.cancelInterviewTitle": "Xóa lịch phỏng vấn",
        "interviews.cancelInterviewWarning":
          "Lịch phỏng vấn này sẽ bị xóa khỏi lịch trình và chuyển vào Thùng rác.",
        "common.deleteConfirmWord": "XÓA",
        "common.cancel": "Hủy",
        "common.collapse": "Thu gọn",
        "common.expand": "Mở rộng",
        "common.actions": "Thao tác",
        "interviews.editScheduleBtn": "Chỉnh sửa lịch phỏng vấn",
        "interviews.updateBtn": "Cập nhật",
        "interviews.resendInvitation": "Gửi lại thư mời",
        "interviews.resendInvitationTitle": "Gửi lại thư mời phỏng vấn",
        "interviews.atOffice": "Tại văn phòng",
        "interviews.round": "Vòng",
      };
      return translations[key] || key;
    },
  }),
}));

describe("CandidateInterviewsList Regression & Component Tests", () => {
  const mockInterview: ScheduledInterviewInfo = {
    id: "intv-uuid-12345",
    applicationId: "app-uuid-67890",
    scheduledAt: "2026-09-30T03:00:00.000Z",
    type: "HR_SCREENING",
    format: "OFFICE",
    linkOrLocation: "Phòng họp A",
    interviewer: "Admin HR",
    interviewerId: "user-1",
    round: 1,
    notes: "Kiểm tra kỹ năng giao tiếp",
  };

  it("renders empty state correctly when there are no interviews", () => {
    render(<CandidateInterviewsList application={{ interviews: [] }} />);
    expect(
      screen.getByRole("heading", { name: "Phỏng vấn" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Chưa có lịch phỏng vấn")).toBeInTheDocument();
  });

  it("renders scheduled interview card with correct details", () => {
    render(
      <CandidateInterviewsList
        application={{
          interviews: [
            {
              id: mockInterview.id,
              applicationId: mockInterview.applicationId,
              scheduledAt: mockInterview.scheduledAt,
              type: mockInterview.type,
              format: mockInterview.format,
              linkOrLocation: mockInterview.linkOrLocation,
              interviewer: mockInterview.interviewer,
              round: mockInterview.round,
              notes: mockInterview.notes,
            },
          ],
        }}
      />,
    );

    expect(screen.getByText("Vòng 1 - HR Sơ loại")).toBeInTheDocument();
    expect(screen.getByText("Admin HR")).toBeInTheDocument();
    expect(screen.queryByText("Đã hoàn thành")).not.toBeInTheDocument();
    expect(screen.queryByText("Sắp diễn ra")).not.toBeInTheDocument();
  });

  it("renders recommendation badge with negative rose tone for NO and opens scorecard modal", () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={queryClient}>
        <CandidateInterviewsList
          application={{
            id: "app-uuid-67890",
            stage: "INTERVIEW",
            candidateName: "Nguyen Van A",
            candidateEmail: "vana@example.com",
            interviews: [
              {
                ...mockInterview,
                scheduledAt: "2027-10-25T09:00:00.000Z",
                scorecard: {
                  overallRating: 2,
                  recommendation: "NO",
                },
              },
            ],
          }}
        />
      </QueryClientProvider>,
    );

    expect(screen.queryByText("Sắp diễn ra")).not.toBeInTheDocument();
    const recBadge = screen.getByText("Từ chối (No)");
    expect(recBadge.className).toContain("bg-rose-50");
    expect(recBadge.className).not.toContain("bg-emerald-50");

    fireEvent.click(screen.getByRole("button", { name: "Xem đánh giá" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText("Đánh giá phỏng vấn")).toBeInTheDocument();
  });

  it("REGRESSION TEST: clicking cancel button passes ScheduledInterviewInfo and NEVER a MouseEvent", () => {
    const handleCancel = vi.fn();

    render(
      <CandidateInterviewsList
        application={{
          interviews: [
            {
              id: mockInterview.id,
              applicationId: mockInterview.applicationId,
              scheduledAt: mockInterview.scheduledAt,
              type: mockInterview.type,
              format: mockInterview.format,
              linkOrLocation: mockInterview.linkOrLocation,
              interviewer: mockInterview.interviewer,
              round: mockInterview.round,
            },
          ],
        }}
        onCancelInterview={handleCancel}
      />,
    );

    const cancelButton = screen.getByText("Xóa lịch này");
    expect(cancelButton).toBeInTheDocument();

    act(() => {
      fireEvent.click(cancelButton);
    });

    // Modal is opened, confirmation match text required
    const confirmInput = screen.getByRole("textbox");
    act(() => {
      fireEvent.change(confirmInput, { target: { value: "XÓA" } });
    });
    act(() => {
      fireEvent.submit(confirmInput.closest("form")!);
    });

    // 1. Must be called exactly once
    expect(handleCancel).toHaveBeenCalledTimes(1);

    // 2. The argument passed MUST be the interview object with valid id
    const calledArg = handleCancel.mock.calls[0][0];
    expect(calledArg).toBeDefined();
    expect(typeof calledArg).toBe("object");
    expect(calledArg.id).toBe("intv-uuid-12345");

    // 3. Must NOT be a React SyntheticEvent or MouseEvent (preventing [object Object] in URL)
    expect(calledArg.nativeEvent).toBeUndefined();
    expect(calledArg.preventDefault).toBeUndefined();
    expect(calledArg.stopPropagation).toBeUndefined();
  });

  it("clicking edit schedule invokes onSchedule with the interview object", () => {
    const handleSchedule = vi.fn();

    render(
      <CandidateInterviewsList
        application={{
          interviews: [
            {
              id: mockInterview.id,
              applicationId: mockInterview.applicationId,
              scheduledAt: mockInterview.scheduledAt,
              type: mockInterview.type,
              format: mockInterview.format,
              linkOrLocation: mockInterview.linkOrLocation,
              interviewer: mockInterview.interviewer,
            },
          ],
        }}
        onSchedule={handleSchedule}
      />,
    );

    const editButton = screen.getByText("Chỉnh sửa lịch phỏng vấn");
    fireEvent.click(editButton);

    expect(handleSchedule).toHaveBeenCalledTimes(1);
    expect(handleSchedule).toHaveBeenCalledWith(
      expect.objectContaining({ id: "intv-uuid-12345" }),
    );
  });

  it("keeps confirmation modal open when onCancelInterview rejects", async () => {
    const failingCancel = vi.fn().mockRejectedValueOnce(new Error("API Error"));

    render(
      <CandidateInterviewsList
        application={{
          interviews: [
            {
              id: mockInterview.id,
              applicationId: mockInterview.applicationId,
              scheduledAt: mockInterview.scheduledAt,
              type: mockInterview.type,
              format: mockInterview.format,
              linkOrLocation: mockInterview.linkOrLocation,
              interviewer: mockInterview.interviewer,
            },
          ],
        }}
        onCancelInterview={failingCancel}
      />,
    );

    fireEvent.click(screen.getByText("Xóa lịch này"));

    const confirmInput = screen.getByRole("textbox");
    fireEvent.change(confirmInput, { target: { value: "XÓA" } });

    await act(async () => {
      fireEvent.submit(confirmInput.closest("form")!);
    });

    expect(failingCancel).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("hides Schedule Interview button for OFFER, HIRED, and REJECTED applications, while keeping it for APPLIED/SCREENING/INTERVIEW", () => {
    const { rerender } = render(
      <CandidateInterviewsList
        application={{ stage: "SCREENING", interviews: [] }}
        onSchedule={vi.fn()}
      />,
    );
    expect(
      screen.getByRole("button", { name: "Lên lịch phỏng vấn" }),
    ).toBeInTheDocument();

    for (const blockedStage of ["OFFER", "HIRED", "REJECTED"]) {
      rerender(
        <CandidateInterviewsList
          application={{ stage: blockedStage, interviews: [] }}
          onSchedule={vi.fn()}
        />,
      );
      expect(
        screen.queryByRole("button", { name: "Lên lịch phỏng vấn" }),
      ).not.toBeInTheDocument();
    }
  });

  it("renders quick Resend Invitation button for upcoming interviews with candidate email and opens resend dialog", () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={queryClient}>
        <CandidateInterviewsList
          application={{
            stage: "INTERVIEW",
            candidateName: "Nguyen Van A",
            candidateEmail: "vana@example.com",
            interviews: [
              {
                ...mockInterview,
                scheduledAt: "2027-10-25T09:00:00.000Z",
              },
            ],
          }}
        />
      </QueryClientProvider>,
    );

    const resendBtn = screen.getByRole("button", { name: "Gửi lại thư mời" });
    fireEvent.click(resendBtn);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText("Gửi lại thư mời phỏng vấn")).toBeInTheDocument();
  });

  it("collapses and expands each interview schedule card cleanly", () => {
    render(
      <CandidateInterviewsList
        application={{
          interviews: [
            {
              ...mockInterview,
            },
          ],
        }}
      />,
    );

    expect(screen.getByText("Vòng 1 - HR Sơ loại")).toBeInTheDocument();
    expect(screen.getByText("Admin HR")).toBeInTheDocument();

    const collapseBtn = screen.getByRole("button", {
      name: "Thu gọn: Vòng 1 - HR Sơ loại",
    });
    expect(collapseBtn).toHaveAttribute("aria-expanded", "true");
    fireEvent.click(collapseBtn);

    expect(screen.getByText("Vòng 1 - HR Sơ loại")).toBeInTheDocument();
    expect(screen.queryByText("Admin HR")).not.toBeInTheDocument();
    expect(
      screen.queryByText("Kiểm tra kỹ năng giao tiếp"),
    ).not.toBeInTheDocument();

    const expandBtn = screen.getByRole("button", {
      name: "Mở rộng: Vòng 1 - HR Sơ loại",
    });
    expect(expandBtn).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(expandBtn);

    expect(screen.getByText("Admin HR")).toBeInTheDocument();
  });

  it("groups cancel, edit schedule, resend invitation, and scorecard into the mobile overflow menu while hiding desktop bar on mobile", () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const onSchedule = vi.fn();

    render(
      <QueryClientProvider client={queryClient}>
        <CandidateInterviewsList
          application={{
            id: "app-uuid-67890",
            stage: "INTERVIEW",
            candidateName: "Nguyen Van A",
            candidateEmail: "vana@example.com",
            interviews: [
              {
                ...mockInterview,
                scheduledAt: "2027-10-25T09:00:00.000Z",
              },
            ],
          }}
          onSchedule={onSchedule}
          onCancelInterview={vi.fn()}
        />
      </QueryClientProvider>,
    );

    const desktopEditBtn = screen.getByRole("button", {
      name: "Chỉnh sửa lịch phỏng vấn",
    });
    expect(desktopEditBtn.parentElement).toHaveClass("hidden", "sm:flex");

    const mobileTrigger = screen.getByRole("button", {
      name: "Thao tác: Vòng 1 - HR Sơ loại",
    });
    expect(mobileTrigger).toHaveClass("sm:hidden");

    fireEvent.pointerDown(mobileTrigger, { button: 0, ctrlKey: false });
    fireEvent.click(mobileTrigger);

    expect(
      screen.getByRole("menuitem", { name: "Chấm điểm phỏng vấn" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("menuitem", { name: "Gửi lại thư mời" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("menuitem", { name: "Xóa lịch này" }),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("menuitem", { name: "Chỉnh sửa lịch phỏng vấn" }),
    );
    expect(onSchedule).toHaveBeenCalledWith(
      expect.objectContaining({ id: "intv-uuid-12345" }),
    );

    fireEvent.pointerDown(mobileTrigger, { button: 0, ctrlKey: false });
    fireEvent.click(mobileTrigger);
    fireEvent.click(
      screen.getByRole("menuitem", { name: "Chấm điểm phỏng vấn" }),
    );
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText("Đánh giá phỏng vấn")).toBeInTheDocument();
  });

  it("hides rate action when current user is not assigned interviewer and round has no scorecard", () => {
    render(
      <CandidateInterviewsList
        application={{
          id: "app-uuid-67890",
          stage: "INTERVIEW",
          candidateName: "Nguyen Van A",
          candidateEmail: "vana@example.com",
          interviews: [
            {
              ...mockInterview,
              interviewerId: "someone-else",
              scorecard: null,
            },
          ],
        }}
      />,
    );

    expect(
      screen.queryByRole("button", { name: "Chấm điểm phỏng vấn" }),
    ).not.toBeInTheDocument();
  });

  it("hides edit, resend, and cancel schedule actions once an interview has a scorecard or when stage is HIRED/REJECTED", () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    const { rerender } = render(
      <QueryClientProvider client={queryClient}>
        <CandidateInterviewsList
          application={{
            id: "app-uuid-67890",
            stage: "INTERVIEW",
            candidateName: "Nguyen Van A",
            candidateEmail: "vana@example.com",
            interviews: [
              {
                ...mockInterview,
                scheduledAt: "2027-10-25T09:00:00.000Z",
                scorecard: {
                  overallRating: 4,
                  recommendation: "YES",
                },
              },
            ],
          }}
          onSchedule={vi.fn()}
          onCancelInterview={vi.fn()}
        />
      </QueryClientProvider>,
    );

    expect(
      screen.getByRole("button", { name: "Xem đánh giá" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Chỉnh sửa lịch phỏng vấn" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Gửi lại thư mời" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Xóa lịch này" }),
    ).not.toBeInTheDocument();

    rerender(
      <QueryClientProvider client={queryClient}>
        <CandidateInterviewsList
          application={{
            id: "app-uuid-67890",
            stage: "HIRED",
            candidateName: "Nguyen Van A",
            candidateEmail: "vana@example.com",
            interviews: [
              {
                ...mockInterview,
                scheduledAt: "2027-10-25T09:00:00.000Z",
                scorecard: null,
              },
            ],
          }}
          onSchedule={vi.fn()}
          onCancelInterview={vi.fn()}
        />
      </QueryClientProvider>,
    );

    expect(
      screen.queryByRole("button", { name: "Chỉnh sửa lịch phỏng vấn" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Gửi lại thư mời" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Xóa lịch này" }),
    ).not.toBeInTheDocument();
  });
});
