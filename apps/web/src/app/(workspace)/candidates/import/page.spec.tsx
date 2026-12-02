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

  it("redirects unauthorized users without candidate:create or candidate:view back to /candidates", () => {
    mockPermState.mockImplementation(() => ({
      allowed: false,
      isLoading: false,
    }));
    render(<ImportCandidatesPage />);
    expect(mockReplace).toHaveBeenCalledWith("/candidates");

    mockReplace.mockClear();
    mockPermState.mockImplementation((perm?: string) => ({
      allowed: perm !== "candidate:view",
      isLoading: false,
    }));
    render(<ImportCandidatesPage />);
    expect(mockReplace).toHaveBeenCalledWith("/candidates");
  });

  it("reports client-side oversized fields per row without blocking sibling rows from preview", async () => {
    mockPreviewMutateAsync.mockResolvedValueOnce({
      summary: {
        total: 1,
        ready: 1,
        duplicateExisting: 0,
        duplicateInFile: 0,
        errors: 0,
        phoneWarnings: 0,
      },
      rows: [
        {
          rowNumber: 3,
          firstName: "Valid",
          lastName: "Candidate",
          displayName: null,
          email: "valid@example.com",
          phone: null,
          gender: null,
          dateOfBirth: null,
          status: "READY",
          errorCode: null,
          existingCandidateId: null,
          alreadyAppliedToJob: false,
          phoneWarning: false,
        },
      ],
    });

    render(<ImportCandidatesPage />);

    const hugeName = "X".repeat(4500);
    const csvFile = new File(
      [
        `First Name,Last Name,Email\n${hugeName},Oversized,big@example.com\nValid,Candidate,valid@example.com\n`,
      ],
      "oversized.csv",
      { type: "text/csv" },
    );

    fireEvent.change(screen.getByTestId("csv-import-file-input"), {
      target: { files: [csvFile] },
    });
    await waitFor(() => {
      expect(
        (screen.getByTestId("import-continue-btn") as HTMLButtonElement)
          .disabled,
      ).toBe(false);
    });

    fireEvent.click(screen.getByTestId("import-continue-btn"));
    fireEvent.click(screen.getByTestId("import-validate-btn"));

    await waitFor(() => {
      expect(screen.getByTestId("import-commit-btn")).toBeTruthy();
    });
    expect(mockPreviewMutateAsync).toHaveBeenCalledTimes(1);
    const previewSentRows = mockPreviewMutateAsync.mock.calls[0]?.[0]
      ?.rows as Array<{ rowNumber: number }>;
    expect(previewSentRows).toHaveLength(1);
    expect(previewSentRows[0]?.rowNumber).toBe(3);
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

    const filterButtons = screen
      .getAllByRole("button")
      .filter((btn) => btn.hasAttribute("aria-pressed"));
    expect(filterButtons.length).toBe(4);
    expect(filterButtons[0].getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(filterButtons[1]);
    expect(filterButtons[1].getAttribute("aria-pressed")).toBe("true");
    expect(filterButtons[0].getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(filterButtons[0]);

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
    const commitPayload = mockCommitMutateAsync.mock.calls[0]?.[0] as Record<
      string,
      unknown
    >;
    expect("totalSummary" in commitPayload).toBe(false);
  });

  it("disables UPDATE strategy without candidate:update, renders accessible progress bar, and rejects malformed unclosed quotes", async () => {
    mockPermState.mockImplementation((perm?: string) => ({
      allowed: perm !== "candidate:update",
      isLoading: false,
    }));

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
          firstName: "New",
          lastName: "User",
          displayName: null,
          email: "new@example.com",
          phone: null,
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
          firstName: "An",
          lastName: "Lê",
          displayName: null,
          email: "an@example.com",
          phone: null,
          gender: null,
          dateOfBirth: null,
          status: "DUPLICATE_EXISTING",
          errorCode: null,
          existingCandidateId: "cand-1",
          alreadyAppliedToJob: false,
          phoneWarning: false,
        },
      ],
    });

    let resolveCommit: ((value: unknown) => void) | undefined;
    mockCommitMutateAsync.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveCommit = resolve;
        }),
    );

    render(<ImportCandidatesPage />);

    const unclosedFile = new File(
      ['First Name,Email\n"Broken,an@example.com\n'],
      "broken-quote.csv",
      { type: "text/csv" },
    );
    const fileInput = screen.getByTestId("csv-import-file-input");
    fireEvent.change(fileInput, { target: { files: [unclosedFile] } });
    await waitFor(() => {
      expect(screen.getByRole("alert")).toBeTruthy();
    });

    const validFile = new File(
      [
        "First Name,Last Name,Email\nNew,User,new@example.com\nAn,Lê,an@example.com\n",
      ],
      "ok.csv",
      { type: "text/csv" },
    );
    fireEvent.change(fileInput, { target: { files: [validFile] } });
    await waitFor(() => {
      expect(
        (screen.getByTestId("import-continue-btn") as HTMLButtonElement)
          .disabled,
      ).toBe(false);
    });

    fireEvent.click(screen.getByTestId("import-continue-btn"));
    fireEvent.click(screen.getByTestId("import-validate-btn"));
    await waitFor(() => {
      expect(screen.getByTestId("import-commit-btn")).toBeTruthy();
    });

    const radios = screen.getAllByRole("radio") as HTMLInputElement[];
    const updateRadio = radios.find((r) => r.value === "UPDATE");
    expect(updateRadio?.disabled).toBe(true);

    fireEvent.click(screen.getByTestId("import-commit-btn"));
    await waitFor(() => {
      const progressBar = screen.getByRole("progressbar");
      expect(progressBar.getAttribute("aria-valuenow")).toBe("0");
      expect(progressBar.getAttribute("aria-valuemin")).toBe("0");
      expect(progressBar.getAttribute("aria-valuemax")).toBe("100");
      expect(screen.getByRole("status")).toBeTruthy();
    });

    resolveCommit?.({
      summary: {
        total: 1,
        created: 0,
        updated: 0,
        skipped: 1,
        failed: 0,
        applicationsCreated: 0,
      },
      rows: [
        {
          rowNumber: 2,
          email: "an@example.com",
          outcome: "SKIPPED",
          errorCode: null,
          candidateId: "cand-1",
          applicationCreated: false,
        },
      ],
    });
    await waitFor(() => {
      expect(screen.getByTestId("import-done-panel")).toBeTruthy();
    });
  });

  it("ignores stale async file reads if a newer upload starts before completion", async () => {
    render(<ImportCandidatesPage />);

    let resolveSlowRead: ((text: string) => void) | undefined;
    const slowFile = new File(["placeholder"], "slow.csv", {
      type: "text/csv",
    });
    Object.defineProperty(slowFile, "text", {
      value: () =>
        new Promise<string>((resolve) => {
          resolveSlowRead = resolve;
        }),
    });

    const fastFile = new File(
      ["First Name,Last Name,Email\nFast,Candidate,fast@example.com\n"],
      "fast.csv",
      { type: "text/csv" },
    );

    const fileInput = screen.getByTestId("csv-import-file-input");
    fireEvent.change(fileInput, { target: { files: [slowFile] } });
    fireEvent.change(fileInput, { target: { files: [fastFile] } });

    await waitFor(() => {
      expect(
        (screen.getByTestId("import-continue-btn") as HTMLButtonElement)
          .disabled,
      ).toBe(false);
    });
    expect(screen.getByText("fast.csv")).toBeTruthy();

    resolveSlowRead?.(
      "First Name,Last Name,Email\nSlow,Stale,slow@example.com\n",
    );
    await waitFor(() => {
      expect(screen.getByText("fast.csv")).toBeTruthy();
    });
    expect(screen.queryByText("slow.csv")).toBeNull();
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
