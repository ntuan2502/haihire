import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, waitFor } from "@testing-library/react";
import AddCandidatePage from "./page";

const mockPush = vi.fn();
const mockReplace = vi.fn();
const mockMutateAsync = vi.fn();
const mockToastSuccess = vi.fn();
const mockPermState = vi.fn(() => ({ allowed: true, isLoading: false }));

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

vi.mock("@/hooks/use-queries", () => ({
  useCreateCandidateMutation: () => ({ mutateAsync: mockMutateAsync }),
  useDebouncedCandidateDuplicateCheck: () => ({ data: undefined }),
}));

vi.mock("@/lib/toast", () => ({
  toast: { success: (...args: unknown[]) => mockToastSuccess(...args) },
}));

describe("AddCandidatePage (/candidates/new)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPermState.mockReturnValue({ allowed: true, isLoading: false });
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
});
