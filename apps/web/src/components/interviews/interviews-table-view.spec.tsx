import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { InterviewsTableView } from "./interviews-table-view";
import type { Application, Job } from "@/types";

vi.mock("@/context/auth-context", () => ({
  useAuth: () => ({
    user: { id: "user-1", name: "Recruiter A", role: "ADMIN" },
    canEdit: true,
  }),
}));

vi.mock("@/i18n", () => ({
  useI18n: () => ({
    t: (key: string, params?: Record<string, string | number>) => {
      if (params?.round !== undefined) return `${key}:${params.round}`;
      if (params?.count !== undefined) return `${key}:${params.count}`;
      if (params?.format !== undefined) return `${key}:${params.format}`;
      return key;
    },
  }),
}));

vi.mock("@/components/providers/localization-provider", () => ({
  useLocalization: () => ({
    localization: { timezone: "Asia/Ho_Chi_Minh" },
    isConfigured: true,
  }),
}));

const sharedAppId = "8dc7c330-e108-4cc4-a878-1d3df35dc381";

const mockJobs: Job[] = [
  {
    id: "job-1",
    organizationId: "org-1",
    title: "Frontend Engineer",
    department: "Engineering",
    location: "Hanoi",
    type: "FULL_TIME",
    status: "PUBLISHED",
    description: "Frontend role",
    createdAt: "2026-01-01T00:00:00.000Z",
  },
];

const mockApplications: Application[] = [
  {
    id: sharedAppId,
    jobId: "job-1",
    candidateName: "Alice Nguyen",
    candidateEmail: "alice@example.com",
    stage: "INTERVIEW",
    orderIndex: 0,
    createdAt: "2026-01-01T00:00:00.000Z",
    interviews: [
      {
        id: "intv-1",
        applicationId: sharedAppId,
        scheduledAt: "2026-11-20T03:00:00.000Z",
        type: "HR_SCREENING",
        format: "MEET",
        linkOrLocation: "https://meet.google.com/abc",
        interviewer: "Recruiter A",
        round: 1,
      },
    ],
  },
  {
    id: sharedAppId,
    jobId: "job-1",
    candidateName: "Alice Nguyen",
    candidateEmail: "alice@example.com",
    stage: "INTERVIEW",
    orderIndex: 0,
    createdAt: "2026-01-01T00:00:00.000Z",
    interviews: [
      {
        id: "intv-2",
        applicationId: sharedAppId,
        scheduledAt: "2026-11-22T03:00:00.000Z",
        type: "TECHNICAL",
        format: "MEET",
        linkOrLocation: "https://meet.google.com/def",
        interviewer: "Lead B",
        round: 2,
      },
    ],
  },
];

const originalInnerWidth = window.innerWidth;
const originalMatchMedia = window.matchMedia;

