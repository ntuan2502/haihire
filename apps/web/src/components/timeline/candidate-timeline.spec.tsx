import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import type { ActivityEvent } from "@/lib/email-templates";
import { CandidateTimeline } from "./candidate-timeline";

let mockRemoteEvents: ActivityEvent[] = [];

vi.mock("@/hooks/use-queries", () => ({
  useApplicationActivities: () => ({
    data: { data: mockRemoteEvents },
    isLoading: false,
  }),
  useCandidateActivities: () => ({
    data: { data: mockRemoteEvents },
    isLoading: false,
  }),
}));

vi.mock("@/components/providers", () => ({
  useLocalization: () => ({
    isConfigured: true,
    localization: {
      defaultLanguage: "vi",
      timezone: "Asia/Ho_Chi_Minh",
      dateFormat: "DD/MM/YYYY",
      timeFormat: "24h",
    },
  }),
}));

describe("CandidateTimeline", () => {
  beforeEach(() => {
    mockRemoteEvents = [];
  });

  it("candidate scope renders only candidate lifecycle & application boundary events with localized fields and candidate filters", () => {
    mockRemoteEvents = [
      {
        id: "ev-created",
        type: "NOTE_ADDED",
        title: "Candidate Profile Created",
        description: "Profile created",
        timestamp: "01/12/2026",
        actorName: "Alice",
        metadata: {
          action: "CANDIDATE_CREATED",
          subType: "CANDIDATE_CREATED",
          candidateName: "Nguyen Van A",
        },
      },
      {
        id: "ev-updated",
        type: "NOTE_ADDED",
        title: "Candidate Profile Updated",
        description: "Updated",
        timestamp: "02/12/2026",
        actorName: "Alice",
        metadata: {
          action: "CANDIDATE_UPDATED",
          subType: "CANDIDATE_UPDATED",
          changedFields: ["phone", "gender"],
        },
      },
      {
        id: "ev-doc-up",
        type: "NOTE_ADDED",
        title: "Document Uploaded",
        description: "Uploaded",
        timestamp: "03/12/2026",
        actorName: "Alice",
        metadata: {
          action: "CANDIDATE_DOCUMENT_UPLOADED",
          subType: "CANDIDATE_DOCUMENT_UPLOADED",
          fileName: "Nguyen_Van_A_CV.pdf",
        },
      },
      {
        id: "ev-doc-del",
        type: "NOTE_ADDED",
        title: "Document Deleted",
        description: "Deleted",
        timestamp: "04/12/2026",
        actorName: "Admin",
        metadata: {
          action: "CANDIDATE_DOCUMENT_DELETED",
          subType: "CANDIDATE_DOCUMENT_DELETED",
          fileName: "Old_CV.pdf",
        },
      },
      {
        id: "ev-applied",
        type: "APPLIED",
        title: "Application Submitted",
        description: "Applied",
        timestamp: "05/12/2026",
        actorName: "Alice",
        metadata: { jobTitle: "Frontend Engineer" },
      },
      {
        id: "ev-app-del",
        type: "NOTE_ADDED",
        title: "Application Removed",
        description: "Removed app",
        timestamp: "06/12/2026",
        actorName: "Admin",
        metadata: {
          action: "APPLICATION_DELETED",
          jobTitle: "Backend Engineer",
        },
      },
      {
        id: "ev-cand-restored",
        type: "NOTE_ADDED",
        title: "Candidate Restored",
        description: "Restored candidate",
        timestamp: "06/12/2026",
        actorName: "Bob",
        metadata: {
          action: "CANDIDATE_RESTORED",
          candidateName: "Nguyen Van A",
        },
      },
      {
        id: "ev-app-restored",
        type: "NOTE_ADDED",
        title: "Application Restored",
        description: "Restored app",
        timestamp: "06/12/2026",
        actorName: "Alice",
        metadata: {
          action: "APPLICATION_RESTORED",
          jobTitle: "Backend Engineer",
        },
      },
      // Should all be excluded from candidate scope
      {
        id: "ev-stage",
        type: "STAGE_CHANGED",
        title: "Stage Changed",
        description: "Moved to interview",
        timestamp: "07/12/2026",
        actorName: "Alice",
        metadata: { fromStage: "APPLIED", toStage: "INTERVIEW" },
      },
      {
        id: "ev-email",
        type: "EMAIL_SENT",
        applicationId: "app-1",
        title: "Email Sent",
        description: "Sent interview email",
        timestamp: "08/12/2026",
        actorName: "Alice",
      } as ActivityEvent,
      {
        id: "ev-pii",
        type: "NOTE_ADDED",
        title: "Profile Accessed",
        description: "Viewed PII profile",
        timestamp: "09/12/2026",
        actorName: "Recruiter",
        metadata: { action: "VIEW_PROFILE", accessType: "PII_READ" },
      },
    ];

    render(
      <CandidateTimeline candidateId="cand-1" candidateName="Nguyen Van A" />,
    );

    expect(
      screen.getByRole("heading", { name: "Dòng thời gian" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Tất cả\s*8/ }),
    ).toBeInTheDocument();
    expect(screen.getByText("Đã tạo hồ sơ ứng viên")).toBeInTheDocument();
    expect(
      screen.getByText("Đã cập nhật thông tin ứng viên"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Đã cập nhật: Số điện thoại, Giới tính."),
    ).toBeInTheDocument();
    expect(screen.getByText("Đã tải lên tài liệu")).toBeInTheDocument();
    expect(screen.getByText("Đã xóa tài liệu")).toBeInTheDocument();
    expect(screen.getByText("Đã nộp đơn ứng tuyển")).toBeInTheDocument();
    expect(screen.getByText("Đã xóa hồ sơ ứng tuyển")).toBeInTheDocument();
    expect(screen.getByText("Đã khôi phục hồ sơ ứng viên")).toBeInTheDocument();
    expect(
      screen.getByText("Đã khôi phục hồ sơ ứng tuyển"),
    ).toBeInTheDocument();

    expect(
      screen.queryByText("Chuyển giai đoạn: Phỏng vấn"),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("Đã gửi email")).not.toBeInTheDocument();
    expect(screen.queryByText("Viewed PII profile")).not.toBeInTheDocument();

    // Candidate scope filter chips carry event counts directly
    const profileChip = screen.getByRole("button", { name: /Hồ sơ\s*3/ });
    const docsChip = screen.getByRole("button", { name: /Tài liệu\s*2/ });
    const appsChip = screen.getByRole("button", { name: /Ứng tuyển\s*3/ });
    expect(profileChip).toBeInTheDocument();
    expect(docsChip).toBeInTheDocument();
    expect(appsChip).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Phỏng vấn/ }),
    ).not.toBeInTheDocument();

    fireEvent.click(profileChip);
    expect(screen.queryByText("Đã tải lên tài liệu")).not.toBeInTheDocument();

    fireEvent.click(docsChip);
    expect(screen.getByText("Đã tải lên tài liệu")).toBeInTheDocument();

    fireEvent.click(appsChip);
    expect(screen.getByText("Đã xóa hồ sơ ứng tuyển")).toBeInTheDocument();
    expect(
      screen.getByText("Đã khôi phục hồ sơ ứng tuyển"),
    ).toBeInTheDocument();
  });

  it("application scope filters out noisy logs, hides email body button, colors stages dynamically, and shows HH:mm:ss", () => {
    mockRemoteEvents = [
      {
        id: "ev-stage",
        type: "STAGE_CHANGED",
        title: "Stage Changed",
        description: "Moved to interview",
        timestamp: "",
        createdAt: "2026-12-10T06:37:45.000Z",
        actorName: "HR Lead",
        metadata: { fromStage: "APPLIED", toStage: "INTERVIEW" },
      } as ActivityEvent,
      {
        id: "ev-hired",
        type: "STAGE_CHANGED",
        title: "Stage Changed",
        description: "Hired",
        timestamp: "2026-12-10T08:05:09.000Z",
        actorName: "HR Lead",
        metadata: { fromStage: "OFFER", toStage: "HIRED" },
      },
      {
        id: "ev-email",
        type: "EMAIL_SENT",
        title: "Email Sent",
        description: "Sent invite",
        timestamp: "05/12/2026",
        actorName: "Alice",
        metadata: {
          subject: "Interview Invitation",
          recipientName: "Nguyen Van A",
          recipientEmail: "a@example.com",
        },
      },
      {
        id: "ev-note",
        type: "NOTE_ADDED",
        title: "Note Added",
        description: "Plain note",
        timestamp: "05/12/2026",
        actorName: "Alice",
      },
    ];

    render(<CandidateTimeline applicationId="app-1" />);

    expect(
      screen.queryByRole("button", { name: "Xem nội dung thư" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("Plain note")).not.toBeInTheDocument();

    expect(screen.getByText("Chuyển giai đoạn: Phỏng vấn")).toHaveClass(
      "font-semibold",
      "text-foreground",
    );
    expect(screen.getByText("Chuyển giai đoạn: Tuyển dụng")).toHaveClass(
      "font-semibold",
      "text-foreground",
    );
    expect(screen.getByText("10/12/2026 13:37:45")).toBeInTheDocument();
    expect(screen.getByText("10/12/2026 15:05:09")).toBeInTheDocument();
  });

  it("shows 15 events initially and expands remaining events when clicking Show more", () => {
    mockRemoteEvents = Array.from({ length: 18 }, (_, index) => ({
      id: `ev-${index + 1}`,
      type: "APPLIED",
      title: `Milestone #${index + 1}`,
      description: `Applied #${index + 1}`,
      timestamp: `0${(index % 9) + 1}/12/2026`,
      actorName: `Recruiter #${index + 1}`,
      metadata: { jobTitle: "Frontend Engineer" },
    }));

    render(<CandidateTimeline candidateId="cand-1" />);

    expect(
      screen.getByRole("button", { name: /Tất cả\s*18/ }),
    ).toBeInTheDocument();
    expect(screen.getByText("Recruiter #1")).toBeInTheDocument();
    expect(screen.getByText("Recruiter #15")).toBeInTheDocument();
    expect(screen.queryByText("Recruiter #16")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Xem thêm (3)" }));

    expect(screen.getByText("Recruiter #18")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Xem thêm/i }),
    ).not.toBeInTheDocument();
  });

  it("localizes SYSTEM actor on automated emails as Hệ thống without role suffix", () => {
    mockRemoteEvents = [
      {
        id: "ev-auto-email",
        type: "EMAIL_SENT",
        title: "Email Sent: Confirmation",
        description: "Sent confirmation",
        createdAt: "2026-12-10T08:00:00.000Z",
        timestamp: "10/12/2026",
        actorName: "System",
        actorRole: "SYSTEM",
        metadata: {
          subject: "Confirmation",
          recipientName: "Nguyen Van A",
          recipientEmail: "a@example.com",
        },
      } as ActivityEvent,
    ];

    render(<CandidateTimeline applicationId="app-1" />);

    expect(screen.getByText("Hệ thống")).toBeInTheDocument();
    expect(screen.queryByText("(SYSTEM)")).not.toBeInTheDocument();
  });
});
