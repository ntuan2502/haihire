import { describe, it, expect, vi } from "vitest";
import React from "react";
import { render, screen } from "@testing-library/react";
import { JobClosed } from "./job-closed";
import type { Job } from "@/types";

vi.mock("@/context/auth-context", () => ({
  useAuth: () => ({ isAuthenticated: false, user: null }),
}));

describe("JobClosed Component", () => {
  const mockJob: Job = {
    id: "job-secops",
    title: "Information Security & SecOps Specialist",
    department: "Security",
    location: "Hanoi, Vietnam",
    workplace: "HYBRID",
    type: "FULL_TIME",
    status: "CLOSED",
    description: "Job description text",
    organizationId: "org-admin",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  it("renders closed job inside unified max-w-4xl hero and notice card without JD or apply form", () => {
    render(
      <JobClosed
        job={mockJob}
        org={{ id: "org-admin", name: "Admin Corp", slug: "admin" }}
        orgSlug="admin"
      />,
    );

    const main = screen.getByRole("main");
    expect(main).toHaveClass("max-w-4xl");

    // Job title & notice heading
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "Information Security & SecOps Specialist",
    );
    expect(screen.getByTestId("job-closed-notice")).toBeInTheDocument();

    // Organization name (appears in header, hero, and footer)
    expect(screen.getAllByText("Admin Corp").length).toBeGreaterThanOrEqual(1);

    // Department & Location in Hero
    expect(screen.getByText("Security")).toBeInTheDocument();
    expect(screen.getByText("Hanoi, Vietnam")).toBeInTheDocument();

    // Option 1: hides job description body and application form
    expect(screen.queryByText("Job description text")).not.toBeInTheDocument();

    // Links back to all jobs
    const ctaLinks = screen.getAllByRole("link", {
      name: /xem các vị trí khác/i,
    });
    expect(ctaLinks.length).toBeGreaterThanOrEqual(1);
    ctaLinks.forEach((link) => {
      expect(link).toHaveAttribute("href", "/careers/admin");
    });
  });
});
