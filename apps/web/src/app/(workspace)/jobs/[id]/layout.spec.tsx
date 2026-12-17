import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import JobDetailLayout from "./layout";

const { mockJob } = vi.hoisted(() => ({
  mockJob: {
    data: {
      id: "job-1",
      title: "Senior Frontend Engineer",
      status: "PUBLISHED",
      applicationsCount: 14,
      trackingLinksCount: 3,
    } as Record<string, unknown>,
  },
}));

vi.mock("next/navigation", () => ({
  useParams: () => ({ id: "job-1" }),
  usePathname: () => "/jobs/job-1/applications",
}));

vi.mock("@/context/auth-context", () => ({
  useAuth: () => ({
    user: {
      id: "user-1",
      organizationId: "org-1",
      organization: {
        id: "org-1",
        name: "Acme Corp",
        slug: "acme-corp",
      },
    },
  }),
}));

vi.mock("@/hooks/use-has-permission", () => ({
  usePermissionState: () => ({ allowed: true, isLoading: false }),
  useAnyPermissionState: () => ({ allowed: true, isLoading: false }),
  useHasPermission: () => true,
  useHasAnyPermission: () => true,
}));

vi.mock("@/hooks/use-queries", () => ({
  useJob: () => ({
    data: mockJob.data,
    isLoading: false,
    error: null,
  }),
}));

vi.mock("@/hooks/use-job-queries", () => ({
  useJob: () => ({
    data: mockJob.data,
    isLoading: false,
    error: null,
  }),
}));

describe("JobDetailLayout", () => {
  beforeEach(() => {
    mockJob.data = {
      id: "job-1",
      title: "Senior Frontend Engineer",
      status: "PUBLISHED",
      applicationsCount: 14,
      trackingLinksCount: 3,
    };
  });

  it("renders total count badges on Applications and Source Tracking sub-tabs", () => {
    render(
      <JobDetailLayout>
        <div data-testid="job-tab-content">Content</div>
      </JobDetailLayout>,
    );

    const applicationsTab = screen.getByRole("link", {
      name: /Hồ sơ ứng tuyển/i,
    });
    const sourcingTab = screen.getByRole("link", {
      name: /Theo dõi nguồn/i,
    });

    expect(applicationsTab).toHaveTextContent("14");
    expect(sourcingTab).toHaveTextContent("3");
  });

  it("omits sub-tab count badges when counts are undefined", () => {
    mockJob.data = {
      id: "job-1",
      title: "Senior Frontend Engineer",
      status: "PUBLISHED",
    };

    render(
      <JobDetailLayout>
        <div data-testid="job-tab-content">Content</div>
      </JobDetailLayout>,
    );

    const applicationsTab = screen.getByRole("link", {
      name: /Hồ sơ ứng tuyển/i,
    });
    const sourcingTab = screen.getByRole("link", {
      name: /Theo dõi nguồn/i,
    });

    expect(applicationsTab.textContent?.trim()).toBe("Hồ sơ ứng tuyển");
    expect(sourcingTab.textContent?.trim()).toBe("Theo dõi nguồn");
  });

  it("renders department, location, openings target, copy link button, and active pipeline badge", () => {
    mockJob.data = {
      id: "job-1",
      title: "Senior Frontend Engineer",
      status: "PUBLISHED",
      department: "Engineering",
      location: "Ho Chi Minh City",
      openings: 3,
      applicationsCount: 14,
      applicationsByStage: {
        APPLIED: 4,
        SCREENING: 3,
        INTERVIEW: 2,
        OFFER: 1,
        HIRED: 1,
        REJECTED: 3,
      },
      trackingLinksCount: 3,
    };

    render(
      <JobDetailLayout>
        <div data-testid="job-tab-content">Content</div>
      </JobDetailLayout>,
    );

    expect(screen.getByText("Engineering")).toBeInTheDocument();
    expect(screen.getByText("Ho Chi Minh City")).toBeInTheDocument();
    expect(screen.getByText("Tuyển 1/3")).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: /Sao chép liên kết ứng tuyển: Senior Frontend Engineer/i,
      }),
    ).toBeInTheDocument();

    const pipelineTab = screen.getByRole("link", { name: /Quy trình/i });
    expect(pipelineTab).toHaveTextContent("10");
  });
});
