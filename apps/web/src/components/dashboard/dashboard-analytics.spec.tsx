import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { DashboardFunnel } from "./dashboard-funnel";
import { DashboardSourcingChannels } from "./dashboard-sourcing-channels";
import { DashboardMetrics } from "./dashboard-metrics";
import { DashboardTrendChart } from "./dashboard-trend-chart";
import {
  SourcingChannel,
  type ApplicationStats,
  type SourcingStats,
} from "@haihire/shared";

vi.mock("@/i18n", () => ({
  useI18n: () => ({
    t: (key: string, params?: Record<string, string | number>) => {
      if (!params) return key;
      return `${key}:${JSON.stringify(params)}`;
    },
  }),
}));

vi.mock("@/lib/stages", () => ({
  usePipelineStages: () => [
    {
      id: "APPLIED",
      label: "Applied",
      dotColor: "bg-sky-500",
      barColor: "bg-sky-500",
    },
    {
      id: "SCREENING",
      label: "Screening",
      dotColor: "bg-purple-500",
      barColor: "bg-purple-500",
    },
    {
      id: "INTERVIEW",
      label: "Interview",
      dotColor: "bg-amber-500",
      barColor: "bg-amber-500",
    },
    {
      id: "OFFER",
      label: "Offer",
      dotColor: "bg-indigo-500",
      barColor: "bg-indigo-500",
    },
    {
      id: "HIRED",
      label: "Hired",
      dotColor: "bg-emerald-500",
      barColor: "bg-emerald-500",
    },
    {
      id: "REJECTED",
      label: "Rejected",
      dotColor: "bg-rose-500",
      barColor: "bg-rose-500",
    },
  ],
}));

describe("Dashboard analytics & metrics clarity", () => {
  it("includes rejected applications in Applied stage of DashboardFunnel and shows cumulative note", () => {
    const stats: ApplicationStats = {
      totalApplications: 231,
      byStage: {
        APPLIED: 45,
        SCREENING: 39,
        INTERVIEW: 42,
        OFFER: 34,
        HIRED: 35,
        REJECTED: 36,
      },
      byJob: {},
    };

    render(<DashboardFunnel stats={stats} />);

    expect(screen.getByText("231")).toBeInTheDocument();
    expect(screen.getByText("150")).toBeInTheDocument();
    expect(screen.getByText("36")).toBeInTheDocument();
    expect(
      screen.getByText("dashboard.funnelCumulativeNote"),
    ).toBeInTheDocument();
  });

  it("shows 30d total count pill and aggregates channels beyond top 5 in DashboardSourcingChannels", () => {
    const stats: SourcingStats = {
      timeRange: "30d",
      totalApplications: 13,
      trackedCount: 10,
      untrackedCount: 3,
      attributionRate: 77,
      activeLinksCount: 2,
      channelBreakdown: [
        { channel: SourcingChannel.DIRECT, count: 4, percentage: 31 },
        { channel: SourcingChannel.LINKEDIN, count: 2, percentage: 15 },
        { channel: SourcingChannel.OTHER, count: 2, percentage: 15 },
        { channel: SourcingChannel.FACEBOOK, count: 2, percentage: 15 },
        { channel: SourcingChannel.CAREER_PAGE, count: 1, percentage: 8 },
        { channel: SourcingChannel.GOOGLE_JOBS, count: 1, percentage: 8 },
        { channel: SourcingChannel.REFERRAL, count: 1, percentage: 8 },
      ],
      conversionBySource: [
        {
          source: SourcingChannel.LINKEDIN,
          new: 1,
          screening: 0,
          interview: 0,
          offer: 0,
          hired: 1,
          rejected: 0,
          hireRate: 50,
        },
      ],
    };

    render(<DashboardSourcingChannels stats={stats} days={30} />);

    expect(screen.getByText("13")).toBeInTheDocument();
    expect(
      screen.getByText('dashboard.sourcingHireRate:{"rate":50}'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('dashboard.sourcingOtherChannels:{"count":2}'),
    ).toBeInTheDocument();
    const otherRow = screen
      .getByText('dashboard.sourcingOtherChannels:{"count":2}')
      .closest("a");
    expect(otherRow).toHaveTextContent("15%");
    expect(otherRow).toHaveTextContent("2");
  });

  it("shows closed jobs count alongside drafts in DashboardMetrics when closedJobsCount > 0", () => {
    render(
      <DashboardMetrics
        openJobsCount={8}
        draftJobsCount={6}
        closedJobsCount={6}
        totalCandidatesCount={120}
        totalApplicationsCount={231}
        toReviewCount={45}
      />,
    );

    expect(
      screen.getByText(
        'dashboard.draftsAndClosedCount:{"drafts":6,"closed":6}',
      ),
    ).toBeInTheDocument();
  });

  it("renders centered legend totals and under-one-day label when avgTimeToHireDays < 1 in DashboardTrendChart", () => {
    render(
      <DashboardTrendChart
        periodTotalApplications={15}
        dailyTrend={[
          { date: "2026-12-01", applications: 10, interviews: 5, hired: 2 },
          { date: "2026-12-02", applications: 5, interviews: 2, hired: 1 },
        ]}
        periodComparison={{
          timeRange: "7d",
          currentApplications: 15,
          previousApplications: 10,
          deltaPercent: 50,
          currentHired: 3,
          previousHired: 1,
          avgTimeToHireDays: 0,
        }}
      />,
    );

    expect(
      screen.getByText('dashboard.avgTimeToHireUnderOneDay:{"days":1}'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/avgTimeToHireDays/)).not.toBeInTheDocument();

    const legend = screen
      .getByText("dashboard.trendApplications")
      .closest("div");
    expect(legend).toHaveClass("justify-center");
    expect(legend).toHaveTextContent("15");
    expect(legend).toHaveTextContent("7");
    expect(legend).toHaveTextContent("3");
  });
});
