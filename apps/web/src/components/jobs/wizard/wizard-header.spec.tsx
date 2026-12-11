import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { WizardHeader } from "./wizard-header";
import { parseSalaryRange, type StepId } from "./types";

// Mock i18n
vi.mock("@/i18n", () => ({
  useI18n: () => ({
    t: (key: string) => {
      const translations: Record<string, string> = {
        "jobs.title": "Danh sách việc làm",
        "jobs.wizard.backToPipeline": "Quay lại Pipeline",
        "jobs.wizard.autoSaved": "Đã tự động lưu nháp",
        "jobs.wizard.candidatePreview": "Xem trước tin tuyển dụng",
        "common.saveChanges": "Lưu thay đổi",
        "common.saving": "Đang lưu...",
        "jobs.wizard.comingSoon": "Sắp ra mắt",
      };
      return translations[key] || key;
    },
  }),
}));

// Mock Next.js router
vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
  }),
}));

describe("WizardHeader Component Tests", () => {
  const steps = [
    { id: 1 as StepId, label: "Chi tiết" },
    { id: 2 as StepId, label: "Cấu hình form" },
    { id: 3 as StepId, label: "Tiêu chí AI" },
    { id: 4 as StepId, label: "Xuất bản" },
  ];

  it("renders back link and steps in create mode", () => {
    render(
      <WizardHeader
        mode="create"
        currentStep={1}
        steps={steps}
        draftSavedAt={null}
        isSaving={false}
        isStep1Valid={true}
        onStepClick={vi.fn()}
        onOpenPreview={vi.fn()}
        onSaveJob={vi.fn()}
      />,
    );

    expect(screen.getByText("Danh sách việc làm")).toBeInTheDocument();
    expect(screen.getByText("Chi tiết")).toBeInTheDocument();
    expect(screen.getByText("Xuất bản")).toBeInTheDocument();
  });

  it("renders autosaved badge when draftSavedAt is provided", () => {
    render(
      <WizardHeader
        mode="create"
        currentStep={1}
        steps={steps}
        draftSavedAt="21:45"
        isSaving={false}
        isStep1Valid={true}
        onStepClick={vi.fn()}
        onOpenPreview={vi.fn()}
        onSaveJob={vi.fn()}
      />,
    );

    expect(screen.getByText("Đã tự động lưu nháp")).toBeInTheDocument();
  });

  it("triggers onOpenPreview when clicking preview button", () => {
    const onOpenPreview = vi.fn();
    render(
      <WizardHeader
        mode="create"
        currentStep={1}
        steps={steps}
        draftSavedAt={null}
        isSaving={false}
        isStep1Valid={true}
        onStepClick={vi.fn()}
        onOpenPreview={onOpenPreview}
        onSaveJob={vi.fn()}
      />,
    );

    const previewBtn = screen.getByRole("button", {
      name: "Xem trước tin tuyển dụng",
    });
    fireEvent.click(previewBtn);

    expect(onOpenPreview).toHaveBeenCalledTimes(1);
  });

  it("hides header save button in create mode", () => {
    render(
      <WizardHeader
        mode="create"
        currentStep={1}
        steps={steps}
        draftSavedAt={null}
        isSaving={false}
        isStep1Valid={true}
        onStepClick={vi.fn()}
        onOpenPreview={vi.fn()}
        onSaveJob={vi.fn()}
      />,
    );

    expect(
      screen.queryByRole("button", { name: "Lưu thay đổi" }),
    ).not.toBeInTheDocument();
  });

  it("triggers onSaveJob when clicking top-right save button in edit mode", () => {
    const onSaveJob = vi.fn();
    render(
      <WizardHeader
        mode="edit"
        currentStep={1}
        steps={steps}
        draftSavedAt={null}
        isSaving={false}
        isStep1Valid={true}
        onStepClick={vi.fn()}
        onOpenPreview={vi.fn()}
        onSaveJob={onSaveJob}
      />,
    );

    const saveBtn = screen.getByText("Lưu thay đổi");
    fireEvent.click(saveBtn);

    expect(onSaveJob).toHaveBeenCalledTimes(1);
  });

  it("disables save button when step 1 is invalid in edit mode", () => {
    render(
      <WizardHeader
        mode="edit"
        currentStep={1}
        steps={steps}
        draftSavedAt={null}
        isSaving={false}
        isStep1Valid={false}
        onStepClick={vi.fn()}
        onOpenPreview={vi.fn()}
        onSaveJob={vi.fn()}
      />,
    );

    const saveBtn = screen.getByText("Lưu thay đổi").closest("button");
    expect(saveBtn).toBeDisabled();
  });

  it("parses JPY salary range correctly", () => {
    const parsedJpy = parseSalaryRange("JPY 500000 - 800000 / month");
    expect(parsedJpy).toEqual({
      min: "500,000",
      max: "800,000",
      currency: "JPY",
      per: "MONTH",
      negotiable: false,
    });
  });

  it("parses single-bound, formatted strings, and structured Job salary inputs", () => {
    expect(parseSalaryRange("VND 25,000,000 - 45,000,000 / month")).toEqual({
      min: "25,000,000",
      max: "45,000,000",
      currency: "VND",
      per: "MONTH",
      negotiable: false,
    });
    expect(parseSalaryRange("VND 30000000 / month")).toEqual({
      min: "30,000,000",
      max: "",
      currency: "VND",
      per: "MONTH",
      negotiable: false,
    });
    expect(
      parseSalaryRange({
        salaryMin: 35000000,
        salaryMax: null,
        salaryCurrency: "VND",
        salaryPeriod: "YEAR",
        salaryNegotiable: false,
      }),
    ).toEqual({
      min: "35,000,000",
      max: "",
      currency: "VND",
      per: "YEAR",
      negotiable: false,
    });
    expect(parseSalaryRange({ salaryNegotiable: true })).toEqual({
      min: "",
      max: "",
      currency: null,
      per: null,
      negotiable: true,
    });
  });

  it("renders edit-mode back link to pipeline and hides step 4 duplicate save button on mobile", () => {
    render(
      <WizardHeader
        mode="edit"
        initialJob={{
          id: "job-77",
          title: "Backend",
          department: "Eng",
          location: "HCM",
          type: "FULL_TIME",
          status: "PUBLISHED",
          description: "Desc",
          organizationId: "org-1",
          createdAt: "2026-01-01T00:00:00.000Z",
          updatedAt: "2026-01-01T00:00:00.000Z",
        }}
        currentStep={4}
        steps={steps}
        draftSavedAt={null}
        isSaving={false}
        isStep1Valid={true}
        onStepClick={vi.fn()}
        onOpenPreview={vi.fn()}
        onSaveJob={vi.fn()}
      />,
    );

    expect(
      screen.getByRole("link", { name: "Quay lại Pipeline" }),
    ).toHaveAttribute("href", "/jobs/job-77/pipeline");
    const saveBtn = screen.getByRole("button", { name: "Lưu thay đổi" });
    expect(saveBtn.className).toContain("hidden");
    expect(saveBtn.className).toContain("sm:inline-flex");
  });
});
