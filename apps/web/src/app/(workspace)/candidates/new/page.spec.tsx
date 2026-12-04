import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import AddCandidatePage from "./page";

const mockPush = vi.fn();
const mockReplace = vi.fn();
const mockMutateAsync = vi.fn();
const mockParseCvMutateAsync = vi.fn();
const mockToastSuccess = vi.fn();
const mockToastError = vi.fn();
const mockToastInfo = vi.fn();
const mockCreateObjectUrl = vi.fn(() => "blob:http://localhost/cv-preview-1");
const mockRevokeObjectUrl = vi.fn();
const mockPermState = vi.fn((_permission?: string) => ({
  allowed: true,
  isLoading: false,
}));
const mockAiStatusQuery = vi.fn((_options?: { enabled?: boolean }) => ({
  data: {
    enabled: true,
    features: { CV_PARSING: { enabled: true } },
  },
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace }),
}));

vi.mock("@/context/auth-context", () => ({
  useAuth: () => ({
    user: { id: "usr-1", organizationId: "org-1" },
    loading: false,
  }),
}));

vi.mock("@/hooks/use-has-permission", () => ({
  usePermissionState: (permission: string) => mockPermState(permission),
}));

vi.mock("@/hooks/use-queries", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/hooks/use-queries")>();
  return {
    ...actual,
    useAiStatusQuery: (options?: { enabled?: boolean }) =>
      mockAiStatusQuery(options),
    useCreateCandidateMutation: () => ({ mutateAsync: mockMutateAsync }),
    useParseCandidateCvMutation: () => ({
      mutateAsync: mockParseCvMutateAsync,
      isPending: false,
    }),
    useDebouncedCandidateDuplicateCheck: () => ({ data: undefined }),
  };
});

vi.mock("@/lib/toast", () => ({
  toast: {
    success: (...args: unknown[]) => mockToastSuccess(...args),
    error: (...args: unknown[]) => mockToastError(...args),
    info: (...args: unknown[]) => mockToastInfo(...args),
  },
}));

