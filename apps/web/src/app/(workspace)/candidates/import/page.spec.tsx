import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import ImportCandidatesPage from "./page";

const mockReplace = vi.fn();
const mockPreviewMutateAsync = vi.fn();
const mockCommitMutateAsync = vi.fn();
const mockToastError = vi.fn();
const mockPermState = vi.fn((_permission?: string) => ({
  allowed: true,
  isLoading: false,
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: mockReplace }),
}));

vi.mock("@/context/auth-context", () => ({
  useAuth: () => ({
    user: { id: "usr-1", organizationId: "org-1" },
    loading: false,
  }),
}));

vi.mock("@/hooks/use-has-permission", () => ({
  usePermissionState: (perm: string) => mockPermState(perm),
}));

vi.mock("@/hooks/use-queries", () => ({
  useAllJobs: () => ({
    data: [
      { id: "11111111-1111-4111-8111-111111111111", title: "Senior Backend" },
    ],
  }),
  usePreviewCandidateImportMutation: () => ({
    mutateAsync: mockPreviewMutateAsync,
  }),
  useCommitCandidateImportMutation: () => ({
    mutateAsync: mockCommitMutateAsync,
  }),
}));

vi.mock("@/lib/toast", () => ({
  toast: {
    error: (...args: unknown[]) => mockToastError(...args),
    success: vi.fn(),
    info: vi.fn(),
  },
}));

describe("ImportCandidatesPage (/candidates/import)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPermState.mockImplementation(() => ({
      allowed: true,
      isLoading: false,
    }));
  });

  it("redirects unauthorized users without candidate:create back to /candidates", () => {
    mockPermState.mockImplementation(() => ({
      allowed: false,
      isLoading: false,
    }));
    render(<ImportCandidatesPage />);
    expect(mockReplace).toHaveBeenCalledWith("/candidates");
  });

  it("walks through Upload -> Map columns -> Review -> Done steps for a valid CSV", async () => {
    mockPreviewMutateAsync.mockResolvedValueOnce({
      summary: {
        total: 2,
        ready: 1,
        duplicateExisting: 1,
        duplicateInFile: 0,
        errors: 0,
        phoneWarnings: 0,
      },
      rows: [
        {
          rowNumber: 2,
          firstName: "Tuấn",
          lastName: "Nguyễn Anh",
          displayName: null,
          email: "tuan@example.com",
          phone: "0912345678",
          gender: null,
          dateOfBirth: null,
          status: "READY",
          errorCode: null,
          existingCandidateId: null,
          alreadyAppliedToJob: false,
          phoneWarning: false,
        },
        {
          rowNumber: 3,
          firstName: "Lan",
          lastName: "Trần",
          displayName: null,
          email: "lan@example.com",
          phone: null,
          gender: null,
          dateOfBirth: null,
          status: "DUPLICATE_EXISTING",
          errorCode: null,
          existingCandidateId: "cand-2",
          alreadyAppliedToJob: false,
          phoneWarning: false,
        },
      ],
    });

    mockCommitMutateAsync.mockResolvedValueOnce({
      summary: {
        total: 2,
        created: 1,
        updated: 0,
        skipped: 1,
        failed: 0,
        applicationsCreated: 0,
      },
      rows: [
        {
          rowNumber: 2,
          email: "tuan@example.com",
          outcome: "CREATED",
          errorCode: null,
          candidateId: "cand-new-1",
          applicationCreated: false,
        },
        {
          rowNumber: 3,
          email: "lan@example.com",
          outcome: "SKIPPED",
          errorCode: null,
          candidateId: "cand-2",
          applicationCreated: false,
        },
      ],
    });

    render(<ImportCandidatesPage />);

    const continueBtn = screen.getByTestId(
      "import-continue-btn",
    ) as HTMLButtonElement;
    expect(continueBtn.disabled).toBe(true);

    const csvFile = new File(
      [
        "First Name,Last Name,Email,Phone\nTuấn,Nguyễn Anh,tuan@example.com,0912345678\nLan,Trần,lan@example.com,\n",
      ],
      "candidates.csv",
      { type: "text/csv" },
    );

    const fileInput = screen.getByTestId(
      "csv-import-file-input",
    ) as HTMLInputElement;
    fireEvent.change(fileInput, { target: { files: [csvFile] } });

    await waitFor(() => {
      expect(continueBtn.disabled).toBe(false);
    });

    // Step 1 -> Step 2 (Map columns)
    fireEvent.click(continueBtn);
    const validateBtn = screen.getByTestId(
      "import-validate-btn",
    ) as HTMLButtonElement;
    expect(validateBtn.disabled).toBe(false);

    // Step 2 -> Step 3 (Review)
    fireEvent.click(validateBtn);
    await waitFor(() => {
      expect(mockPreviewMutateAsync).toHaveBeenCalledTimes(1);
    });

    const commitBtn = screen.getByTestId(
      "import-commit-btn",
    ) as HTMLButtonElement;
    expect(commitBtn.disabled).toBe(false);

    // Step 3 -> Step 4 (Done)
    fireEvent.click(commitBtn);
    await waitFor(() => {
      expect(screen.getByTestId("import-done-panel")).toBeTruthy();
    });
    expect(mockCommitMutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        duplicateStrategy: "SKIP",
        isFinalBatch: true,
      }),
    );
  });

  it("shows encoding warning when replacement characters are detected in CSV", async () => {
    render(<ImportCandidatesPage />);

    const csvFile = new File(
      ["Full Name,Email\nNguy\uFFFDn An,an@example.com\n"],
      "broken.csv",
      { type: "text/csv" },
    );
    fireEvent.change(screen.getByTestId("csv-import-file-input"), {
      target: { files: [csvFile] },
    });

    await waitFor(() => {
      expect(screen.getByTestId("csv-encoding-warning")).toBeTruthy();
    });
  });
});
