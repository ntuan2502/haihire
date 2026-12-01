import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import JobSettingsPage from "./page";

const mockUseJob = vi.fn();
const mockUseHasPermission = vi.fn(() => true);

vi.mock("next/navigation", () => ({
  useParams: () => ({ id: "job-123" }),
}));

vi.mock("@/hooks/use-queries", () => ({
  useJob: (...args: unknown[]) => mockUseJob(...args),
}));

vi.mock("@/hooks/use-has-permission", () => ({
  useHasPermission: () => mockUseHasPermission(),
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
    mockUseHasPermission.mockReturnValue(true);
    mockUseJob.mockReturnValue({
      data: { id: "job-123", title: "Senior Platform Engineer" },
      isLoading: false,
    });
  });

  it("renders 403 StatusState when caller lacks job:update permission", () => {
    mockUseHasPermission.mockReturnValue(false);
    render(<JobSettingsPage />);

    expect(screen.queryByTestId("job-wizard-editor")).not.toBeInTheDocument();
    expect(screen.getByRole("link")).toHaveAttribute(
      "href",
      "/jobs/job-123/pipeline",
    );
  });

  it("renders JobWizardEditor in edit mode when job is loaded", () => {
    render(<JobSettingsPage />);

    expect(screen.getByTestId("job-wizard-editor")).toBeInTheDocument();
    expect(screen.getByText("edit")).toBeInTheDocument();
    expect(screen.getByText("Senior Platform Engineer")).toBeInTheDocument();
  });

  it("renders loading or empty state appropriately", () => {
    mockUseJob.mockReturnValue({ data: undefined, isLoading: true });
    render(<JobSettingsPage />);
    expect(screen.queryByTestId("job-wizard-editor")).not.toBeInTheDocument();

    mockUseJob.mockReturnValue({ data: null, isLoading: false });
    const { container } = render(<JobSettingsPage />);
    expect(container.firstChild).toBeNull();
  });
});