describe("InterviewsTableView", () => {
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

  it("renders unique row keys without React warnings when one application has multiple interview rounds", () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    try {
      render(
        <InterviewsTableView
          applications={mockApplications}
          jobs={mockJobs}
          onOpenScheduleModal={vi.fn()}
          onOpenScorecard={vi.fn()}
          onNavigateToPipeline={vi.fn()}
        />,
      );

      expect(errorSpy).not.toHaveBeenCalled();
      expect(screen.getAllByText("Alice Nguyen")).toHaveLength(2);
      expect(
        screen.getByRole("columnheader", {
          name: "interviews.tableHeaders.interviewer",
        }),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole("columnheader", { name: "interviews.roundType" }),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole("columnheader", { name: "common.status" }),
      ).not.toBeInTheDocument();
      expect(screen.queryByText("AN")).not.toBeInTheDocument();
      expect(
        screen.queryByText("interviews.hasScheduleBadge"),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByText("interviews.roundInterview:1"),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByText("interviews.roundInterview:2"),
      ).not.toBeInTheDocument();
      expect(
        screen.getByText(
          "interviews.roundBadge:1 - interviews.types.hrScreening",
        ),
      ).toBeInTheDocument();
      expect(
        screen.getByText(
          "interviews.roundBadge:2 - interviews.types.technical",
        ),
      ).toBeInTheDocument();
      const onlineLinks = screen.getAllByRole("link", {
        name: "interviews.onlineFormat:MEET",
      });
      expect(onlineLinks).toHaveLength(2);
      expect(onlineLinks[0]).toHaveAttribute(
        "href",
        "https://meet.google.com/abc",
      );
      expect(onlineLinks[0]).toHaveAttribute(
        "title",
        "interviews.joinOnlineMeeting",
      );
    } finally {
      errorSpy.mockRestore();
    }
  });

  it("renders quick Resend Invitation button for upcoming table rows and invokes onResendInvitation", () => {
    const handleResend = vi.fn();
    const upcomingApp: Application = {
      ...mockApplications[0],
      id: "app-upcoming",
      interviews: [
        {
          id: "intv-upcoming",
          applicationId: "app-upcoming",
          scheduledAt: "2027-11-20T03:00:00.000Z",
          type: "TECHNICAL",
          format: "MEET",
          linkOrLocation: "https://meet.google.com/upcoming",
          interviewer: "Lead Tech",
          round: 1,
        },
      ],
    };

    render(
      <InterviewsTableView
        applications={[upcomingApp]}
        jobs={mockJobs}
        onOpenScheduleModal={vi.fn()}
        onOpenScorecard={vi.fn()}
        onNavigateToPipeline={vi.fn()}
        onResendInvitation={handleResend}
      />,
    );

    const resendBtn = screen.getByRole("button", {
      name: "interviews.resendInvitation - Alice Nguyen",
    });
    fireEvent.click(resendBtn);
    expect(handleResend).toHaveBeenCalledWith(
      upcomingApp,
      expect.objectContaining({ id: "intv-upcoming" }),
    );
  });

  it("renders responsive mobile interview cards without a table on mobile viewports", () => {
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

    const handleSchedule = vi.fn();
    const handleResend = vi.fn();
    const upcomingApp: Application = {
      ...mockApplications[0],
      id: "app-mobile-upcoming",
      interviews: [
        {
          id: "intv-mobile",
          applicationId: "app-mobile-upcoming",
          scheduledAt: "2027-11-20T03:00:00.000Z",
          type: "TECHNICAL",
          format: "MEET",
          linkOrLocation: "https://meet.google.com/mobile",
          interviewer: "Lead Tech",
          round: 1,
        },
      ],
    };

    render(
      <InterviewsTableView
        applications={[upcomingApp]}
        jobs={mockJobs}
        onOpenScheduleModal={handleSchedule}
        onOpenScorecard={vi.fn()}
        onNavigateToPipeline={vi.fn()}
        onCancelInterview={vi.fn()}
        onResendInvitation={handleResend}
      />,
    );

    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(screen.getByText("Alice Nguyen")).toBeInTheDocument();
    expect(screen.queryByText("AN")).not.toBeInTheDocument();
    expect(
      screen.queryByText("interviews.hasScheduleBadge"),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText("interviews.roundBadge:1 - interviews.types.technical"),
    ).toBeInTheDocument();
    const meetingLink = screen.getByRole("link", {
      name: "interviews.onlineFormat:MEET",
    });
    expect(meetingLink).toHaveAttribute(
      "href",
      "https://meet.google.com/mobile",
    );
    const overflowTrigger = screen.getByRole("button", {
      name: "common.actions",
    });
    expect(overflowTrigger.className).not.toContain("sm:hidden");
    fireEvent.pointerDown(overflowTrigger, { button: 0, ctrlKey: false });
    fireEvent.click(overflowTrigger);

    const editBtn = screen.getByRole("menuitem", {
      name: "interviews.editSchedule",
    });
    fireEvent.click(editBtn);
    expect(handleSchedule).toHaveBeenCalledWith(
      upcomingApp,
      undefined,
      expect.objectContaining({ id: "intv-mobile" }),
    );

    fireEvent.pointerDown(overflowTrigger, { button: 0, ctrlKey: false });
    fireEvent.click(overflowTrigger);
    const resendBtn = screen.getByRole("menuitem", {
      name: "interviews.resendInvitation",
    });
    fireEvent.click(resendBtn);
    expect(handleResend).toHaveBeenCalledWith(
      upcomingApp,
      expect.objectContaining({ id: "intv-mobile" }),
    );
  });

  it("renders office InterviewLocationLine on desktop and separates canCreate/canUpdate/onCancelInterview RBAC actions", () => {
    const officeAndAwaitingApps: Application[] = [
      {
        ...mockApplications[0],
        id: "app-office",
        interviews: [
          {
            id: "intv-office",
            applicationId: "app-office",
            scheduledAt: "2027-11-20T03:00:00.000Z",
            type: "TECHNICAL",
            format: "OFFICE",
            linkOrLocation: "Floor 8, Lotte Center Hanoi",
            locationMapUrl: "https://maps.google.com/?q=lotte",
            interviewer: "CTO Minh",
            round: 1,
          },
        ],
      },
      {
        ...mockApplications[0],
        id: "app-awaiting",
        candidateName: "Bob Awaiting",
        interviews: [],
      },
    ];

    render(
      <InterviewsTableView
        applications={officeAndAwaitingApps}
        jobs={mockJobs}
        onOpenScheduleModal={vi.fn()}
        onOpenScorecard={vi.fn()}
        onNavigateToPipeline={vi.fn()}
        onCancelInterview={vi.fn()}
        canCreate={false}
        canUpdate={true}
      />,
    );

    expect(screen.getByText("Floor 8, Lotte Center Hanoi")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "interviews.viewOnMap" }),
    ).toHaveAttribute("href", "https://maps.google.com/?q=lotte");

    expect(
      screen.getByRole("button", {
        name: "interviews.editSchedule - Alice Nguyen",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: "interviews.cancelThisSchedule - Alice Nguyen",
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: "interviews.scheduleNow - Bob Awaiting",
      }),
    ).not.toBeInTheDocument();
  });

  it("shows rate button only to the assigned interviewer on non-terminal stages while preserving read-only access on scored rounds", () => {
    const governanceApps: Application[] = [
      {
        ...mockApplications[0],
        id: "app-assigned",
        candidateName: "Assigned Candidate",
        stage: "INTERVIEW",
        interviews: [
          {
            id: "intv-assigned",
            applicationId: "app-assigned",
            scheduledAt: "2027-11-20T03:00:00.000Z",
            type: "TECHNICAL",
            format: "MEET",
            linkOrLocation: "https://meet.google.com/a",
            interviewer: "Recruiter A",
            interviewerId: "user-1",
            round: 1,
          },
        ],
      },
      {
        ...mockApplications[0],
        id: "app-other",
        candidateName: "Other Interviewer Candidate",
        stage: "INTERVIEW",
        interviews: [
          {
            id: "intv-other",
            applicationId: "app-other",
            scheduledAt: "2027-11-20T03:00:00.000Z",
            type: "TECHNICAL",
            format: "MEET",
            linkOrLocation: "https://meet.google.com/b",
            interviewer: "Other Lead",
            interviewerId: "user-2",
            round: 1,
          },
        ],
      },
      {
        ...mockApplications[0],
        id: "app-hired-scored",
        candidateName: "Hired Scored Candidate",
        stage: "HIRED",
        interviews: [
          {
            id: "intv-hired-scored",
            applicationId: "app-hired-scored",
            scheduledAt: "2027-11-20T03:00:00.000Z",
            type: "TECHNICAL",
            format: "MEET",
            linkOrLocation: "https://meet.google.com/c",
            interviewer: "Other Lead",
            interviewerId: "user-2",
            round: 1,
            scorecard: { overallRating: 5, recommendation: "STRONG_YES" },
          },
        ],
      },
    ];

    render(
      <InterviewsTableView
        applications={governanceApps}
        jobs={mockJobs}
        onOpenScheduleModal={vi.fn()}
        onOpenScorecard={vi.fn()}
        onNavigateToPipeline={vi.fn()}
        onCancelInterview={vi.fn()}
      />,
    );

    expect(
      screen.getAllByRole("button", {
        name: "interviews.rateNow - Assigned Candidate",
      }).length,
    ).toBeGreaterThanOrEqual(1);
    expect(
      screen.queryByRole("button", {
        name: "interviews.rateNow - Other Interviewer Candidate",
      }),
    ).not.toBeInTheDocument();
    expect(
      screen.getAllByRole("button", {
        name: "interviews.scorecardTooltip - Hired Scored Candidate",
      }).length,
    ).toBeGreaterThanOrEqual(1);
    expect(
      screen.queryByRole("button", {
        name: "interviews.editSchedule - Hired Scored Candidate",
      }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: "interviews.cancelThisSchedule - Hired Scored Candidate",
      }),
    ).not.toBeInTheDocument();

    render(
      <InterviewsTableView
        applications={[
          {
            ...mockApplications[0],
            id: "app-scored-open",
            candidateName: "Scored Open Candidate",
            stage: "INTERVIEW",
            interviews: [
              {
                id: "intv-scored-open",
                applicationId: "app-scored-open",
                scheduledAt: "2027-11-20T03:00:00.000Z",
                type: "TECHNICAL",
                format: "MEET",
                linkOrLocation: "https://meet.google.com/d",
                interviewer: "Recruiter A",
                interviewerId: "user-1",
                round: 1,
                scorecard: { overallRating: 4, recommendation: "YES" },
              },
            ],
          },
        ]}
        jobs={mockJobs}
        onOpenScheduleModal={vi.fn()}
        onOpenScorecard={vi.fn()}
        onNavigateToPipeline={vi.fn()}
        onCancelInterview={vi.fn()}
        onResendInvitation={vi.fn()}
        canResend={true}
      />,
    );

    expect(
      screen.queryByRole("button", {
        name: "interviews.editSchedule - Scored Open Candidate",
      }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: "interviews.cancelThisSchedule - Scored Open Candidate",
      }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: "interviews.resendInvitation - Scored Open Candidate",
      }),
    ).not.toBeInTheDocument();
    expect(
      screen.getAllByRole("button", {
        name: "interviews.scorecardTooltip - Scored Open Candidate",
      }).length,
    ).toBeGreaterThanOrEqual(1);
  });
});
