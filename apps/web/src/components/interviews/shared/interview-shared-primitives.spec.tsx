import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { resetActiveLocalization, setActiveLocalization } from "@/lib/utils";
import {
  InterviewAwaitingBadge,
  InterviewDateTime,
  InterviewFormatBadge,
  InterviewHistoryCard,
  InterviewLocationLine,
  InterviewRateButton,
  InterviewRatingBadge,
  InterviewRecommendationBadge,
  InterviewRoundBadge,
  InterviewSummaryBanner,
} from "./index";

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

afterEach(() => {
  resetActiveLocalization();
});

describe("Shared interview display primitives", () => {
  it("renders unified round badge with optional expand control", () => {
    const onToggle = vi.fn();
    render(
      <InterviewRoundBadge
        interview={{ round: 2, type: "TECHNICAL" }}
        expandable={{ count: 3, isExpanded: false, onToggle }}
      />,
    );

    const btn = screen.getByRole("button", {
      name: "interviews.roundBadge:2 - interviews.types.technical",
    });
    expect(btn).toBeInTheDocument();
    fireEvent.click(btn);
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it("merges online meeting URL directly into InterviewFormatBadge link", () => {
    render(
      <InterviewFormatBadge
        interview={{
          format: "ZOOM",
          linkOrLocation: "https://zoom.us/j/12345",
        }}
      />,
    );

    const link = screen.getByRole("link", {
      name: "interviews.onlineFormat:ZOOM",
    });
    expect(link).toHaveAttribute("href", "https://zoom.us/j/12345");
    expect(link).toHaveAttribute("title", "interviews.joinOnlineMeeting");
  });

  it("renders office address and optional View Map link strictly for OFFICE format", () => {
    const { rerender } = render(
      <InterviewLocationLine
        interview={{
          format: "MEET",
          linkOrLocation: "https://meet.google.com/abc",
          locationMapUrl: "https://maps.google.com/?q=ignored",
        }}
      />,
    );
    expect(
      screen.queryByText("interviews.addressLabel:"),
    ).not.toBeInTheDocument();

    rerender(
      <InterviewLocationLine
        interview={{
          format: "OFFICE",
          linkOrLocation: "Floor 5, Keangnam Landmark 72",
          locationMapUrl: "https://maps.google.com/?q=keangnam",
        }}
      />,
    );
    expect(
      screen.getByText("Floor 5, Keangnam Landmark 72"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "interviews.viewOnMap" }),
    ).toHaveAttribute("href", "https://maps.google.com/?q=keangnam");
  });

  it("renders localized DD/MM/YYYY • HH:mm date-time uniformly", () => {
    setActiveLocalization({
      timezone: "Asia/Ho_Chi_Minh",
      dateFormat: "DD/MM/YYYY",
      timeFormat: "24H",
    });
    render(<InterviewDateTime scheduledAt="2026-10-20T03:30:00.000Z" />);
    expect(screen.getByText("20/10/2026 • 10:30")).toBeInTheDocument();
  });

  it("applies 3 semantic color tones to InterviewRecommendationBadge and amber to InterviewRatingBadge", () => {
    const { rerender } = render(
      <div>
        <InterviewRatingBadge rating={5} />
        <InterviewRecommendationBadge recommendation="NEUTRAL" />
      </div>,
    );

    expect(screen.getByText("5")).toBeInTheDocument();
    const neutral = screen.getByText("interviews.recommendations.neutral");
    expect(neutral.className).toContain("bg-amber-50");

    rerender(<InterviewRecommendationBadge recommendation="NO" />);
    const noBadge = screen.getByText("interviews.recommendations.no");
    expect(noBadge.className).toContain("bg-rose-50");

    rerender(<InterviewRecommendationBadge recommendation="STRONG_YES" />);
    const yesBadge = screen.getByText("interviews.recommendations.strongYes");
    expect(yesBadge.className).toContain("bg-emerald-50");
  });

  it("renders InterviewSummaryBanner without candidate avatar", () => {
    render(
      <InterviewSummaryBanner
        candidateName="Nguyen Van A"
        candidateEmail="a@example.com"
        jobTitle="Backend Engineer"
        interview={{
          scheduledAt: "2026-10-20T03:30:00.000Z",
          type: "TECHNICAL",
          format: "MEET",
          linkOrLocation: "https://meet.google.com/room",
          round: 2,
          interviewer: "Tran B",
        }}
      />,
    );

    expect(screen.getByText("Nguyen Van A")).toBeInTheDocument();
    expect(screen.getByText("Backend Engineer")).toBeInTheDocument();
    expect(
      screen.getByText("interviews.roundBadge:2 - interviews.types.technical"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("interviews.onlineFormat:MEET"),
    ).toBeInTheDocument();
    expect(screen.getByText("Tran B")).toBeInTheDocument();
  });

  it("renders InterviewHistoryCard, InterviewAwaitingBadge, and dark-mode-safe InterviewRateButton", () => {
    const onRate = vi.fn();
    render(
      <div>
        <InterviewAwaitingBadge />
        <InterviewRateButton onClick={onRate} ariaLabel="Rate candidate" />
        <InterviewHistoryCard
          variant="subtle"
          interview={{
            scheduledAt: "2026-10-18T03:30:00.000Z",
            type: "HR_SCREENING",
            format: "MEET",
            linkOrLocation: "https://meet.google.com/hist",
            round: 1,
            interviewer: "HR Linh",
            scorecard: {
              overallRating: 4,
              recommendation: "YES",
            },
          }}
        />
      </div>,
    );

    expect(
      screen.getByText("interviews.awaitingScheduleBadge"),
    ).toBeInTheDocument();
    const rateBtn = screen.getByRole("button", { name: "Rate candidate" });
    expect(rateBtn.className).toContain("dark:bg-amber-950/40");
    fireEvent.click(rateBtn);
    expect(onRate).toHaveBeenCalledTimes(1);

    expect(screen.getByText("HR Linh")).toBeInTheDocument();
    expect(screen.getByText("4")).toBeInTheDocument();
    expect(
      screen.getByText("interviews.recommendations.yes"),
    ).toBeInTheDocument();
  });
});
