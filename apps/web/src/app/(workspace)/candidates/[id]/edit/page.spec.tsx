import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import EditCandidatePage from "./page";

const VALID_CAND_ID = "550e8400-e29b-41d4-a716-446655440000";
let mockParamId = VALID_CAND_ID;
const mockPush = vi.fn();
const mockReplace = vi.fn();
const mockUseCandidate = vi.fn();
const mockUpdateMutate = vi.fn();
const mockPermState = vi.fn(() => ({ allowed: true, isLoading: false }));

vi.mock("next/navigation", () => ({
  useParams: () => ({ id: mockParamId }),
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

vi.mock("@/hooks/use-queries", () => ({
  useCandidate: (...args: unknown[]) => mockUseCandidate(...args),
  useDebouncedCandidateDuplicateCheck: () => ({ data: undefined }),
  useUpdateCandidateDetailsMutation: () => ({ mutateAsync: mockUpdateMutate }),
}));

vi.mock("@/lib/toast", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

describe("EditCandidatePage (/candidates/[id]/edit)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockParamId = VALID_CAND_ID;
    mockPermState.mockReturnValue({ allowed: true, isLoading: false });
    mockUpdateMutate.mockResolvedValue({ id: VALID_CAND_ID });
    mockUseCandidate.mockReturnValue({
      isLoading: false,
      data: {
        id: VALID_CAND_ID,
        firstName: "Alice",
        lastName: "Tran",
        displayName: "Tran Alice",
        email: "alice@example.com",
        phone: "0901234567",
        gender: "FEMALE",
        dateOfBirth: "1996-05-01T00:00:00.000Z",
        applicationsCount: 2,
        allDocuments: [
          {
            id: "doc-1",
            name: "cv.pdf",
            url: "cv.pdf",
            createdAt: "2026-11-01T00:00:00.000Z",
          },
        ],
        createdAt: "2026-11-01T00:00:00.000Z",
        updatedAt: "2026-11-15T00:00:00.000Z",
      },
    });
  });

  it("renders 404 StatusState when candidate UUID is invalid", () => {
    mockParamId = "not-a-uuid";
    mockUseCandidate.mockReturnValue({ isLoading: false, data: undefined });
    render(<EditCandidatePage />);

    expect(mockUpdateMutate).not.toHaveBeenCalled();
    const backBtn = screen.getByRole("button");
    fireEvent.click(backBtn);
    expect(mockPush).toHaveBeenCalledWith("/candidates");
  });

  it("hydrates candidate fields and submits updated payload", async () => {
    const { container } = render(<EditCandidatePage />);

    const emailInput = container.querySelector(
      "#candidate-edit-email",
    ) as HTMLInputElement;
    await waitFor(() => expect(emailInput.value).toBe("alice@example.com"));

    fireEvent.change(emailInput, {
      target: { value: "alice.new@example.com" },
    });

    const form = container.querySelector("form") as HTMLFormElement;
    fireEvent.submit(form);

    await waitFor(() => {
      expect(mockUpdateMutate).toHaveBeenCalledWith({
        id: VALID_CAND_ID,
        data: expect.objectContaining({
          firstName: "Alice",
          lastName: "Tran",
          email: "alice.new@example.com",
          gender: "FEMALE",
        }),
      });
    });
    expect(mockPush).toHaveBeenCalledWith(`/candidates/${VALID_CAND_ID}`);
  });

  it("filters letters in phone input, blocks invalid length on submit, and canonicalizes on blur", async () => {
    const { container } = render(<EditCandidatePage />);

    const phoneInput = container.querySelector(
      "#candidate-edit-phone",
    ) as HTMLInputElement;
    await waitFor(() => expect(phoneInput.value).toBe("0901234567"));

    fireEvent.change(phoneInput, { target: { value: "abc12345!" } });
    expect(phoneInput.value).toBe("12345");

    const form = container.querySelector("form") as HTMLFormElement;
    fireEvent.submit(form);
    expect(mockUpdateMutate).not.toHaveBeenCalled();
    expect(phoneInput).toHaveAttribute("aria-invalid", "true");
    expect(container.querySelector("#candidate-edit-phone-error")).toBeTruthy();

    fireEvent.change(phoneInput, { target: { value: "+84 901-234.567" } });
    fireEvent.blur(phoneInput);
    expect(phoneInput.value).toBe("+84901234567");

    fireEvent.submit(form);
    await waitFor(() => {
      expect(mockUpdateMutate).toHaveBeenCalledWith({
        id: VALID_CAND_ID,
        data: expect.objectContaining({
          phone: "+84901234567",
        }),
      });
    });
  });

  it("rejects malformed TLD emails locally and highlights email field on server VALIDATION_ERROR", async () => {
    const { container } = render(<EditCandidatePage />);

    const emailInput = container.querySelector(
      "#candidate-edit-email",
    ) as HTMLInputElement;
    await waitFor(() => expect(emailInput.value).toBe("alice@example.com"));

    // Domain extension ending in a digit ("com1") must be caught by shared email validator and highlighted inline
    fireEvent.change(emailInput, {
      target: { value: "nguyen.thi.minh.52@example.com1" },
    });
    const form = container.querySelector("form") as HTMLFormElement;
    fireEvent.submit(form);

    expect(mockUpdateMutate).not.toHaveBeenCalled();
    expect(emailInput).toHaveAttribute("aria-invalid", "true");
    expect(container.querySelector("#candidate-edit-email-error")).toBeTruthy();
    expect(container.querySelector("#candidate-edit-error")).toBeNull();

    // Editing email clears the error
    fireEvent.change(emailInput, {
      target: { value: "alice.server@example.com" },
    });
    expect(emailInput).not.toHaveAttribute("aria-invalid");
    expect(container.querySelector("#candidate-edit-email-error")).toBeNull();

    // Server structured VALIDATION_ERROR highlights email field instead of generic banner
    mockUpdateMutate.mockRejectedValueOnce({
      response: {
        status: 400,
        data: {
          statusCode: 400,
          code: "VALIDATION_ERROR",
          message: ["email: Invalid email address"],
          fieldErrors: { email: "Invalid email address" },
        },
      },
    });
    fireEvent.submit(form);

    await waitFor(() => {
      expect(emailInput).toHaveAttribute("aria-invalid", "true");
    });
    expect(container.querySelector("#candidate-edit-email-error")).toBeTruthy();
    expect(container.querySelector("#candidate-edit-error")).toBeNull();
  });

  it("renders the left summary card matching the 2-column candidate form layout", async () => {
    render(<EditCandidatePage />);

    const summaryCard = await screen.findByTestId(
      "candidate-edit-summary-card",
    );
    expect(summaryCard.textContent).toContain("Tran Alice");
    expect(summaryCard.textContent).toContain("alice@example.com");

    const profileLink = screen.getByTestId(
      "candidate-edit-view-profile-link",
    ) as HTMLAnchorElement;
    expect(profileLink.getAttribute("href")).toBe(
      `/candidates/${VALID_CAND_ID}`,
    );
  });
});
