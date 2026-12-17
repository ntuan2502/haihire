import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { WizardStepScoring } from "./wizard-step-scoring";
import type { ScoringCriterion } from "./types";

vi.mock("@/hooks/use-queries", () => ({
  useAiStatusQuery: () => ({ data: undefined }),
  useGenerateScoringCriteriaMutation: () => ({
    mutateAsync: vi.fn(),
    isPending: false,
  }),
}));

vi.mock("@/hooks/use-has-permission", () => ({
  useHasPermission: () => true,
}));

vi.mock("@/i18n", () => ({
  useI18n: () => ({
    locale: "vi",
    t: (key: string) => {
      const translations: Record<string, string> = {
        "jobs.wizard.scoringTitle": "Tiêu chí chấm điểm AI",
        "jobs.wizard.scoringDesc": "Cấu hình tiêu chí đánh giá ứng viên.",
        "jobs.wizard.compensationOptional": "Tùy chọn",
        "jobs.wizard.scoringConfiguredBadge": "Đã cấu hình",
        "jobs.wizard.criteriaConfiguredCount": "tiêu chí đã cấu hình",
        "jobs.wizard.clearAllCriteria": "Xóa tất cả",
        "jobs.wizard.addCriterionAction": "Thêm tiêu chí",
        "jobs.wizard.autoScoreTitle": "Tự động chấm điểm mọi ứng viên mới",
        "jobs.wizard.autoScoreDesc": "AI tự động phân tích CV.",
        "jobs.wizard.weightLabel": "Trọng số",
        "jobs.wizard.maxScoreLabel": "Điểm tối đa",
        "jobs.wizard.deleteCriterion": "Xóa tiêu chí",
        "jobs.wizard.categories.technical": "Kỹ thuật",
        "jobs.wizard.categories.experience": "Kinh nghiệm",
        "jobs.wizard.categories.softSkills": "Kỹ năng mềm",
        "jobs.wizard.categories.custom": "Tùy chỉnh",
        "jobs.wizard.skipForNow": "Bỏ qua bước này",
        "jobs.wizard.continueToPublish": "Lưu & tiếp tục",
        "common.back": "Quay lại",
        "common.cancel": "Hủy bỏ",
      };
      return translations[key] || key;
    },
  }),
}));

describe("WizardStepScoring Component Tests", () => {
  const sampleCriteria: ScoringCriterion[] = [
    {
      id: "crit-1",
      key: "internal_system_design_key",
      title: "System Design",
      category: "Technical",
      description: "Distributed architecture depth.",
      weight: 60,
      maxScore: 10,
    },
    {
      id: "crit-2",
      key: "internal_comm_key",
      title: "Team Communication",
      category: "Soft Skills",
      description: "Clear technical collaboration.",
      weight: 40,
      maxScore: 10,
    },
  ];

  it("renders criterion weight summary without exposing internal criterion key", () => {
    render(
      <WizardStepScoring
        mode="edit"
        jobTitle="Senior Backend Engineer"
        department="Engineering"
        experienceLevel="SENIOR"
        workplace="HYBRID"
        description="<p>Backend role</p>"
        criteria={sampleCriteria}
        autoScoreApplicants={true}
        setAutoScoreApplicants={vi.fn()}
        isAddingCriterion={false}
        setIsAddingCriterion={vi.fn()}
        newCriterionTitle=""
        setNewCriterionTitle={vi.fn()}
        newCriterionDesc=""
        setNewCriterionDesc={vi.fn()}
        newCriterionCategory="Custom"
        setNewCriterionCategory={vi.fn()}
        onUpdateWeight={vi.fn()}
        onRemoveCriterion={vi.fn()}
        onClearCriteria={vi.fn()}
        onReplaceCriteria={vi.fn()}
        onAddCriterion={vi.fn()}
        onCancel={vi.fn()}
        onBack={vi.fn()}
        onContinue={vi.fn()}
      />,
    );

    expect(screen.getAllByText("System Design").length).toBeGreaterThanOrEqual(
      1,
    );
    expect(screen.getByText("60 (60%)")).toBeInTheDocument();
    expect(screen.getByText("40 (40%)")).toBeInTheDocument();
    expect(screen.getByText("2 tiêu chí đã cấu hình")).toBeInTheDocument();
    expect(
      screen.queryByText(/internal_system_design_key/i),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/internal_comm_key/i)).not.toBeInTheDocument();
  });
});
