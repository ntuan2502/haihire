import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { resetActiveLocalization, setActiveLocalization } from "@/lib/utils";
import { EventDetailsCard } from "./event-details-card";
import { getRecommendationLabel } from "@/lib/interviews";
import type { CalendarEventItem } from "../types";

const mockT = (key: string, params?: Record<string, string | number>) => {
  if (key === "interviews.atTime" && params) {
    return `${params.date} at ${params.time}`;
  }
  return key;
};

vi.mock("@/i18n", () => ({
  useI18n: () => ({
    t: mockT,
  }),
}));

afterEach(() => {
  resetActiveLocalization();
});

function buildEventWithRecommendation(
  recommendation: "STRONG_YES" | "YES" | "NEUTRAL" | "NO" | "STRONG_NO",
): CalendarEventItem {
  return {
    application: {
      id: "app-1",
      jobId: "job-1",
      candidateName: "Nguyen Van A",
      candidateEmail: "a@example.com",
      stage: "INTERVIEW",
      orderIndex: 0,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    },
    job: {
      id: "job-1",
      title: "Backend Engineer",
      status: "PUBLISHED",
      organizationId: "org-1",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    } as CalendarEventItem["job"],
    interview: {
      id: "intv-1",
      applicationId: "app-1",
      scheduledAt: "2026-05-01T09:00:00.000Z",
      type: "TECHNICAL",
      format: "ONLINE",
      linkOrLocation: "https://meet.example.com/room",
      interviewer: "Tran B",
      scorecard: {
        overallRating: 3,
        recommendation,
        feedback: "Technical assessment note",
      },
    },
  };
}

