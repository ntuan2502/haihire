import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { DashboardPipeline } from "./dashboard-pipeline";
import type { Job } from "@/types";
import type { ApplicationStats } from "@haihire/shared";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
  }),
}));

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
      badgeColor: "",
      dotColor: "bg-slate-400",
    },
    {
      id: "SCREENING",
      label: "Screening",
      badgeColor: "",
      dotColor: "bg-blue-500",
    },
    {
      id: "INTERVIEW",
      label: "Interview",
      badgeColor: "",
      dotColor: "bg-amber-500",
    },
    { id: "OFFER", label: "Offer", badgeColor: "", dotColor: "bg-emerald-500" },
    { id: "HIRED", label: "Hired", badgeColor: "", dotColor: "bg-green-600" },
  ],
}));

describe("DashboardPipeline", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders accurate totals > 100 using server SQL statsByJob instead of 100-item truncation", () => {
    const soonDate = new Date(Date.now() + 3 * 86_400_000).toISOString();
    const jobs: Job[] = [
      {
        id: "job-1",
        title: "Staff Platform Engineer",
        department: "Engineering",
        location: "Remote",
        type: "FULL_TIME",
        organizationId: "org-1",
        description: "Lead platform",
        status: "PUBLISHED",
        openings: 12,
        applicationDeadline: soonDate,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ];

    const statsByJob: ApplicationStats["byJob"] = {
      "job-1": {
        total: 145,
        byStage: {
          APPLIED: 60,
          SCREENING: 40,
          INTERVIEW: 25,
          OFFER: 12,
          HIRED: 8,
          REJECTED: 0,
        },
      },
    };

    render(<DashboardPipeline pipelineJobs={jobs} statsByJob={statsByJob} />);

    expect(screen.getByText("Staff Platform Engineer")).toBeInTheDocument();
    expect(screen.getByText(/145/)).toBeInTheDocument();
    expect(screen.getByText("60")).toBeInTheDocument();
    expect(screen.getByText("40")).toBeInTheDocument();
    expect(screen.getByText("25")).toBeInTheDocument();
    const hiredTargetBadge = screen.getByText(
      'dashboard.hiredTarget:{"hired":8,"openings":12}',
    );
    expect(hiredTargetBadge).toBeInTheDocument();
    expect(hiredTargetBadge).toHaveClass("text-muted-foreground");
    expect(screen.getByText(/dashboard\.deadlineSoon/)).toBeInTheDocument();
  });

  it("highlights hiredTarget badge with success tone when hired >= openings", () => {
    const jobs: Job[] = [
      {
        id: "job-2",
        title: "Senior Backend Engineer",
        department: "Engineering",
        location: "Remote",
        type: "FULL_TIME",
        organizationId: "org-1",
        description: "Backend",
        status: "PUBLISHED",
        openings: 2,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ];

    const statsByJob: ApplicationStats["byJob"] = {
      "job-2": {
        total: 10,
        byStage: {
          APPLIED: 2,
          SCREENING: 2,
          INTERVIEW: 1,
          OFFER: 1,
          HIRED: 4,
          REJECTED: 0,
        },
      },
    };

    render(<DashboardPipeline pipelineJobs={jobs} statsByJob={statsByJob} />);

    const badge = screen.getByText(
      'dashboard.hiredTarget:{"hired":4,"openings":2}',
    );
    expect(badge).toHaveClass("text-emerald-700");
  });

  it("links empty pipeline CTA directly to /jobs/new when canCreateJob is true", () => {
    render(<DashboardPipeline pipelineJobs={[]} canCreateJob />);

    expect(
      screen.getByRole("link", { name: "jobs.createJob" }),
    ).toHaveAttribute("href", "/jobs/new");
  });

  it("renders all 8 jobs in a scrollable container without truncating to 6", () => {
    const jobs: Job[] = Array.from({ length: 8 }, (_, idx) => ({
      id: `job-${idx + 1}`,
      title: `Engineering Role ${idx + 1}`,
      department: "Engineering",
      location: "Remote",
      type: "FULL_TIME",
      organizationId: "org-1",
      description: "Role description",
      status: "PUBLISHED",
      openings: 1,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }));

    render(<DashboardPipeline pipelineJobs={jobs} totalActiveJobs={8} />);

    for (let i = 1; i <= 8; i += 1) {
      expect(screen.getByText(`Engineering Role ${i}`)).toBeInTheDocument();
    }
  });
});
