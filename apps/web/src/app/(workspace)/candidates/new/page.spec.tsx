import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import AddCandidatePage from "./page";

const mockPush = vi.fn();
const mockReplace = vi.fn();
const mockMutateAsync = vi.fn();
const mockParseCvMutateAsync = vi.fn();
const mockToastSuccess = vi.fn();
const mockToastError = vi.fn();
const mockToastInfo = vi.fn();
const mockPermState = vi.fn(() => ({ allowed: true, isLoading: false }));
const mockAiStatusState = vi.fn(() => ({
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
  usePermissionState: () => mockPermState(),
}));

vi.mock("@/hooks/use-ai-setting-queries", () => ({
  useAiStatusQuery: () => mockAiStatusState(),
}));

vi.mock("@/hooks/use-queries", () => ({
  useCreateCandidateMutation: () => ({ mutateAsync: mockMutateAsync }),
  useParseCandidateCvMutation: () => ({
    mutateAsync: mockParseCvMutateAsync,
    isPending: false,
  }),
  useDebouncedCandidateDuplicateCheck: () => ({ data: undefined }),
}));

vi.mock("@/lib/toast", () => ({
  toast: {
    success: (...args: unknown[]) => mockToastSuccess(...args),
    error: (...args: unknown[]) => mockToastError(...args),
    info: (...args: unknown[]) => mockToastInfo(...args),
  },
}));

describe("AddCandidatePage (/candidates/new)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPermState.mockReturnValue({ allowed: true, isLoading: false });
    mockAiStatusState.mockReturnValue({
      data: {
        enabled: true,
        features: { CV_PARSING: { enabled: true } },
      },
    });
    mockMutateAsync.mockResolvedValue({ id: "cand-new-1" });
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
    mockAiStatusState.mockReturnValue({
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
});
