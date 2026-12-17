import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import {
  SourcingChannel,
  type ApplicationStats,
  type OrganizationNavCounts,
  type Permission,
  type SourcingStats,
} from "@haihire/shared";
import type {
  Application,
  Interview,
  Job,
  Organization,
  PaginatedResult,
  User,
} from "@/types";
import { DashboardFrame } from "@/components/layout/dashboard-frame";
import DashboardPage from "./page";

interface MockQueryState<T> {
  data: T;
  isLoading: boolean;
  isError?: boolean;
  refetch?: ReturnType<typeof vi.fn>;
}

const {
  mockPush,
  mockPermissions,
  mockPublishedJobs,
  mockDraftJobs,
  mockNavCounts,
  mockStats,
  mockPeriodStats,
  mockApps,
  mockCandidates,
  mockUpcomingInterviews,
  mockAwaitingInterviews,
  mockSourcingStats,
  capturedEnabledFlags,
  capturedSourcingTimeRanges,
  capturedStatsTimeRanges,
} = vi.hoisted(() => ({
  mockPush: vi.fn(),
  mockPermissions: { allowed: null as Set<Permission> | null },
  mockPublishedJobs: {
    data: { data: [], total: 0, page: 1, limit: 25, totalPages: 0 },
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  } as MockQueryState<PaginatedResult<Job>>,
  mockDraftJobs: {
    data: { data: [], total: 0, page: 1, limit: 1, totalPages: 0 },
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  } as MockQueryState<PaginatedResult<Job>>,
  mockNavCounts: {
    data: undefined,
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  } as MockQueryState<OrganizationNavCounts | undefined>,
  mockStats: {
    data: {
      totalApplications: 0,
      byStage: {
        APPLIED: 0,
        SCREENING: 0,
        INTERVIEW: 0,
        OFFER: 0,
        HIRED: 0,
        REJECTED: 0,
      },
      byJob: {},
    },
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  } as MockQueryState<ApplicationStats>,
  mockPeriodStats: {
    data: {
      totalApplications: 0,
      byStage: {
        APPLIED: 0,
        SCREENING: 0,
        INTERVIEW: 0,
        OFFER: 0,
        HIRED: 0,
        REJECTED: 0,
      },
      byJob: {},
      timeRange: "30d",
      dailyTrend: [],
      periodComparison: {
        timeRange: "30d",
        currentApplications: 0,
        previousApplications: 0,
        deltaPercent: null,
        currentHired: 0,
        previousHired: 0,
        avgTimeToHireDays: null,
      },
    },
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  } as MockQueryState<ApplicationStats>,
  mockApps: {
    data: { data: [], total: 0, page: 1, limit: 25, totalPages: 0 },
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  } as MockQueryState<PaginatedResult<Application>>,
  mockCandidates: {
    data: { data: [], total: 0, page: 1, limit: 1, totalPages: 0 },
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  } as MockQueryState<PaginatedResult<unknown>>,
  mockUpcomingInterviews: {
    data: { data: [], total: 0, page: 1, limit: 25, totalPages: 0 },
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  } as MockQueryState<PaginatedResult<Interview>>,
  mockAwaitingInterviews: {
    data: { data: [], total: 0, page: 1, limit: 25, totalPages: 0 },
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  } as MockQueryState<PaginatedResult<Interview>>,
  mockSourcingStats: {
    data: undefined,
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  } as MockQueryState<SourcingStats | undefined>,
  capturedEnabledFlags: {} as Record<string, boolean | undefined>,
  capturedSourcingTimeRanges: [] as string[],
  capturedStatsTimeRanges: [] as Array<string | undefined>,
}));

