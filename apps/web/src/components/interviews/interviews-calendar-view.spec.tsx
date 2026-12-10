import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import { InterviewsCalendarView } from "./interviews-calendar-view";
import type { Application, Job } from "@/types";

vi.mock("@/context/auth-context", () => ({
  useAuth: () => ({
    user: { id: "user-1", name: "Jane Doe", role: "ADMIN" },
    canEdit: true,
  }),
}));

vi.mock("@/i18n", () => ({
  useI18n: () => ({
    locale: "en",
    t: (key: string, params?: Record<string, string | number>) => {
      const dict: Record<string, string> = {
        "interviews.interviewEventAria": "Interview with {candidate} at {time}",
      };
      const base = dict[key] ?? key;
      if (params) {
        return Object.entries(params).reduce(
          (acc, [k, v]) => acc.replace(`{${k}}`, String(v)),
          base,
        );
      }
      return base;
    },
  }),
}));

describe("InterviewsCalendarView Component Tests", () => {
  const today = new Date(2026, 10, 18, 9, 0, 0);
  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, "0");
  const day = String(today.getDate()).padStart(2, "0");
  const todayDateStr = `${year}-${month}-${day}`;

  const mockApp: Application = {
    id: "app-1",
    jobId: "job-1",
    candidateName: "Nguyen Van A",
    candidateEmail: "a@example.com",
    stage: "INTERVIEW",
    orderIndex: 0,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    interviews: [
      {
        id: "intv-1",
        applicationId: "app-1",
        scheduledAt: new Date(
          year,
          today.getMonth(),
          today.getDate(),
          14,
          0,
          0,
        ).toISOString(),
        type: "TECHNICAL",
        format: "ONLINE",
        linkOrLocation: "https://meet.google.com/xyz",
        interviewer: "Jane Doe",
        interviewerId: "user-1",
        round: 1,
      },
    ],
  };

  const mockJob: Job = {
    id: "job-1",
    organizationId: "org-1",
    title: "Senior Backend Developer",
    slug: "senior-backend-dev",
    department: "Engineering",
    location: "Hanoi",
    workplaceType: "REMOTE",
    employmentType: "FULL_TIME",
    status: "PUBLISHED",
    description: "Role desc",
    requirements: "Role req",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(today);
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  // Original Accessibility Test
  it("renders interview chip as keyboard-accessible button with aria-label", () => {
    render(
      <InterviewsCalendarView
        applications={[mockApp]}
        jobs={[mockJob]}
        onScheduleDate={vi.fn()}
        onEditSchedule={vi.fn()}
        onOpenScorecard={vi.fn()}
      />,
    );

    const eventChip = screen.getByRole("button", {
      name: "Interview with Nguyen Van A at 14:00",
    });
    expect(eventChip).toBeInTheDocument();
    expect(eventChip.tagName).toBe("BUTTON");

    eventChip.focus();
    expect(document.activeElement).toBe(eventChip);

    fireEvent.click(eventChip);

    expect(screen.getByText("Jane Doe")).toBeInTheDocument();
  });

  // A.1: Date math (5 tests)
  describe("A.1: Date math", () => {
    it("navigates to previous month when clicking previous button", () => {
      render(
        <InterviewsCalendarView
          applications={[mockApp]}
          jobs={[mockJob]}
          onScheduleDate={vi.fn()}
          onEditSchedule={vi.fn()}
          onOpenScorecard={vi.fn()}
        />,
      );

      const prevBtn = screen.getByTitle("interviews.prevPeriod");
      fireEvent.click(prevBtn);

      const expectedPrevMonth = new Date(year, today.getMonth() - 1, 1);
      const expectedTitle = expectedPrevMonth.toLocaleDateString("en-US", {
        month: "long",
        year: "numeric",
      });
      expect(screen.getByText(expectedTitle)).toBeInTheDocument();
    });

    it("navigates to next month when clicking next button", () => {
      render(
        <InterviewsCalendarView
          applications={[mockApp]}
          jobs={[mockJob]}
          onScheduleDate={vi.fn()}
          onEditSchedule={vi.fn()}
          onOpenScorecard={vi.fn()}
        />,
      );

      const nextBtn = screen.getByTitle("interviews.nextPeriod");
      fireEvent.click(nextBtn);

      const expectedNextMonth = new Date(year, today.getMonth() + 1, 1);
      const expectedTitle = expectedNextMonth.toLocaleDateString("en-US", {
        month: "long",
        year: "numeric",
      });
      expect(screen.getByText(expectedTitle)).toBeInTheDocument();
    });

    it("resets to current month when clicking today button", () => {
      render(
        <InterviewsCalendarView
          applications={[mockApp]}
          jobs={[mockJob]}
          onScheduleDate={vi.fn()}
          onEditSchedule={vi.fn()}
          onOpenScorecard={vi.fn()}
        />,
      );

      const nextBtn = screen.getByTitle("interviews.nextPeriod");
      fireEvent.click(nextBtn);
      fireEvent.click(nextBtn);

      const todayBtn = screen.getByRole("button", {
        name: "interviews.today",
      });
      fireEvent.click(todayBtn);

      const currentTitle = today.toLocaleDateString("en-US", {
        month: "long",
        year: "numeric",
      });
      expect(screen.getByText(currentTitle)).toBeInTheDocument();
    });

    it("renders month grid with either 35 or 42 day cells", () => {
      const { container } = render(
        <InterviewsCalendarView
          applications={[mockApp]}
          jobs={[mockJob]}
          onScheduleDate={vi.fn()}
          onEditSchedule={vi.fn()}
          onOpenScorecard={vi.fn()}
        />,
      );

      const dayCells = container.querySelectorAll(
        ".grid.grid-cols-7.divide-x > div",
      );
      expect([35, 42]).toContain(dayCells.length);
    });

    it("applies weekend styles to Saturday and Sunday columns", () => {
      render(
        <InterviewsCalendarView
          applications={[mockApp]}
          jobs={[mockJob]}
          onScheduleDate={vi.fn()}
          onEditSchedule={vi.fn()}
          onOpenScorecard={vi.fn()}
        />,
      );

      const monHeader = screen.getByText("interviews.daysOfWeek.mon");
      const satHeader = screen.getByText("interviews.daysOfWeek.sat");
      const sunHeader = screen.getByText("interviews.daysOfWeek.sun");

      expect(monHeader).not.toHaveAttribute("data-weekend");
      expect(satHeader).toHaveAttribute("data-weekend", "true");
      expect(sunHeader).toHaveAttribute("data-weekend", "true");
    });
  });

  // A.2: Events grouping (3 tests)
  describe("A.2: Events grouping", () => {
    it("renders zero event chips when applications list is empty", () => {
      render(
        <InterviewsCalendarView
          applications={[]}
          jobs={[mockJob]}
          onScheduleDate={vi.fn()}
          onEditSchedule={vi.fn()}
          onOpenScorecard={vi.fn()}
        />,
      );

      expect(
        screen.queryByRole("button", {
          name: /Interview with/i,
        }),
      ).not.toBeInTheDocument();
    });

    it("renders single event chip for single interview", () => {
      render(
        <InterviewsCalendarView
          applications={[mockApp]}
          jobs={[mockJob]}
          onScheduleDate={vi.fn()}
          onEditSchedule={vi.fn()}
          onOpenScorecard={vi.fn()}
        />,
      );

      const chips = screen.getAllByRole("button", {
        name: /Interview with Nguyen Van A at 14:00/i,
      });
      expect(chips).toHaveLength(1);
    });

    it("groups multiple interviews on the same day sorted by time", () => {
      const multiApp: Application = {
        ...mockApp,
        interviews: [
          {
            id: "intv-3",
            applicationId: "app-1",
            scheduledAt: new Date(
              year,
              today.getMonth(),
              today.getDate(),
              16,
              0,
              0,
            ).toISOString(),
            interviewer: "Alice",
          },
          {
            id: "intv-1",
            applicationId: "app-1",
            scheduledAt: new Date(
              year,
              today.getMonth(),
              today.getDate(),
              9,
              0,
              0,
            ).toISOString(),
            interviewer: "Bob",
          },
          {
            id: "intv-2",
            applicationId: "app-1",
            scheduledAt: new Date(
              year,
              today.getMonth(),
              today.getDate(),
              11,
              30,
              0,
            ).toISOString(),
            interviewer: "Charlie",
          },
        ],
      };

      render(
        <InterviewsCalendarView
          applications={[multiApp]}
          jobs={[mockJob]}
          onScheduleDate={vi.fn()}
          onEditSchedule={vi.fn()}
          onOpenScorecard={vi.fn()}
        />,
      );

      const chips = screen.getAllByRole("button", {
        name: /Interview with Nguyen Van A at/i,
      });
      expect(chips).toHaveLength(3);
      expect(chips[0]).toHaveTextContent("09:00");
      expect(chips[1]).toHaveTextContent("11:30");
      expect(chips[2]).toHaveTextContent("16:00");
    });
  });

  // A.3: View switching (2 tests)
  describe("A.3: View switching", () => {
    it("renders month view with 7-column grid by default", () => {
      render(
        <InterviewsCalendarView
          applications={[mockApp]}
          jobs={[mockJob]}
          onScheduleDate={vi.fn()}
          onEditSchedule={vi.fn()}
          onOpenScorecard={vi.fn()}
        />,
      );

      expect(screen.getByText("interviews.daysOfWeek.mon")).toBeInTheDocument();
      expect(screen.getByText("interviews.daysOfWeek.sun")).toBeInTheDocument();
    });

    it("switches to week view rendering 7-day card columns", () => {
      render(
        <InterviewsCalendarView
          applications={[mockApp]}
          jobs={[mockJob]}
          onScheduleDate={vi.fn()}
          onEditSchedule={vi.fn()}
          onOpenScorecard={vi.fn()}
        />,
      );

      const weekBtn = screen.getByRole("button", { name: "interviews.week" });
      fireEvent.click(weekBtn);

      expect(screen.getByText(/interviews\.week:/i)).toBeInTheDocument();
    });
  });

  // A.4: Event interactions (3 tests)
  describe("A.4: Event interactions", () => {
    it("opens interview detail modal when clicking event chip", () => {
      render(
        <InterviewsCalendarView
          applications={[mockApp]}
          jobs={[mockJob]}
          onScheduleDate={vi.fn()}
          onEditSchedule={vi.fn()}
          onOpenScorecard={vi.fn()}
        />,
      );

      const eventChip = screen.getByRole("button", {
        name: "Interview with Nguyen Van A at 14:00",
      });
      fireEvent.click(eventChip);

      expect(
        screen.getByRole("heading", { name: "Nguyen Van A", level: 2 }),
      ).toBeInTheDocument();
      expect(screen.getByText("Senior Backend Developer")).toBeInTheDocument();
    });

    it("opens day details modal when clicking +N more indicator", () => {
      const busyApp: Application = {
        ...mockApp,
        interviews: [
          {
            id: "i1",
            applicationId: "app-1",
            scheduledAt: new Date(
              year,
              today.getMonth(),
              today.getDate(),
              9,
              0,
              0,
            ).toISOString(),
          },
          {
            id: "i2",
            applicationId: "app-1",
            scheduledAt: new Date(
              year,
              today.getMonth(),
              today.getDate(),
              10,
              0,
              0,
            ).toISOString(),
          },
          {
            id: "i3",
            applicationId: "app-1",
            scheduledAt: new Date(
              year,
              today.getMonth(),
              today.getDate(),
              11,
              0,
              0,
            ).toISOString(),
          },
          {
            id: "i4",
            applicationId: "app-1",
            scheduledAt: new Date(
              year,
              today.getMonth(),
              today.getDate(),
              13,
              0,
              0,
            ).toISOString(),
          },
          {
            id: "i5",
            applicationId: "app-1",
            scheduledAt: new Date(
              year,
              today.getMonth(),
              today.getDate(),
              15,
              0,
              0,
            ).toISOString(),
          },
        ],
      };

      render(
        <InterviewsCalendarView
          applications={[busyApp]}
          jobs={[mockJob]}
          onScheduleDate={vi.fn()}
          onEditSchedule={vi.fn()}
          onOpenScorecard={vi.fn()}
        />,
      );

      const moreBtn = screen.getByRole("button", { name: "+1" });
      expect(moreBtn).toBeInTheDocument();
      fireEvent.click(moreBtn);

      const dialog = screen.getByRole("dialog");
      expect(dialog).toBeInTheDocument();
      expect(
        screen.queryByText("interviews.candidateInterviewsMultiple"),
      ).not.toBeInTheDocument();
      expect(within(dialog).getByText("5")).toBeInTheDocument();
    });

    it("updates week dates when navigating next/prev in week view", () => {
      render(
        <InterviewsCalendarView
          applications={[mockApp]}
          jobs={[mockJob]}
          onScheduleDate={vi.fn()}
          onEditSchedule={vi.fn()}
          onOpenScorecard={vi.fn()}
        />,
      );

      const weekBtn = screen.getByRole("button", { name: "interviews.week" });
      fireEvent.click(weekBtn);

      const initialTitle = screen.getByText(/interviews\.week:/i).textContent;

      const nextBtn = screen.getByTitle("interviews.nextPeriod");
      fireEvent.click(nextBtn);

      const newTitle = screen.getByText(/interviews\.week:/i).textContent;
      expect(newTitle).not.toEqual(initialTitle);
    });
  });

  // A.5: Modals (2 tests)
  describe("A.5: Modals", () => {
    it("displays complete interview data in detail modal", () => {
      render(
        <InterviewsCalendarView
          applications={[mockApp]}
          jobs={[mockJob]}
          onScheduleDate={vi.fn()}
          onEditSchedule={vi.fn()}
          onOpenScorecard={vi.fn()}
        />,
      );

      const eventChip = screen.getByRole("button", {
        name: "Interview with Nguyen Van A at 14:00",
      });
      fireEvent.click(eventChip);

      expect(screen.getByText("Jane Doe")).toBeInTheDocument();
      expect(
        screen.getByText("interviews.roundBadge - interviews.types.technical"),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("link", { name: "interviews.onlineFormat" }),
      ).toHaveAttribute("href", "https://meet.google.com/xyz");
    });

    it("closes event modal when clicking close button", () => {
      render(
        <InterviewsCalendarView
          applications={[mockApp]}
          jobs={[mockJob]}
          onScheduleDate={vi.fn()}
          onEditSchedule={vi.fn()}
          onOpenScorecard={vi.fn()}
        />,
      );

      const eventChip = screen.getByRole("button", {
        name: "Interview with Nguyen Van A at 14:00",
      });
      fireEvent.click(eventChip);

      expect(
        screen.getByRole("heading", { name: "Nguyen Van A", level: 2 }),
      ).toBeInTheDocument();

      const closeBtn = screen.getByRole("button", { name: "Close" });
      fireEvent.click(closeBtn);

      expect(
        screen.queryByRole("heading", { name: "Nguyen Van A", level: 2 }),
      ).not.toBeInTheDocument();
    });

    it("invokes onEditSchedule when clicking edit schedule button in detail modal", () => {
      const handleEditSchedule = vi.fn();
      render(
        <InterviewsCalendarView
          applications={[mockApp]}
          jobs={[mockJob]}
          onScheduleDate={vi.fn()}
          onEditSchedule={handleEditSchedule}
          onOpenScorecard={vi.fn()}
        />,
      );

      const eventChip = screen.getByRole("button", {
        name: "Interview with Nguyen Van A at 14:00",
      });
      fireEvent.click(eventChip);

      const editBtn = screen.getByRole("button", {
        name: "interviews.editSchedule",
      });
      fireEvent.click(editBtn);

      expect(handleEditSchedule).toHaveBeenCalledWith(
        mockApp,
        mockApp.interviews![0],
      );
    });

    it("invokes onOpenScorecard when clicking scorecard button in detail modal", () => {
      const handleOpenScorecard = vi.fn();
      render(
        <InterviewsCalendarView
          applications={[mockApp]}
          jobs={[mockJob]}
          onScheduleDate={vi.fn()}
          onEditSchedule={vi.fn()}
          onOpenScorecard={handleOpenScorecard}
        />,
      );

      const eventChip = screen.getByRole("button", {
        name: "Interview with Nguyen Van A at 14:00",
      });
      fireEvent.click(eventChip);

      const scorecardBtn = screen.getByRole("button", {
        name: "interviews.scorecardAction",
      });
      fireEvent.click(scorecardBtn);

      expect(handleOpenScorecard).toHaveBeenCalledWith(
        mockApp,
        mockApp.interviews![0],
      );
    });

    it("hides scorecard action button in detail modal when current user is not assigned interviewer on an unscored round", () => {
      const otherInterviewerApp: Application = {
        ...mockApp,
        interviews: [
          {
            ...mockApp.interviews![0],
            interviewerId: "other-user",
            scorecard: null,
          },
        ],
      };

      render(
        <InterviewsCalendarView
          applications={[otherInterviewerApp]}
          jobs={[mockJob]}
          onScheduleDate={vi.fn()}
          onEditSchedule={vi.fn()}
          onOpenScorecard={vi.fn()}
        />,
      );

      fireEvent.click(
        screen.getByRole("button", {
          name: "Interview with Nguyen Van A at 14:00",
        }),
      );

      expect(
        screen.queryByRole("button", { name: "interviews.scorecardAction" }),
      ).not.toBeInTheDocument();
    });

    it("invokes onScheduleDate from day details modal when clicking schedule button", () => {
      const handleScheduleDate = vi.fn();
      const busyApp: Application = {
        ...mockApp,
        interviews: [
          {
            id: "i1",
            applicationId: "app-1",
            scheduledAt: new Date(
              year,
              today.getMonth(),
              today.getDate(),
              9,
              0,
              0,
            ).toISOString(),
          },
          {
            id: "i2",
            applicationId: "app-1",
            scheduledAt: new Date(
              year,
              today.getMonth(),
              today.getDate(),
              10,
              0,
              0,
            ).toISOString(),
          },
          {
            id: "i3",
            applicationId: "app-1",
            scheduledAt: new Date(
              year,
              today.getMonth(),
              today.getDate(),
              11,
              0,
              0,
            ).toISOString(),
          },
          {
            id: "i4",
            applicationId: "app-1",
            scheduledAt: new Date(
              year,
              today.getMonth(),
              today.getDate(),
              13,
              0,
              0,
            ).toISOString(),
          },
          {
            id: "i5",
            applicationId: "app-1",
            scheduledAt: new Date(
              year,
              today.getMonth(),
              today.getDate(),
              15,
              0,
              0,
            ).toISOString(),
          },
        ],
      };
      render(
        <InterviewsCalendarView
          applications={[busyApp]}
          jobs={[mockJob]}
          onScheduleDate={handleScheduleDate}
          onEditSchedule={vi.fn()}
          onOpenScorecard={vi.fn()}
        />,
      );

      const moreBtn = screen.getByRole("button", { name: "+1" });
      fireEvent.click(moreBtn);

      const scheduleBtn = screen.getByRole("button", {
        name: "interviews.scheduleNew",
      });
      fireEvent.click(scheduleBtn);

      expect(handleScheduleDate).toHaveBeenCalledWith(todayDateStr);
    });

    it("opens event details modal from week view card and invokes onOpenScorecard", () => {
      const handleOpenScorecard = vi.fn();
      const ratedApp: Application = {
        ...mockApp,
        interviews: [
          {
            ...mockApp.interviews![0],
            scorecard: {
              overallRating: 5,
              recommendation: "STRONG_YES",
            },
          },
        ],
      };

      render(
        <InterviewsCalendarView
          applications={[ratedApp]}
          jobs={[mockJob]}
          onScheduleDate={vi.fn()}
          onEditSchedule={vi.fn()}
          onOpenScorecard={handleOpenScorecard}
        />,
      );

      const weekBtn = screen.getByRole("button", {
        name: "interviews.week",
      });
      fireEvent.click(weekBtn);

      // Week card shows round + score consistently and displays full job title without truncation
      expect(screen.queryByRole("link")).not.toBeInTheDocument();
      expect(screen.queryByText(/5 ⭐/)).not.toBeInTheDocument();
      expect(screen.getByText("interviews.roundShort")).toBeInTheDocument();
      expect(screen.getByText("5")).toBeInTheDocument();
      const jobTitle = screen.getByText("Senior Backend Developer");
      expect(jobTitle).toBeVisible();
      expect(jobTitle.tagName).toBe("P");

      const weekCard = screen.getByRole("button", {
        name: "Interview with Nguyen Van A at 14:00",
      });
      fireEvent.click(weekCard);

      const scorecardBtn = screen.getByRole("button", {
        name: "interviews.viewEvaluation",
      });
      fireEvent.click(scorecardBtn);

      expect(handleOpenScorecard).toHaveBeenCalledWith(
        ratedApp,
        ratedApp.interviews![0],
      );
    });

    it("hides edit, resend, and cancel buttons in detail modal when event already has a scorecard", () => {
      const scoredApp: Application = {
        ...mockApp,
        interviews: [
          {
            ...mockApp.interviews![0],
            scheduledAt: new Date(Date.now() + 86_400_000).toISOString(),
            scorecard: {
              overallRating: 5,
              recommendation: "STRONG_YES",
            },
          },
        ],
      };
      // Set month/year to the future event date so it is rendered on the current grid
      scoredApp.interviews![0].scheduledAt = new Date(
        year,
        today.getMonth(),
        today.getDate(),
        23,
        0,
        0,
      ).toISOString();

      render(
        <InterviewsCalendarView
          applications={[scoredApp]}
          jobs={[mockJob]}
          onScheduleDate={vi.fn()}
          onEditSchedule={vi.fn()}
          onOpenScorecard={vi.fn()}
          onCancelInterview={vi.fn()}
          onResendInvitation={vi.fn()}
          canResend={true}
        />,
      );

      fireEvent.click(
        screen.getByRole("button", {
          name: "Interview with Nguyen Van A at 23:00",
        }),
      );

      expect(
        screen.getByRole("button", { name: "interviews.viewEvaluation" }),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: "interviews.editSchedule" }),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: "interviews.cancelThisSchedule" }),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: "interviews.resendInvitation" }),
      ).not.toBeInTheDocument();
    });

    it("omits candidate email and round badge from EventDetailsModal header, moves viewApplication link to footer, and aligns close button inline in header", () => {
      const handleCancel = vi.fn();
      render(
        <InterviewsCalendarView
          applications={[mockApp]}
          jobs={[mockJob]}
          onScheduleDate={vi.fn()}
          onEditSchedule={vi.fn()}
          onOpenScorecard={vi.fn()}
          onCancelInterview={handleCancel}
        />,
      );

      fireEvent.click(
        screen.getByRole("button", {
          name: "Interview with Nguyen Van A at 14:00",
        }),
      );

      expect(screen.queryByText("NA")).not.toBeInTheDocument();
      expect(screen.queryByText("a@example.com")).not.toBeInTheDocument();

      const dialog = screen.getByRole("dialog");
      const header = dialog.querySelector('[data-slot="dialog-header"]')!;
      const footer = dialog.querySelector('[data-slot="dialog-footer"]')!;
      const closeBtn = within(header as HTMLElement).getByRole("button", {
        name: "Close",
      });
      expect(closeBtn).toBeInTheDocument();
      expect(closeBtn.className).not.toContain("absolute");

      const appLink = within(footer as HTMLElement).getByRole("link", {
        name: "applications.viewApplication",
      });
      expect(appLink).toHaveAttribute("href", "/applications/app-1");
      expect(
        within(header as HTMLElement).queryByRole("link", {
          name: "applications.viewApplication",
        }),
      ).not.toBeInTheDocument();

      const cancelBtn = screen.getByRole("button", {
        name: "interviews.cancelThisSchedule",
      });
      fireEvent.click(cancelBtn);
      expect(handleCancel).toHaveBeenCalledWith(
        mockApp,
        mockApp.interviews![0],
      );
    });

    it("displays round, interviewer, and full address/URL in DayDetailsModal (+N)", () => {
      const longAddress =
        "Tang 12, Toa nha Bitexco Financial Tower, So 2 Hai Trieu, Phuong Ben Nghe, Quan 1, TP Ho Chi Minh";
      const busyApp: Application = {
        ...mockApp,
        interviews: [
          {
            id: "i1",
            applicationId: "app-1",
            round: 1,
            type: "HR_SCREENING",
            format: "OFFICE",
            linkOrLocation: longAddress,
            interviewer: "Tran Thi Minh",
            scheduledAt: new Date(
              year,
              today.getMonth(),
              today.getDate(),
              9,
              0,
              0,
            ).toISOString(),
          },
          {
            id: "i2",
            applicationId: "app-1",
            scheduledAt: new Date(
              year,
              today.getMonth(),
              today.getDate(),
              10,
              0,
              0,
            ).toISOString(),
          },
          {
            id: "i3",
            applicationId: "app-1",
            scheduledAt: new Date(
              year,
              today.getMonth(),
              today.getDate(),
              11,
              0,
              0,
            ).toISOString(),
          },
          {
            id: "i4",
            applicationId: "app-1",
            scheduledAt: new Date(
              year,
              today.getMonth(),
              today.getDate(),
              13,
              0,
              0,
            ).toISOString(),
          },
          {
            id: "i5",
            applicationId: "app-1",
            round: 2,
            type: "TECHNICAL",
            format: "MEET",
            linkOrLocation: "https://meet.google.com/long-room-abc",
            interviewer: "Le Van Cuong",
            scheduledAt: new Date(
              year,
              today.getMonth(),
              today.getDate(),
              15,
              0,
              0,
            ).toISOString(),
          },
        ],
      };

      render(
        <InterviewsCalendarView
          applications={[busyApp]}
          jobs={[mockJob]}
          onScheduleDate={vi.fn()}
          onEditSchedule={vi.fn()}
          onOpenScorecard={vi.fn()}
        />,
      );

      fireEvent.click(screen.getByRole("button", { name: "+1" }));

      expect(screen.getByText("Tran Thi Minh")).toBeInTheDocument();
      expect(screen.getByText("Le Van Cuong")).toBeInTheDocument();
      expect(screen.getByText(longAddress)).toBeInTheDocument();
      expect(
        screen.queryByText("interviews.meetingUrlLabel:"),
      ).not.toBeInTheDocument();
      expect(
        screen.getByRole("link", {
          name: "interviews.onlineFormat",
        }),
      ).toHaveAttribute("href", "https://meet.google.com/long-room-abc");
    });

    it("emits onCalendarStateChange when changing month/year or switching between month and week tabs", () => {
      const handleStateChange = vi.fn();
      render(
        <InterviewsCalendarView
          applications={[mockApp]}
          jobs={[mockJob]}
          calendarMode="month"
          activeMonth="2026-10"
          onCalendarStateChange={handleStateChange}
          onScheduleDate={vi.fn()}
          onEditSchedule={vi.fn()}
          onOpenScorecard={vi.fn()}
        />,
      );

      fireEvent.click(screen.getByTitle("interviews.nextPeriod"));
      expect(handleStateChange).toHaveBeenCalledWith({
        calendarMode: "month",
        month: "2026-11",
        date: null,
      });

      fireEvent.click(screen.getByRole("button", { name: "interviews.week" }));
      expect(handleStateChange).toHaveBeenCalledWith({
        calendarMode: "week",
        month: null,
        date: "2026-09-28",
      });

      fireEvent.click(
        screen.getByRole("combobox", { name: "interviews.selectMonth" }),
      );
      fireEvent.click(screen.getByRole("option", { name: "December" }));
      expect(handleStateChange).toHaveBeenCalledWith({
        calendarMode: "month",
        month: "2026-12",
        date: null,
      });
    });
  });
});