describe("EventDetailsCard recommendation badge semantics", () => {
  it("renders NO and STRONG_NO recommendations with rose danger classes and without emerald", () => {
    const { rerender } = render(
      <EventDetailsCard event={buildEventWithRecommendation("NO")} />,
    );

    const noLabel = getRecommendationLabel("NO", mockT);
    const noBadge = screen.getByText(noLabel);
    expect(noBadge.className).toContain("bg-rose-50");
    expect(noBadge.className).toContain("text-rose-700");
    expect(noBadge.className).not.toContain("bg-emerald-50");

    rerender(
      <EventDetailsCard event={buildEventWithRecommendation("STRONG_NO")} />,
    );
    const strongNoLabel = getRecommendationLabel("STRONG_NO", mockT);
    const strongNoBadge = screen.getByText(strongNoLabel);
    expect(strongNoBadge.className).toContain("bg-rose-50");
    expect(strongNoBadge.className).toContain("text-rose-700");
    expect(strongNoBadge.className).not.toContain("bg-emerald-50");
  });

  it("renders NEUTRAL recommendation with amber warning classes", () => {
    render(
      <EventDetailsCard event={buildEventWithRecommendation("NEUTRAL")} />,
    );

    const neutralLabel = getRecommendationLabel("NEUTRAL", mockT);
    const badge = screen.getByText(neutralLabel);
    expect(badge.className).toContain("bg-amber-50");
    expect(badge.className).toContain("text-amber-700");
    expect(badge.className).not.toContain("bg-emerald-50");
  });

  it("renders YES and STRONG_YES recommendations with emerald success classes", () => {
    const { rerender } = render(
      <EventDetailsCard event={buildEventWithRecommendation("YES")} />,
    );

    const yesBadge = screen.getByText(getRecommendationLabel("YES", mockT));
    expect(yesBadge.className).toContain("bg-emerald-50");
    expect(yesBadge.className).toContain("text-emerald-700");

    rerender(
      <EventDetailsCard event={buildEventWithRecommendation("STRONG_YES")} />,
    );
    const strongYesBadge = screen.getByText(
      getRecommendationLabel("STRONG_YES", mockT),
    );
    expect(strongYesBadge.className).toContain("bg-emerald-50");
    expect(strongYesBadge.className).toContain("text-emerald-700");
  });

  it("renders addressLabel without truncation for OFFICE format and respects date/time localization", () => {
    setActiveLocalization({
      dateFormat: "DD/MM/YYYY",
      timeFormat: "12H",
      timezone: "Asia/Ho_Chi_Minh",
    });
    const base = buildEventWithRecommendation("YES");
    const officeAddress =
      "Tang 15, Toa nha Techcombank Saigon Tower, 23 Le Duan, Phuong Ben Nghe, Quan 1, Thanh pho Ho Chi Minh";
    const officeEvent: CalendarEventItem = {
      ...base,
      interview: {
        ...base.interview,
        scheduledAt: "2026-05-01T07:30:00.000Z", // 14:30 VN
        format: "OFFICE",
        linkOrLocation: officeAddress,
      },
    };

    render(<EventDetailsCard event={officeEvent} />);

    expect(screen.getByText("interviews.addressLabel:")).toBeInTheDocument();
    expect(
      screen.queryByText("interviews.meetingUrlLabel:"),
    ).not.toBeInTheDocument();
    const addrNode = screen.getByText(officeAddress);
    expect(addrNode).toBeVisible();
    expect(addrNode).toHaveTextContent(officeAddress);
    expect(screen.getByText("01/05/2026 • 2:30 PM")).toBeInTheDocument();
  });

  it("merges online meeting link into format badge without separate URL row and renders office Google Maps link", () => {
    const onlineEvent = buildEventWithRecommendation("YES");
    const { rerender } = render(<EventDetailsCard event={onlineEvent} />);

    expect(
      screen.queryByText("interviews.meetingUrlLabel:"),
    ).not.toBeInTheDocument();
    const onlineLink = screen.getByRole("link", {
      name: "interviews.onlineFormat",
    });
    expect(onlineLink).toHaveAttribute("href", "https://meet.example.com/room");

    const officeWithMap: CalendarEventItem = {
      ...onlineEvent,
      interview: {
        ...onlineEvent.interview,
        format: "OFFICE",
        linkOrLocation: "Landmark 81",
        locationMapUrl: "https://maps.google.com/?q=landmark81",
      },
    };
    rerender(<EventDetailsCard event={officeWithMap} />);
    expect(screen.getByText("Landmark 81")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "interviews.viewOnMap" }),
    ).toHaveAttribute("href", "https://maps.google.com/?q=landmark81");
  });

  it("renders round badge as the 3rd row between timeLabel and interviewer", () => {
    const base = buildEventWithRecommendation("YES");
    const { container } = render(
      <EventDetailsCard
        event={{
          ...base,
          interview: {
            ...base.interview,
            round: 1,
            type: "HR_SCREENING",
          },
        }}
      />,
    );

    const card = container.firstElementChild as HTMLElement;
    const rows = Array.from(card.children) as HTMLElement[];
    expect(rows[0]).toHaveTextContent("interviews.role:");
    expect(rows[1]).toHaveTextContent("interviews.timeLabel:");
    expect(rows[2]).toHaveTextContent("interviews.roundType:");
    expect(rows[2]).toHaveTextContent(
      "interviews.roundBadge - interviews.types.hrScreening",
    );
    expect(rows[3]).toHaveTextContent("interviews.tableHeaders.interviewer:");
    expect(rows[4]).toHaveTextContent("interviews.formatLabel:");
  });

  it("renders internal interview notes when provided", () => {
    const base = buildEventWithRecommendation("YES");
    const eventWithNotes: CalendarEventItem = {
      ...base,
      interview: {
        ...base.interview,
        notes: "Focus on Kubernetes and distributed systems debugging.",
      },
    };

    render(<EventDetailsCard event={eventWithNotes} />);

    expect(screen.getByText("interviews.notesAttached")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Focus on Kubernetes and distributed systems debugging.",
      ),
    ).toBeInTheDocument();
  });
});
