import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SourcingChannel, type TrackingLinkItem } from "@haihire/shared";
import { LinkHeader } from "./link-header";
import { LinkStatsCards } from "./link-stats-cards";
import { LinkConfigCard } from "./link-config-card";
import { LinkPipelineCard } from "./link-pipeline-card";
import { LinkTrendCard } from "./link-trend-card";

const mockLink: TrackingLinkItem = {
  id: "link-123",
  organizationId: "org-1",
  name: "LinkedIn Company Page - All Roles",
  token: "lnk-org1",
  source: SourcingChannel.LINKEDIN,
  customSource: null,
  jobId: null,
  jobTitle: null,
  campaign: "company-page-hiring",
  medium: "social",
  utmSource: "linkedin",
  utmMedium: "social",
  utmCampaign: "company-page-hiring",
  utmTerm: "lead-dev",
  utmContent: "sponsored-post",
  clicksCount: 512,
  applicationsCount: 2,
  conversionRate: 0.39,
  isActive: true,
  createdAt: "2026-08-31T00:00:00.000Z",
  updatedAt: "2026-08-31T00:00:00.000Z",
};

const mockStats = {
  clicks: 512,
  applications: 2,
  cvr: 15,
  hireRate: 50,
  allTimeAttributed: 2,
};

const mockBreakdown = [
  { stage: "NEW", count: 2, percentage: 100 },
  { stage: "SCREENING", count: 0, percentage: 0 },
  { stage: "INTERVIEW", count: 0, percentage: 0 },
  { stage: "OFFER", count: 0, percentage: 0 },
  { stage: "HIRED", count: 0, percentage: 0 },
  { stage: "REJECTED", count: 0, percentage: 0 },
];

describe("Link Details Components", () => {
  it("renders LinkHeader correctly with title and action buttons", () => {
    const onTimeRangeChange = vi.fn();
    const onOpenEdit = vi.fn();
    const onCopyUrl = vi.fn();

    render(
      <LinkHeader
        link={mockLink}
        timeRange="30d"
        onTimeRangeChange={onTimeRangeChange}
        onOpenEdit={onOpenEdit}
        onCopyUrl={onCopyUrl}
        isCopied={false}
      />,
    );

    expect(screen.getByText("LinkedIn Company Page - All Roles")).toBeDefined();
    expect(screen.getByText("LinkedIn")).toBeDefined();
  });

  it("renders LinkStatsCards with 5 metric items", () => {
    render(<LinkStatsCards stats={mockStats} />);

    expect(screen.getByText("512")).toBeDefined();
    expect(screen.getByText("15%")).toBeDefined();
    expect(screen.getByText("50%")).toBeDefined();
  });

  it("renders LinkConfigCard with UTM parameters and channel info", () => {
    render(<LinkConfigCard link={mockLink} />);

    expect(screen.getByText("lnk-org1")).toBeDefined();
    expect(screen.getByText("company-page-hiring")).toBeDefined();
    expect(screen.getByText("social")).toBeDefined();
    expect(screen.getByText("lead-dev")).toBeDefined();
    expect(screen.getByText("sponsored-post")).toBeDefined();
  });

  it("renders LinkPipelineCard with breakdown data", () => {
    render(
      <LinkPipelineCard breakdown={mockBreakdown} totalApplications={2} />,
    );

    expect(screen.getByText("100%")).toBeDefined();
    expect(screen.getByText("2")).toBeDefined();
  });

  it("renders customSource label in LinkConfigCard when source is OTHER", () => {
    render(
      <LinkConfigCard
        link={{
          ...mockLink,
          source: SourcingChannel.OTHER,
          customSource: "Hội thảo Bách Khoa",
        }}
      />,
    );

    expect(screen.getByText("Hội thảo Bách Khoa")).toBeDefined();
  });

  it("renders localized time range dropdown in LinkHeader and invokes onTimeRangeChange", () => {
    const onTimeRangeChange = vi.fn();

    render(
      <LinkHeader
        link={mockLink}
        timeRange="30d"
        onTimeRangeChange={onTimeRangeChange}
      />,
    );

    const trigger = screen.getByLabelText("Khoảng thời gian");
    expect(trigger).toHaveTextContent("30 ngày");

    fireEvent.click(trigger);
    fireEvent.click(screen.getByText("7 ngày"));
    expect(onTimeRangeChange).toHaveBeenCalledWith("7d");
  });

  it("renders empty state when LinkTrendCard series has all-zero counts and shows hover readout when populated", () => {
    const { rerender } = render(
      <LinkTrendCard
        data={[
          { date: "2026-08-01", count: 0 },
          { date: "2026-08-02", count: 0 },
        ]}
      />,
    );

    expect(
      screen.getByText("Chưa có dữ liệu ứng tuyển theo thời gian"),
    ).toBeDefined();

    rerender(
      <LinkTrendCard
        data={[
          { date: "2026-08-01", count: 2 },
          { date: "2026-08-02", count: 5 },
        ]}
      />,
    );

    const point = screen.getByRole("button", { name: /2026|02\/08|08\/02/i });
    fireEvent.mouseEnter(point);
    expect(screen.getByText("5", { selector: "span.font-bold" })).toBeDefined();
  });
});
