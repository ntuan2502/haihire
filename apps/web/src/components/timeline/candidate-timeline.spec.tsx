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

  it("filters out noisy audit/duplicate logs (PII_READ, DOCUMENT_DOWNLOADED, NOTE_ADDED) while keeping real milestones and APPLICATION_DELETED", () => {
    mockRemoteEvents = [
      {
        id: "ev-pii",
        type: "NOTE_ADDED",
        title: "Candidate Profile Accessed",
        description: "Viewed profile",
        timestamp: "01/12/2026",
        actorName: "Recruiter",
        metadata: { action: "VIEW_PROFILE", accessType: "PII_READ" },
      },
      {
        id: "ev-download",
        type: "NOTE_ADDED",
        title: "Document Downloaded",
        description: "Downloaded CV",
        timestamp: "02/12/2026",
        actorName: "Recruiter",
        metadata: {
          action: "DOWNLOAD_DOCUMENT",
          subType: "DOCUMENT_DOWNLOADED",
        },
      },
      {
        id: "ev-note",
        type: "NOTE_ADDED",
        title: "Candidate Note Added",
        description: "Duplicate note text",
        timestamp: "03/12/2026",
        actorName: "Recruiter",
      },
      {
        id: "ev-stage",
        type: "STAGE_CHANGED",
        title: "Stage Changed",
        description: "Moved stage",
        timestamp: "04/12/2026",
        actorName: "Alice",
        metadata: { fromStage: "APPLIED", toStage: "INTERVIEW" },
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
        id: "ev-interview",
        type: "INTERVIEW_SCHEDULED",
        title: "Interview Scheduled",
        description: "Scheduled round 1",
        timestamp: "06/12/2026",
        actorName: "Alice",
        metadata: {
          round: 1,
          time: "09:00",
          date: "07/12/2026",
          interviewer: "Bob",
        },
      },
      {
        id: "ev-deleted",
        type: "NOTE_ADDED",
        title: "Application Removed",
        description: "Removed app",
        timestamp: "07/12/2026",
        actorName: "Admin",
        metadata: {
          action: "APPLICATION_DELETED",
          jobTitle: "Backend Engineer",
        },
      },
    ];

    render(<CandidateTimeline candidateId="cand-1" embedded />);

    expect(screen.queryByText("Viewed profile")).not.toBeInTheDocument();
    expect(screen.queryByText("Downloaded CV")).not.toBeInTheDocument();
    expect(screen.queryByText("Duplicate note text")).not.toBeInTheDocument();

    expect(
      screen.queryByRole("button", { name: "Xem nội dung thư" }),
    ).not.toBeInTheDocument();

    const stageBadge = screen.getByText("Chuyển giai đoạn: Phỏng vấn");
    expect(stageBadge).toBeInTheDocument();
    expect(stageBadge).toHaveClass("text-amber-700", "bg-amber-50");
    expect(screen.getByText("Đã gửi email")).toBeInTheDocument();
    expect(screen.getByText("Đã lên lịch phỏng vấn")).toBeInTheDocument();
    expect(screen.getByText("Đã xóa hồ sơ ứng tuyển")).toBeInTheDocument();
    expect(screen.getByText("4 sự kiện")).toBeInTheDocument();

    // Embedded mode should not render section collapse toggle
    expect(
      screen.queryByRole("button", { name: "Thu gọn" }),
    ).not.toBeInTheDocument();
  });

  it("applies target stage badge colors and renders full date with hours:minutes:seconds", () => {
    mockRemoteEvents = [
      {
        id: "ev-hired",
        type: "STAGE_CHANGED",
        title: "Stage Changed",
        description: "Hired",
        timestamp: "",
        createdAt: "2026-12-10T06:37:45.000Z",
        actorName: "HR Lead",
        metadata: { fromStage: "OFFER", toStage: "HIRED" },
      } as ActivityEvent,
      {
        id: "ev-rejected",
        type: "STAGE_CHANGED",
        title: "Stage Changed",
        description: "Rejected",
        timestamp: "2026-12-10T08:05:09.000Z",
        actorName: "HR Lead",
        metadata: { fromStage: "SCREENING", toStage: "REJECTED" },
      },
    ];

    render(<CandidateTimeline candidateId="cand-1" embedded />);

    expect(screen.getByText("Chuyển giai đoạn: Tuyển dụng")).toHaveClass(
      "text-emerald-700",
      "bg-emerald-50",
    );
    expect(screen.getByText("Chuyển giai đoạn: Từ chối")).toHaveClass(
      "text-rose-700",
      "bg-rose-50",
    );
    expect(screen.getByText("10/12/2026 13:37:45")).toBeInTheDocument();
    expect(screen.getByText("10/12/2026 15:05:09")).toBeInTheDocument();
  });

  it("shows 15 events initially and expands remaining events when clicking Show more", () => {
    mockRemoteEvents = Array.from({ length: 18 }, (_, index) => ({
      id: `ev-${index + 1}`,
      type: "STAGE_CHANGED",
      title: `Milestone #${index + 1}`,
      description: `Stage transition note #${index + 1}`,
      timestamp: `0${(index % 9) + 1}/12/2026`,
      actorName: `Recruiter #${index + 1}`,
      metadata: { fromStage: "APPLIED", toStage: "SCREENING" },
    }));

    render(<CandidateTimeline candidateId="cand-1" embedded />);

    expect(screen.getByText("18 sự kiện")).toBeInTheDocument();
    expect(screen.getByText("Recruiter #1")).toBeInTheDocument();
    expect(screen.getByText("Recruiter #15")).toBeInTheDocument();
    expect(screen.queryByText("Recruiter #16")).not.toBeInTheDocument();

    const showMoreBtn = screen.getByRole("button", {
      name: "Xem thêm (3)",
    });
    fireEvent.click(showMoreBtn);

    expect(screen.getByText("Recruiter #18")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Xem thêm/i }),
    ).not.toBeInTheDocument();
  });
});
