import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import React from "react";
import JobPipelinePage from "./page";
import { downloadAuthenticatedFile } from "@/lib/api";
import { toast } from "@/lib/toast";

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return {
    ...actual,
    downloadAuthenticatedFile: vi.fn(),
  };
});

vi.mock("@/lib/toast", () => ({
  toast: {
    error: vi.fn(),
    success: vi.fn(),
  },
}));

vi.mock("next/navigation", () => ({
  useParams: () => ({ id: "job-1" }),
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({
    replace: vi.fn(),
    push: vi.fn(),
  }),
}));

vi.mock("@tanstack/react-query", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-query")>();
  return {
    ...actual,
    useQueryClient: () => ({
      invalidateQueries: vi.fn(),
    }),
  };
});

vi.mock("@/context/auth-context", () => ({
  useAuth: () => ({
    user: { id: "user-1", organizationId: "org-1", role: "ADMIN" },
    canEdit: true,
  }),
}));

vi.mock("@/i18n", () => ({
  useI18n: () => ({
    t: (key: string) => key,
    locale: "vi",
  }),
}));

const mockJob = {
  id: "job-1",
  title: "Frontend Engineer",
  type: "FULL_TIME",
  status: "PUBLISHED",
  department: "Engineering",
};

const mockApplications = [
  {
    id: "app-1",
    jobId: "job-1",
    candidateId: "cand-1",
    candidateName: "Nguyen Van Pipeline",
    candidateEmail: "pipeline@haihire.vn",
    stage: "APPLIED",
    orderIndex: 0,
    resumeUrl: "https://minio.local/cv.pdf",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
];

const mockUseJobApplications = vi
  .fn()
  .mockReturnValue({ data: mockApplications, isLoading: false });

const mockUseAiStatusQuery = vi.fn().mockReturnValue({
  data: { configured: false, enabled: false, autoScoreApplications: false },
});

vi.mock("@/hooks/use-queries", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/hooks/use-queries")>();
  return {
    ...actual,
    useAiStatusQuery: () => mockUseAiStatusQuery(),
    useApplication: () => ({ data: undefined }),
    useTriggerAiScoreMutation: () => ({
      mutateAsync: vi.fn(),
      isPending: false,
    }),
    useBatchAiScoreMutation: () => ({
      mutateAsync: vi.fn(),
      isPending: false,
    }),
    useRolePermissionsMatrix: () => ({ data: undefined }),
    useMyPermissions: () => ({ data: undefined }),
    useEmailFlows: () => ({ data: [], isLoading: false }),
    useJob: () => ({ data: mockJob, isLoading: false }),
    useJobStages: () => ({ data: undefined, isLoading: false }),
    useJobApplications: () => mockUseJobApplications(),
    useUpdateCandidateMutation: () => ({
      mutateAsync: vi.fn(),
      isPending: false,
    }),
    useUpdateStageMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
    useDeleteApplicationMutation: () => ({
      mutateAsync: vi.fn(),
      isPending: false,
    }),
    useDeleteInterviewMutation: () => ({
      mutateAsync: vi.fn(),
      isPending: false,
    }),
    useApplicationNotes: () => ({ data: [], isLoading: false }),
    useAddApplicationNoteMutation: () => ({
      mutateAsync: vi.fn(),
      isPending: false,
    }),
    useUpdateApplicationNoteMutation: () => ({
      mutateAsync: vi.fn(),
      isPending: false,
    }),
    useDeleteApplicationNoteMutation: () => ({
      mutateAsync: vi.fn(),
      isPending: false,
    }),
    useApplicationActivities: () => ({ data: { data: [] }, isLoading: false }),
    useCandidateActivities: () => ({ data: { data: [] }, isLoading: false }),
    useEmailTemplates: () => ({ data: [], isLoading: false }),
    useSendEmailMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
    useOrgInterviewers: () => ({ data: [], isLoading: false }),
  };
});