const mockOrganization: Organization = {
  id: "org-1",
  name: "HaiHire Corp",
  slug: "haihire-corp",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

const mockUser: User = {
  id: "user-1",
  email: "admin@haihire.vn",
  firstName: "Hai",
  lastName: "Admin",
  name: "Hai Admin",
  role: "ADMIN",
  organizationId: "org-1",
  organization: mockOrganization,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

vi.mock("next/navigation", () => ({
  usePathname: () => "/dashboard",
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({
    push: mockPush,
    replace: vi.fn(),
  }),
}));

vi.mock("@/context/auth-context", () => ({
  useAuth: () => ({
    user: mockUser,
    isAuthenticated: true,
    isOwner: true,
    logout: vi.fn(),
  }),
}));

vi.mock("@/hooks/use-has-permission", () => ({
  useHasPermission: (permission: Permission) => {
    if (mockPermissions.allowed === null) return true;
    return mockPermissions.allowed.has(permission);
  },
  useHasAnyPermission: (permissions: readonly Permission[]) => {
    if (mockPermissions.allowed === null) return true;
    return permissions.some((p) => mockPermissions.allowed!.has(p));
  },
}));

vi.mock("@/hooks/use-mobile", () => ({
  useIsMobile: () => false,
}));

vi.mock("@/hooks/use-queries", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/hooks/use-queries")>();
  return {
    ...actual,
    useMyOrgs: () => ({ data: [mockOrganization] }),
    useOrgNavCounts: (options?: { enabled?: boolean }) => {
      capturedEnabledFlags.navCounts = options?.enabled;
      return mockNavCounts;
    },
    useSwitchOrgMutation: () => ({
      mutateAsync: vi.fn(),
      isPending: false,
    }),
    useJobs: (
      _orgId?: string | null,
      options?: { status?: string; enabled?: boolean },
    ) => {
      if (options?.status === "DRAFT") {
        capturedEnabledFlags.draftJobs = options?.enabled;
        return mockDraftJobs;
      }
      capturedEnabledFlags.publishedJobs = options?.enabled;
      return mockPublishedJobs;
    },
    useApplicationStats: (
      _orgId?: string | null,
      options?: { enabled?: boolean; timeRange?: string },
    ) => {
      capturedStatsTimeRanges.push(options?.timeRange);
      if (options?.timeRange) {
        capturedEnabledFlags.periodStats = options?.enabled;
        return mockPeriodStats;
      }
      capturedEnabledFlags.stats = options?.enabled;
      return mockStats;
    },
    useApplications: (params?: { enabled?: boolean }) => {
      capturedEnabledFlags.apps = params?.enabled;
      return mockApps;
    },
    useCandidates: (
      _orgId?: string | null,
      options?: { enabled?: boolean },
    ) => {
      capturedEnabledFlags.candidates = options?.enabled;
      return mockCandidates;
    },
    useInterviews: (params?: { tab?: string; enabled?: boolean }) => {
      if (params?.tab === "AWAITING") {
        capturedEnabledFlags.awaitingInterviews = params?.enabled;
        return mockAwaitingInterviews;
      }
      capturedEnabledFlags.upcomingInterviews = params?.enabled;
      return mockUpcomingInterviews;
    },
    useSourcingStatsQuery: (
      params?: { timeRange?: string },
      options?: { enabled?: boolean },
    ) => {
      if (params?.timeRange) {
        capturedSourcingTimeRanges.push(params.timeRange);
      }
      capturedEnabledFlags.sourcingStats = options?.enabled;
      return mockSourcingStats;
    },
  };
});

vi.mock("@/components/layout/notification-bell", () => ({
  NotificationBell: () => <div data-testid="notification-bell" />,
}));

describe("DashboardPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPermissions.allowed = null;
    for (const key of Object.keys(capturedEnabledFlags)) {
      delete capturedEnabledFlags[key];
    }
    capturedSourcingTimeRanges.length = 0;
    capturedStatsTimeRanges.length = 0;
    mockPublishedJobs.data = {
      data: [],
      total: 0,
      page: 1,
      limit: 25,
      totalPages: 0,
    };
    mockPublishedJobs.isLoading = false;
    mockPublishedJobs.isError = false;
    mockDraftJobs.data = {
      data: [],
      total: 0,
      page: 1,
      limit: 1,
      totalPages: 0,
    };
    mockDraftJobs.isLoading = false;
    mockDraftJobs.isError = false;
    mockNavCounts.data = {
      jobs: 0,
      candidates: 0,
      applications: 0,
      interviews: 0,
      sourcing: 0,
    };
    mockNavCounts.isLoading = false;
    mockNavCounts.isError = false;
    mockStats.data = {
      totalApplications: 0,
      byStage: {
        APPLIED: 0,
        SCREENING: 0,
        INTERVIEW: 0,
        OFFER: 0,
        HIRED: 0,
        REJECTED: 0,
      },
      byJob: {},
    };
    mockStats.isError = false;
    mockPeriodStats.data = {
      totalApplications: 0,
      byStage: {
        APPLIED: 0,
        SCREENING: 0,
        INTERVIEW: 0,
        OFFER: 0,
        HIRED: 0,
        REJECTED: 0,
      },
      byJob: {},
      timeRange: "30d",
      dailyTrend: [],
      periodComparison: {
        timeRange: "30d",
        currentApplications: 0,
        previousApplications: 0,
        deltaPercent: null,
        currentHired: 0,
        previousHired: 0,
        avgTimeToHireDays: null,
      },
    };
    mockPeriodStats.isError = false;
    mockApps.data = { data: [], total: 0, page: 1, limit: 25, totalPages: 0 };
    mockApps.isError = false;
    mockCandidates.data = {
      data: [],
      total: 0,
      page: 1,
      limit: 1,
      totalPages: 0,
    };
    mockCandidates.isError = false;
    mockUpcomingInterviews.data = {
      data: [],
      total: 0,
      page: 1,
      limit: 25,
      totalPages: 0,
    };
    mockUpcomingInterviews.isError = false;
    mockAwaitingInterviews.data = {
      data: [],
      total: 0,
      page: 1,
      limit: 25,
      totalPages: 0,
    };
    mockAwaitingInterviews.isError = false;
    mockSourcingStats.data = undefined;
    mockSourcingStats.isError = false;
  });

  it("renders single h1 StartRecruiting empty state when workspace has zero jobs", () => {
    render(
      <DashboardFrame>
        <DashboardPage />
      </DashboardFrame>,
    );

    expect(screen.getByRole("main")).toHaveAttribute("id", "main-content");
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByText("Bắt đầu tuyển dụng")).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: /Tạo tin tuyển dụng mới/i }),
    );
    expect(mockPush).toHaveBeenCalledWith("/jobs/new");
  });

  it("renders clickable KPIs, pipeline, tabbed interviews, funnel, and sourcing channels", () => {
    const job: Job = {
      id: "job-1",
      title: "Senior Frontend Engineer",
      department: "Engineering",
      location: "Ho Chi Minh",
      type: "FULL_TIME",
      organizationId: "org-1",
      description: "Build HaiHire UI",
      status: "PUBLISHED",
      openings: 3,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    };

    mockPublishedJobs.data = {
      data: [job],
      total: 1,
      page: 1,
      limit: 25,
      totalPages: 1,
    };
    mockNavCounts.data = {
      jobs: 2,
      candidates: 14,
      applications: 22,
      interviews: 2,
      sourcing: 4,
    };
    mockCandidates.data = {
      data: [],
      total: 14,
      page: 1,
      limit: 1,
      totalPages: 1,
    };
    mockStats.data = {
      totalApplications: 22,
      byStage: {
        APPLIED: 5,
        SCREENING: 6,
        INTERVIEW: 4,
        OFFER: 3,
        HIRED: 2,
        REJECTED: 2,
      },
      byJob: {
        "job-1": {
          total: 22,
          byStage: {
            APPLIED: 5,
            SCREENING: 6,
            INTERVIEW: 4,
            OFFER: 3,
            HIRED: 2,
            REJECTED: 2,
          },
        },
      },
    };
    mockPeriodStats.data = {
      ...mockStats.data,
      timeRange: "30d",
      dailyTrend: [
        { date: "2026-01-01", applications: 10, interviews: 3, hired: 1 },
        { date: "2026-01-02", applications: 12, interviews: 4, hired: 1 },
      ],
      periodComparison: {
        timeRange: "30d",
        currentApplications: 22,
        previousApplications: 10,
        deltaPercent: 120,
        currentHired: 2,
        previousHired: 1,
        avgTimeToHireDays: 4.5,
      },
    };
    mockApps.data = {
      data: [
        {
          id: "app-1",
          candidateId: "cand-1",
          jobId: "job-1",
          candidateName: "Nguyen Van A",
          candidateEmail: "a@example.com",
          resumeUrl: "",
          resumeFileName: "",
          stage: "APPLIED",
          orderIndex: 0,
          createdAt: "2026-01-02T00:00:00.000Z",
          updatedAt: "2026-01-02T00:00:00.000Z",
        },
      ],
      total: 1,
      page: 1,
      limit: 25,
      totalPages: 1,
    };
    mockAwaitingInterviews.data = {
      data: [
        {
          id: "int-awaiting-1",
          applicationId: "app-99",
          jobId: "job-1",
          candidateName: "Tran Thi B",
          scheduledAt: "2026-01-01T08:00:00.000Z",
          type: "TECHNICAL",
          format: "ZOOM",
          linkOrLocation: "https://zoom.us/j/123",
          interviewer: "Hai Admin",
          interviewerId: "user-1",
          round: 2,
          createdAt: "2026-01-01T00:00:00.000Z",
          updatedAt: "2026-01-01T00:00:00.000Z",
        },
      ],
      total: 1,
      page: 1,
      limit: 25,
      totalPages: 1,
    };
    mockSourcingStats.data = {
      trackedCount: 15,
      totalApplications: 22,
      attributionRate: 68,
      activeLinksCount: 4,
      totalLinksCount: 4,
      untrackedCount: 7,
      channelBreakdown: [
        {
          channel: SourcingChannel.LINKEDIN,
          count: 10,
          percentage: 45,
        },
      ],
      topLinks: [],
      topReferrers: [],
      recentAttributed: [],
      conversionBySource: [],
    };

    render(
      <DashboardFrame>
        <DashboardPage />
      </DashboardFrame>,
    );

    expect(screen.getByRole("link", { name: /Tin đang mở/i })).toHaveAttribute(
      "href",
      "/jobs?status=PUBLISHED",
    );
    expect(screen.getByRole("link", { name: /Chờ xem xét/i })).toHaveAttribute(
      "href",
      "/applications?stage=APPLIED",
    );

    expect(
      screen.getByRole("link", { name: "Senior Frontend Engineer" }),
    ).toHaveAttribute("href", "/jobs/job-1/pipeline");
    expect(screen.getAllByText("Nguyen Van A").length).toBeGreaterThanOrEqual(
      1,
    );
    expect(
      screen.getByText("Xu hướng hoạt động tuyển dụng"),
    ).toBeInTheDocument();
    expect(screen.getByText("Phễu tuyển dụng")).toBeInTheDocument();
    expect(screen.getByText("Nguồn ứng viên (30 ngày)")).toBeInTheDocument();
    expect(screen.getByText("LinkedIn")).toBeInTheDocument();

    // Switching Analytics timeframe via TimeRangeSelect synchronizes period application stats & sourcing stats
    expect(screen.getByText("Phân tích tuyển dụng")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("combobox", { name: "Khoảng thời gian" }));
    fireEvent.click(screen.getByRole("option", { name: "7 ngày" }));
    expect(capturedStatsTimeRanges).toContain("7d");
    expect(capturedSourcingTimeRanges).toContain("7d");

    fireEvent.click(screen.getByRole("tab", { name: /Chờ đánh giá/i }));
    expect(screen.getByText("Tran Thi B")).toBeInTheDocument();
    expect(screen.getByText("(Bạn)")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Tran Thi B/i })).toHaveAttribute(
      "href",
      "/applications/app-99?tab=interviews",
    );
  });

  it("gates queries and hides forbidden widgets for interview-only role", () => {
    mockPermissions.allowed = new Set<Permission>(["interview:view"]);
    mockUpcomingInterviews.data = {
      data: [
        {
          id: "int-1",
          applicationId: "app-5",
          jobId: "job-1",
          jobTitle: "Backend Engineer",
          candidateName: "Le Van C",
          scheduledAt: "2026-12-20T09:00:00.000Z",
          type: "HR_SCREENING",
          format: "MEET",
          linkOrLocation: "https://meet.google.com/abc",
          interviewer: "Hai Admin",
          round: 1,
          createdAt: "2026-12-01T00:00:00.000Z",
          updatedAt: "2026-12-01T00:00:00.000Z",
        },
      ],
      total: 1,
      page: 1,
      limit: 25,
      totalPages: 1,
    };

    render(<DashboardPage />);

    expect(screen.queryByText("Bắt đầu tuyển dụng")).not.toBeInTheDocument();
    expect(capturedEnabledFlags.publishedJobs).toBe(false);
    expect(capturedEnabledFlags.apps).toBe(false);
    expect(capturedEnabledFlags.candidates).toBe(false);
    expect(capturedEnabledFlags.sourcingStats).toBe(false);
    expect(capturedEnabledFlags.upcomingInterviews).toBe(true);

    expect(screen.queryByText("Quy trình tuyển dụng")).not.toBeInTheDocument();
    expect(screen.getByText("Le Van C")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Le Van C/i })).toHaveAttribute(
      "href",
      "/interviews",
    );
  });

  it("shows error banner with retry instead of empty state when jobs query fails", () => {
    mockPublishedJobs.isError = true;

    render(<DashboardPage />);

    expect(screen.queryByText("Bắt đầu tuyển dụng")).not.toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Không thể tải một số dữ liệu tổng quan",
    );

    fireEvent.click(screen.getByRole("button", { name: /Tải lại dữ liệu/i }));
    expect(mockPublishedJobs.refetch).toHaveBeenCalledTimes(1);
  });
});
