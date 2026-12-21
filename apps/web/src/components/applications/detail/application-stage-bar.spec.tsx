import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { ApplicationStageBar } from "./application-stage-bar";
import type { Application } from "@/types";

const grantedPermissions = new Set<string>();

vi.mock("@/hooks/use-has-permission", () => ({
  useHasPermission: (permission: string) => grantedPermissions.has(permission),
}));

vi.mock("@/i18n", () => ({
  useI18n: () => ({
    t: (key: string) => key,
  }),
}));

vi.mock("@/i18n/optional", () => ({
  useOptionalI18n: () => ({
    locale: "en",
    setLocale: vi.fn(),
    isReady: true,
    t: (key: string) => key,
  }),
}));

vi.mock("@/components/jobs/pipeline/stage-selector", () => ({
  StageSelector: ({
    variant,
    className,
  }: {
    variant?: string;
    className?: string;
  }) => (
    <div
      data-testid={`stage-selector-${variant ?? "buttons"}`}
      className={className}
    />
  ),
}));

const sampleApp: Application = {
  id: "app-1",
  candidateId: "cand-1",
  jobId: "job-1",
  candidateName: "Nguyen Van A",
  candidateEmail: "a@example.com",
  stage: "APPLIED",
  orderIndex: 0,
  matchScore: null,
  createdAt: "2026-11-26T00:00:00Z",
  updatedAt: "2026-11-26T00:00:00Z",
};

function openDropdown(trigger: HTMLElement) {
  fireEvent.pointerDown(trigger, { button: 0, ctrlKey: false });
  fireEvent.click(trigger);
}

describe("ApplicationStageBar", () => {
  beforeEach(() => {
    grantedPermissions.clear();
  });

  it("includes both Send Email and Delete Application inside MobileOverflowMenu when both permissions are granted", () => {
    grantedPermissions.add("application:update_stage");
    grantedPermissions.add("email:send");
    grantedPermissions.add("application:delete");

    const onOpenSendEmail = vi.fn();
    const onOpenDeleteModal = vi.fn();

    render(
      <ApplicationStageBar
        app={sampleApp}
        isUpdatingStage={false}
        onSelectStage={vi.fn()}
        onOpenSendEmail={onOpenSendEmail}
        onOpenDeleteModal={onOpenDeleteModal}
      />,
    );

    const overflowTrigger = screen.getByRole("button", {
      name: "common.actions",
    });
    expect(overflowTrigger.className).toContain("@xl:hidden");

    openDropdown(overflowTrigger);
    const sendEmailItem = screen.getByRole("menuitem", {
      name: "email.sendEmailAction",
    });
    fireEvent.click(sendEmailItem);
    expect(onOpenSendEmail).toHaveBeenCalledTimes(1);

    openDropdown(overflowTrigger);
    const deleteItem = screen.getByRole("menuitem", {
      name: "applications.deleteApplication",
    });
    expect(deleteItem).toHaveAttribute("data-variant", "destructive");
    fireEvent.click(deleteItem);
    expect(onOpenDeleteModal).toHaveBeenCalledTimes(1);
  });

  it("still renders MobileOverflowMenu with Send Email on mobile when email:send is granted without application:delete", () => {
    grantedPermissions.add("email:send");

    const onOpenSendEmail = vi.fn();

    render(
      <ApplicationStageBar
        app={sampleApp}
        isUpdatingStage={false}
        onSelectStage={vi.fn()}
        onOpenSendEmail={onOpenSendEmail}
        onOpenDeleteModal={vi.fn()}
      />,
    );

    const overflowTrigger = screen.getByRole("button", {
      name: "common.actions",
    });
    expect(overflowTrigger.parentElement?.className).toContain("@xl:hidden");

    openDropdown(overflowTrigger);
    expect(
      screen.getByRole("menuitem", { name: "email.sendEmailAction" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("menuitem", {
        name: "applications.deleteApplication",
      }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "applications.deleteApplication" }),
    ).not.toBeInTheDocument();
  });

  it("uses @3xl container queries so drawers render the dropdown while wide pages keep inline stage buttons", () => {
    render(
      <ApplicationStageBar
        app={sampleApp}
        isUpdatingStage={false}
        onSelectStage={vi.fn()}
        onOpenDeleteModal={vi.fn()}
      />,
    );

    const dropdown = screen.getByTestId("stage-selector-dropdown");
    const buttons = screen.getByTestId("stage-selector-buttons");
    expect(dropdown.className).toContain("@3xl:hidden");
    expect(buttons.className).toContain("hidden");
    expect(buttons.className).toContain("@3xl:flex");
  });

  it("renders leadingAction first inside the stage bar when provided", () => {
    const { container } = render(
      <ApplicationStageBar
        app={sampleApp}
        isUpdatingStage={false}
        leadingAction={<button type="button">Back</button>}
        onSelectStage={vi.fn()}
        onOpenDeleteModal={vi.fn()}
      />,
    );

    const bar = container.firstElementChild;
    expect(bar?.firstElementChild?.tagName).toBe("BUTTON");
    expect(bar?.firstElementChild?.textContent).toBe("Back");
  });
});