describe("AddCandidatePage (/candidates/new)", () => {
  const originalCreateObjectURL = window.URL.createObjectURL;
  const originalRevokeObjectURL = window.URL.revokeObjectURL;

  beforeEach(() => {
    vi.clearAllMocks();
    window.URL.createObjectURL = mockCreateObjectUrl;
    window.URL.revokeObjectURL = mockRevokeObjectUrl;
    mockPermState.mockImplementation(() => ({
      allowed: true,
      isLoading: false,
    }));
    mockAiStatusQuery.mockReturnValue({
      data: {
        enabled: true,
        features: { CV_PARSING: { enabled: true } },
      },
    });
    mockMutateAsync.mockResolvedValue({ id: "cand-new-1" });
  });

  afterEach(() => {
    window.URL.createObjectURL = originalCreateObjectURL;
    window.URL.revokeObjectURL = originalRevokeObjectURL;
  });

  it("redirects unauthorized users back to /candidates", () => {
    mockPermState.mockReturnValue({ allowed: false, isLoading: false });
    render(<AddCandidatePage />);
    expect(mockReplace).toHaveBeenCalledWith("/candidates");
  });

  it("validates required inputs and submits FormData to create candidate", async () => {
    const { container } = render(<AddCandidatePage />);

    const firstNameInput = container.querySelector(
      "#candidate-new-firstName",
    ) as HTMLInputElement;
    const lastNameInput = container.querySelector(
      "#candidate-new-lastName",
    ) as HTMLInputElement;
    const emailInput = container.querySelector(
      "#candidate-new-email",
    ) as HTMLInputElement;

    fireEvent.change(firstNameInput, { target: { value: "Minh" } });
    fireEvent.change(lastNameInput, { target: { value: "Nguyen" } });
    fireEvent.change(emailInput, { target: { value: "minh@example.com" } });

    const form = container.querySelector("form") as HTMLFormElement;
    fireEvent.submit(form);

    await waitFor(() => {
      expect(mockMutateAsync).toHaveBeenCalledTimes(1);
    });
    const submittedFormData = mockMutateAsync.mock.calls[0]?.[0] as FormData;
    expect(submittedFormData.get("firstName")).toBe("Minh");
    expect(submittedFormData.get("lastName")).toBe("Nguyen");
    expect(submittedFormData.get("email")).toBe("minh@example.com");
    expect(mockToastSuccess).toHaveBeenCalled();
    expect(mockPush).toHaveBeenCalledWith("/candidates");
  });

  it("blocks invalid form submission before calling mutation", () => {
    const { container } = render(<AddCandidatePage />);
    const form = container.querySelector("form") as HTMLFormElement;
    fireEvent.submit(form);
    expect(mockMutateAsync).not.toHaveBeenCalled();
  });

  it("extracts CV details via AI, populates fields, and supports 1-click undo", async () => {
    mockParseCvMutateAsync.mockResolvedValueOnce({
      fields: {
        firstName: "Tuấn",
        lastName: "Nguyễn Anh",
        displayName: "Tony Nguyen",
        email: "tuan@example.com",
        phone: "0912345678",
        gender: "MALE",
        dateOfBirth: "1998-05-12",
      },
      extractedFieldCount: 7,
      provider: "GEMINI",
      modelId: "gemini-4-hydrogen",
      usedPdfAttachment: true,
    });

    const { container } = render(<AddCandidatePage />);

    const firstNameInput = container.querySelector(
      "#candidate-new-firstName",
    ) as HTMLInputElement;
    const emailInput = container.querySelector(
      "#candidate-new-email",
    ) as HTMLInputElement;
    fireEvent.change(firstNameInput, { target: { value: "Existing" } });
    fireEvent.change(emailInput, { target: { value: "old@example.com" } });

    const fileInput = container.querySelector(
      'input[type="file"]',
    ) as HTMLInputElement;
    const pdfFile = new File(["%PDF-1.4\n%%EOF"], "CV_Nguyen_Anh_Tuan.pdf", {
      type: "application/pdf",
    });
    fireEvent.change(fileInput, { target: { files: [pdfFile] } });

    const parseBtn = screen.getByTestId("parse-cv-ai-btn") as HTMLButtonElement;
    expect(parseBtn.disabled).toBe(false);
    fireEvent.click(parseBtn);

    await waitFor(() => {
      expect(mockParseCvMutateAsync).toHaveBeenCalledWith(pdfFile);
    });

    await waitFor(() => {
      expect(firstNameInput.value).toBe("Tuấn");
      expect(
        (container.querySelector("#candidate-new-lastName") as HTMLInputElement)
          .value,
      ).toBe("Nguyễn Anh");
      expect(
        (
          container.querySelector(
            "#candidate-new-displayName",
          ) as HTMLInputElement
        ).value,
      ).toBe("Tony Nguyen");
      expect(emailInput.value).toBe("tuan@example.com");
      expect(
        (container.querySelector("#candidate-new-phone") as HTMLInputElement)
          .value,
      ).toBe("0912345678");
      expect(
        (container.querySelector("#candidate-new-dob") as HTMLInputElement)
          .value,
      ).toBe("1998-05-12");
    });

    expect(screen.getByTestId("ai-parse-filled-banner")).toBeTruthy();

    fireEvent.click(screen.getByTestId("undo-parse-cv-btn"));
    expect(firstNameInput.value).toBe("Existing");
    expect(emailInput.value).toBe("old@example.com");
    expect(screen.queryByTestId("ai-parse-filled-banner")).toBeNull();
  });

  it("disables AI parse button and shows settings hint when CV_PARSING AI is disabled", () => {
    mockAiStatusQuery.mockReturnValue({
      data: {
        enabled: false,
        features: { CV_PARSING: { enabled: false } },
      },
    });

    const { container } = render(<AddCandidatePage />);
    const fileInput = container.querySelector(
      'input[type="file"]',
    ) as HTMLInputElement;
    const pdfFile = new File(["%PDF-1.4\n%%EOF"], "resume.pdf", {
      type: "application/pdf",
    });
    fireEvent.change(fileInput, { target: { files: [pdfFile] } });

    const parseBtn = screen.getByTestId("parse-cv-ai-btn") as HTMLButtonElement;
    expect(parseBtn.disabled).toBe(true);
    expect(
      container.querySelector('a[href="/settings/integrations/ai"]'),
    ).toBeTruthy();
  });

  it("queries AI status and enables CV parsing for candidate:create users even without job:view", () => {
    mockPermState.mockImplementation((perm?: string) => ({
      allowed: perm === "candidate:create",
      isLoading: false,
    }));

    const { container } = render(<AddCandidatePage />);
    expect(mockAiStatusQuery).toHaveBeenCalledWith({ enabled: true });

    const fileInput = container.querySelector(
      'input[type="file"]',
    ) as HTMLInputElement;
    const pdfFile = new File(["%PDF-1.4\n%%EOF"], "resume.pdf", {
      type: "application/pdf",
    });
    fireEvent.change(fileInput, { target: { files: [pdfFile] } });

    const parseBtn = screen.getByTestId("parse-cv-ai-btn") as HTMLButtonElement;
    expect(parseBtn.disabled).toBe(false);
  });

  it("preserves intervening manual edits to unextracted fields when undoing AI fill", async () => {
    let resolveParse!: (value: unknown) => void;
    mockParseCvMutateAsync.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveParse = resolve;
        }),
    );

    const { container } = render(<AddCandidatePage />);
    const emailInput = container.querySelector(
      "#candidate-new-email",
    ) as HTMLInputElement;
    const phoneInput = container.querySelector(
      "#candidate-new-phone",
    ) as HTMLInputElement;

    fireEvent.change(emailInput, { target: { value: "before@example.com" } });

    const fileInput = container.querySelector(
      'input[type="file"]',
    ) as HTMLInputElement;
    const pdfFile = new File(["%PDF-1.4\n%%EOF"], "resume.pdf", {
      type: "application/pdf",
    });
    fireEvent.change(fileInput, { target: { files: [pdfFile] } });

    fireEvent.click(screen.getByTestId("parse-cv-ai-btn"));

    // User types phone number while AI parsing is still in flight
    fireEvent.change(phoneInput, { target: { value: "0999888777" } });

    resolveParse({
      fields: {
        firstName: null,
        lastName: null,
        displayName: null,
        email: "ai@example.com",
        phone: null,
        gender: null,
        dateOfBirth: null,
      },
      extractedFieldCount: 1,
      provider: "GEMINI",
      modelId: "gemini-4-hydrogen",
      usedPdfAttachment: true,
    });

    await waitFor(() => {
      expect(emailInput.value).toBe("ai@example.com");
    });
    expect(phoneInput.value).toBe("0999888777");

    fireEvent.click(screen.getByTestId("undo-parse-cv-btn"));
    expect(emailInput.value).toBe("before@example.com");
    expect(phoneInput.value).toBe("0999888777");
  });

  it("opens DocumentPreviewModal for uploaded CV via preview button and revokes blob URL", () => {
    const { container, unmount } = render(<AddCandidatePage />);

    const fileInput = container.querySelector(
      'input[type="file"]',
    ) as HTMLInputElement;
    const pdfFile = new File(["%PDF-1.4\n%%EOF"], "candidate_cv.pdf", {
      type: "application/pdf",
    });
    fireEvent.change(fileInput, { target: { files: [pdfFile] } });

    const previewBtn = screen.getByTestId("preview-cv-btn");
    expect(previewBtn).toBeTruthy();
    expect(screen.queryByTitle("candidate_cv.pdf")).toBeNull();

    fireEvent.click(previewBtn);

    expect(mockCreateObjectUrl).toHaveBeenCalledWith(pdfFile);
    const iframe = screen.getByTitle("candidate_cv.pdf") as HTMLIFrameElement;
    expect(iframe.src).toBe("blob:http://localhost/cv-preview-1");

    unmount();
    expect(mockRevokeObjectUrl).toHaveBeenCalledWith(
      "blob:http://localhost/cv-preview-1",
    );
  });

  it("displays an error alert and toast when AI CV parsing fails", async () => {
    mockParseCvMutateAsync.mockRejectedValueOnce(new Error("Provider failed"));

    const { container } = render(<AddCandidatePage />);
    const fileInput = container.querySelector(
      'input[type="file"]',
    ) as HTMLInputElement;
    const pdfFile = new File(["%PDF-1.4\n%%EOF"], "resume.pdf", {
      type: "application/pdf",
    });
    fireEvent.change(fileInput, { target: { files: [pdfFile] } });

    fireEvent.click(screen.getByTestId("parse-cv-ai-btn"));

    await waitFor(() => {
      expect(mockToastError).toHaveBeenCalledTimes(1);
    });
    expect(container.querySelector("#candidate-new-error")).toBeTruthy();
  });

  it("filters letters/symbols in phone input, blocks invalid length on submit, and submits canonical format", async () => {
    const { container } = render(<AddCandidatePage />);

    const firstNameInput = container.querySelector(
      "#candidate-new-firstName",
    ) as HTMLInputElement;
    const lastNameInput = container.querySelector(
      "#candidate-new-lastName",
    ) as HTMLInputElement;
    const emailInput = container.querySelector(
      "#candidate-new-email",
    ) as HTMLInputElement;
    const phoneInput = container.querySelector(
      "#candidate-new-phone",
    ) as HTMLInputElement;

    fireEvent.change(firstNameInput, { target: { value: "Tuấn" } });
    fireEvent.change(lastNameInput, { target: { value: "Nguyễn" } });
    fireEvent.change(emailInput, { target: { value: "tuan@example.com" } });

    // Live input strips letters, special symbols, and extra '+'
    fireEvent.change(phoneInput, { target: { value: "abc+84 912-345@!" } });
    expect(phoneInput.value).toBe("+84 912-345");

    // Too-short phone blocks submission
    fireEvent.change(phoneInput, { target: { value: "12345" } });
    const form = container.querySelector("form") as HTMLFormElement;
    fireEvent.submit(form);
    expect(mockMutateAsync).not.toHaveBeenCalled();

    // Valid formatted phone canonicalizes on blur and submits clean [+]digits
    fireEvent.change(phoneInput, { target: { value: "+84 (912) 345-678" } });
    fireEvent.blur(phoneInput);
    expect(phoneInput.value).toBe("+84912345678");

    fireEvent.submit(form);
    await waitFor(() => {
      expect(mockMutateAsync).toHaveBeenCalledTimes(1);
    });
    const submittedFormData = mockMutateAsync.mock.calls[0]?.[0] as FormData;
    expect(submittedFormData.get("phone")).toBe("+84912345678");
  });

  it("preserves manual edits made to parsed fields after AI fill when clicking undo", async () => {
    mockParseCvMutateAsync.mockResolvedValueOnce({
      fields: {
        firstName: "ParsedFirst",
        lastName: "ParsedLast",
        displayName: null,
        email: "parsed@example.com",
        phone: null,
        gender: null,
        dateOfBirth: null,
      },
      extractedFieldCount: 3,
      provider: "GEMINI",
      modelId: "gemini-4-hydrogen",
      usedPdfAttachment: true,
    });

    const { container } = render(<AddCandidatePage />);
    const firstNameInput = container.querySelector(
      "#candidate-new-firstName",
    ) as HTMLInputElement;
    const lastNameInput = container.querySelector(
      "#candidate-new-lastName",
    ) as HTMLInputElement;
    const emailInput = container.querySelector(
      "#candidate-new-email",
    ) as HTMLInputElement;

    fireEvent.change(firstNameInput, { target: { value: "BeforeFirst" } });
    fireEvent.change(lastNameInput, { target: { value: "BeforeLast" } });

    const fileInput = container.querySelector(
      'input[type="file"]',
    ) as HTMLInputElement;
    const pdfFile = new File(["%PDF-1.4\n%%EOF"], "resume.pdf", {
      type: "application/pdf",
    });
    fireEvent.change(fileInput, { target: { files: [pdfFile] } });
    fireEvent.click(screen.getByTestId("parse-cv-ai-btn"));

    await waitFor(() => expect(firstNameInput.value).toBe("ParsedFirst"));

    // User manually edits firstName after AI populated it, leaving lastName & email untouched
    fireEvent.change(firstNameInput, { target: { value: "ManualOverride" } });

    fireEvent.click(screen.getByTestId("undo-parse-cv-btn"));
    expect(firstNameInput.value).toBe("ManualOverride");
    expect(lastNameInput.value).toBe("BeforeLast");
    expect(emailInput.value).toBe("");
  });

  it("ignores stale server field error when user edits field while create submit is pending", async () => {
    let rejectCreate!: (reason?: unknown) => void;
    mockMutateAsync.mockImplementationOnce(
      () =>
        new Promise((_, reject) => {
          rejectCreate = reject;
        }),
    );

    const { container } = render(<AddCandidatePage />);
    const firstNameInput = container.querySelector(
      "#candidate-new-firstName",
    ) as HTMLInputElement;
    const lastNameInput = container.querySelector(
      "#candidate-new-lastName",
    ) as HTMLInputElement;
    const emailInput = container.querySelector(
      "#candidate-new-email",
    ) as HTMLInputElement;

    fireEvent.change(firstNameInput, { target: { value: "Jane" } });
    fireEvent.change(lastNameInput, { target: { value: "Doe" } });
    fireEvent.change(emailInput, {
      target: { value: "old-create@example.com" },
    });

    fireEvent.submit(container.querySelector("form")!);

    fireEvent.change(emailInput, {
      target: { value: "new-create@example.com" },
    });

    rejectCreate({
      response: {
        status: 400,
        data: {
          statusCode: 400,
          code: "VALIDATION_ERROR",
          fieldErrors: { email: "Duplicate email" },
        },
      },
    });

    await waitFor(() => expect(mockMutateAsync).toHaveBeenCalledTimes(1));
    expect(emailInput).not.toHaveAttribute("aria-invalid");
    expect(container.querySelector("#candidate-new-email-error")).toBeNull();
    expect(container.querySelector("#candidate-new-error")).toBeTruthy();
  });
});