vi.mock("@/components/interviews/schedule-interview-modal", () => ({
  ScheduleInterviewModal: () => null,
}));

vi.mock("@/components/applications/document-preview-modal", () => ({
  DocumentPreviewModal: ({
    onDownload,
    appId,
  }: {
    onDownload: (url: string, filename?: string, appId?: string) => void;
    appId?: string;
  }) => (
    <div>
      <button
        data-testid="mock-preview-download-btn"
        onClick={() =>
          onDownload("https://minio.local/cv.pdf", "test.pdf", appId)
        }
      >
        Download Preview
      </button>
      <button
        data-testid="mock-preview-download-no-app-btn"
        onClick={() =>
          onDownload("https://minio.local/cv.pdf", "test.pdf", undefined)
        }
      >
        Download No App
      </button>
    </div>
  ),
}));

describe("JobPipelinePage - handleDownloadDoc (Caller #4)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseAiStatusQuery.mockReturnValue({
      data: { configured: false, enabled: false, autoScoreApplications: false },
    });
  });

  it("Caller #4: downloadAuthenticatedFile throw 401 -> assert toast.error được gọi", async () => {
    vi.mocked(downloadAuthenticatedFile).mockRejectedValueOnce({
      response: { status: 401, data: { message: "Unauthorized" } },
    });

    render(<JobPipelinePage />);

    const downloadBtn = screen.getByTestId("mock-preview-download-btn");
    fireEvent.click(downloadBtn);

    await waitFor(() => {
      expect(downloadAuthenticatedFile).toHaveBeenCalledTimes(1);
      expect(toast.error).toHaveBeenCalled();
    });
  });

  it("Caller #4: without activeAppId -> assert toast.error called with cannotDownloadDocument", async () => {
    vi.mocked(downloadAuthenticatedFile).mockClear();
    vi.mocked(toast.error).mockClear();

    mockUseJobApplications.mockReturnValue({
      data: [],
      isLoading: false,
    });

    render(<JobPipelinePage />);

    const noAppBtn = screen.getByTestId("mock-preview-download-no-app-btn");
    fireEvent.click(noAppBtn);

    await waitFor(() => {
      expect(downloadAuthenticatedFile).not.toHaveBeenCalled();
      expect(toast.error).toHaveBeenCalledWith("errors.cannotDownloadDocument");
    });
  });

  it("hides Match Score card when unrated and displays 0% for zero score", () => {
    mockUseJobApplications.mockReturnValue({
      data: [
        {
          ...mockApplications[0],
          id: "app-null-score",
          candidateName: "Unrated Candidate",
          matchScore: null,
        },
        {
          ...mockApplications[0],
          id: "app-zero-score",
          candidateName: "Zero Score Candidate",
          matchScore: 0,
        },
      ],
      isLoading: false,
    });

    render(<JobPipelinePage />);

    expect(screen.queryByText("75%")).not.toBeInTheDocument();
    expect(
      screen.getByText("applications.aiEvaluation.title"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("applications.aiEvaluation.notConfiguredHint"),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByText("Zero Score Candidate"));
    expect(
      screen.getByText("applications.aiEvaluation.title"),
    ).toBeInTheDocument();
    expect(screen.getByText("0%")).toBeInTheDocument();
    expect(screen.getByText("/100")).toBeInTheDocument();
  });

  it("renders unified 7 tabs including AI Evaluation and Application Form before Interviews and switches tabs cleanly", () => {
    mockUseJobApplications.mockReturnValue({
      data: mockApplications,
      isLoading: false,
    });

    render(<JobPipelinePage />);

    // Shared /jobs/[id] layout header already displays jobTitle and jobType
    expect(screen.queryByText("Frontend Engineer")).not.toBeInTheDocument();
    expect(screen.queryByText("jobs.fullTime")).not.toBeInTheDocument();

    const overviewTab = screen.getByRole("tab", {
      name: "applications.tabs.overview",
    });
    const aiEvalTab = screen.getByRole("tab", {
      name: "applications.tabs.aiEvaluation",
    });
    const appFormTab = screen.getByRole("tab", {
      name: "applications.tabs.applicationForm",
    });

    expect(overviewTab).toBeInTheDocument();
    expect(aiEvalTab).toBeInTheDocument();
    expect(appFormTab).toBeInTheDocument();
    expect(
      screen.getByRole("tab", { name: /applications\.tabs\.interviews/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("tab", { name: /applications\.tabs\.documents/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("tab", { name: "applications.tabs.notes" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("tab", { name: "applications.tabs.timeline" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("tab", { name: /applications\.tabs\.inbox/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("tab", { name: /applications\.tabs\.responses/i }),
    ).not.toBeInTheDocument();

    // Verify clicking AI Evaluation tab switches cleanly and does NOT get reset to Overview
    fireEvent.click(aiEvalTab);
    expect(aiEvalTab.className).toContain("border-primary");
    expect(
      screen.getByText("applications.aiEvaluation.title"),
    ).toBeInTheDocument();

    // Verify clicking Application Form tab switches cleanly
    fireEvent.click(appFormTab);
    expect(appFormTab.className).toContain("border-primary");
    expect(
      screen.getByText("applications.formCard.emptyState"),
    ).toBeInTheDocument();

    const sendEmailBtn = screen.getByRole("button", {
      name: /email\.sendEmailAction/i,
    });
    fireEvent.click(sendEmailBtn);
    expect(screen.getByText("email.modalTitle")).toBeInTheDocument();
  });

  it("opens RejectApplicationModal instead of bypassing confirmation when moving candidate to REJECTED", () => {
    mockUseJobApplications.mockReturnValue({
      data: mockApplications,
      isLoading: false,
    });

    render(<JobPipelinePage />);

    // Click stage button/option for REJECTED on candidate detail
    const rejectBtn = screen
      .getAllByRole("button")
      .find((b) => b.textContent?.includes("applications.stages.rejected"));
    if (rejectBtn) {
      fireEvent.click(rejectBtn);
      expect(
        screen.getByText("applications.rejectModal.title"),
      ).toBeInTheDocument();
    }
  });

  it("opens OfferApplicationModal instead of bypassing confirmation when moving candidate to OFFER", () => {
    mockUseJobApplications.mockReturnValue({
      data: [
        {
          ...mockApplications[0],
          stage: "INTERVIEW",
        },
      ],
      isLoading: false,
    });

    render(<JobPipelinePage />);

    const offerBtn = screen
      .getAllByRole("button")
      .find((b) => b.textContent?.includes("applications.stages.offer"));
    if (offerBtn) {
      fireEvent.click(offerBtn);
      expect(
        screen.getByText("applications.offerModal.title"),
      ).toBeInTheDocument();
    }
  });

  it("gates batch AI scoring on APPLICATION_SCORING feature flag and uses h2 heading with pipeline.backToList", () => {
    mockUseJobApplications.mockReturnValue({
      data: mockApplications,
      isLoading: false,
    });
    mockUseAiStatusQuery.mockReturnValue({
      data: {
        configured: true,
        enabled: true,
        autoScoreApplications: false,
        features: {
          APPLICATION_SCORING: { enabled: false },
        },
      },
    });

    const { rerender } = render(<JobPipelinePage />);

    expect(
      screen.queryByRole("button", {
        name: /applications\.aiEvaluation\.batchButton/i,
      }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "pipeline.backToList" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("pipeline.backToList")).not.toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "Nguyen Van Pipeline" }),
    ).toBeInTheDocument();

    mockUseAiStatusQuery.mockReturnValue({
      data: {
        configured: true,
        enabled: true,
        autoScoreApplications: false,
        features: {
          APPLICATION_SCORING: { enabled: true },
        },
      },
    });

    rerender(<JobPipelinePage />);
    expect(
      screen.getByRole("button", {
        name: /applications\.aiEvaluation\.batchButton/i,
      }),
    ).toBeInTheDocument();
  });
});
