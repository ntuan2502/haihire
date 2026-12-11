import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import JobSettingsPage from "./page";

const mockUseJob = vi.fn();
const mockUsePermissionState = vi.fn(() => ({
  allowed: true,
  isLoading: false,
}));

vi.mock("next/navigation", () => ({
  useParams: () => ({ id: "job-123" }),
}));

vi.mock("@/hooks/use-queries", () => ({
  useJob: (...args: unknown[]) => mockUseJob(...args),
}));

vi.mock("@/hooks/use-has-permission", () => ({
  usePermissionState: () => mockUsePermissionState(),
}));

vi.mock("@/components/jobs/job-wizard-editor", () => ({
  JobWizardEditor: (props: {
    mode: string;
    initialJob: { id: string; title: string };
  }) => (
    <div data-testid="job-wizard-editor">
      <span>{props.mode}</span>
      <span>{props.initialJob.title}</span>
    </div>
  ),
}));

describe("JobSettingsPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUsePermissionState.mockReturnValue({
      allowed: true,
      isLoading: false,
    });
    mockUseJob.mockReturnValue({
      data: { id: "job-123", title: "Senior Platform Engineer" },
      isLoading: false,
    });
  });

  it("renders 403 StatusState when caller lacks job:update permission", () => {
    mockUsePermissionState.mockReturnValue({
      allowed: false,
      isLoading: false,
    });
    render(<JobSettingsPage />);

    expect(screen.queryByTestId("job-wizard-editor")).not.toBeInTheDocument();
    expect(mockUseJob).toHaveBeenCalledWith("job-123", { enabled: false });
    expect(screen.getByRole("link")).toHaveAttribute(
      "href",
      "/jobs/job-123/pipeline",
    );
  });

  it("renders JobWizardEditor in edit mode when job is loaded", () => {
    render(<JobSettingsPage />);

    expect(mockUseJob).toHaveBeenCalledWith("job-123", { enabled: true });
    expect(screen.getByTestId("job-wizard-editor")).toBeInTheDocument();
    expect(screen.getByText("edit")).toBeInTheDocument();
    expect(screen.getByText("Senior Platform Engineer")).toBeInTheDocument();
  });

  it("renders loading while resolving permissions or job and 404 when job is missing", () => {
    mockUsePermissionState.mockReturnValue({
      allowed: false,
      isLoading: true,
    });
    const { rerender } = render(<JobSettingsPage />);
    expect(screen.queryByTestId("job-wizard-editor")).not.toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();

    mockUsePermissionState.mockReturnValue({
      allowed: true,
      isLoading: false,
    });
    mockUseJob.mockReturnValue({ data: null, isLoading: false });
    rerender(<JobSettingsPage />);
    expect(screen.queryByTestId("job-wizard-editor")).not.toBeInTheDocument();
    expect(screen.getByRole("link")).toHaveAttribute("href", "/jobs");
  });
});
