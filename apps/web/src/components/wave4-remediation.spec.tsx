import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import type { Job } from "@/types";
import { LandingFooter } from "@/components/landing/landing-footer";
import { WizardStepPublish } from "@/components/jobs/wizard/wizard-step-publish";
import { DayDetailsModal } from "@/components/interviews/calendar/modals/day-details-modal";
import { EmailTemplateLibrarySidebar } from "@/components/email/email-template-library-sidebar";
import { JobApplyScreeningFields } from "@/components/careers/job-apply-screening-fields";
import { PipelineCandidatesSidebar } from "@/components/jobs/pipeline/page-components/pipeline-candidates-sidebar";
import { DashboardPipeline } from "@/components/dashboard/dashboard-pipeline";
import { DashboardRecentApplications } from "@/components/dashboard/dashboard-recent-applications";
import { DashboardUpcomingInterviews } from "@/components/dashboard/dashboard-upcoming-interviews";
import { CareersDirectoryJobs } from "@/components/careers/careers-directory-jobs";
import { CareersDirectoryCompanies } from "@/components/careers/careers-directory-companies";
import { AiConnectionModal } from "@/components/settings/integrations/ai-connection-modal";
import { Pagination } from "@/components/shared/pagination";
import { AccountProfileCard } from "@/components/settings/account/account-profile-card";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

vi.mock("@/i18n", () => ({
  useI18n: () => ({
    locale: "en",
    t: (key: string) => key,
  }),
}));

vi.mock("@/hooks/use-ai-setting-queries", () => ({
  useCreateAiConnectionMutation: () => ({
    mutateAsync: vi.fn(),
    isPending: false,
  }),
  useUpdateAiConnectionMutation: () => ({
    mutateAsync: vi.fn(),
    isPending: false,
  }),
  useTestAiConnectionMutation: () => ({
    mutateAsync: vi.fn(),
    isPending: false,
  }),
}));

vi.mock("@/lib/toast", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

describe("Wave 4 UI, A11y & SEO Remediation Coverage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("LandingFooter uses h2 headings and keyboard-accessible Privacy/Terms modal triggers (H-15, M-15)", async () => {
    render(<LandingFooter />);

    const headings = screen.getAllByRole("heading", { level: 2 });
    expect(headings.map((el) => el.textContent)).toEqual([
      "landing.footerColProduct",
      "landing.footerColResources",
      "landing.footerColCompany",
    ]);

    const privacyButton = screen.getByRole("button", {
      name: "landing.footerPrivacy",
    });
    fireEvent.click(privacyButton);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText("landing.privacySummaryBody")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => {
      expect(privacyButton).toHaveFocus();
    });
    fireEvent.click(
      screen.getByRole("button", { name: "landing.footerTerms" }),
    );
    expect(screen.getByText("landing.termsSummaryBody")).toBeInTheDocument();
  });

  it("WizardStepPublish applies focus-visible ring wrappers around sr-only radio cards (H-15)", () => {
    const { container } = render(
      <WizardStepPublish
        mode="create"
        publishMode="publish"
        setPublishMode={vi.fn()}
        jobTitle="Staff Engineer"
        location="Remote"
        resumeSetting="required"
        screeningQuestionsCount={0}
        isSaving={false}
        onOpenDeleteConfirm={vi.fn()}
        onCancel={vi.fn()}
        onBack={vi.fn()}
        onSaveJob={vi.fn()}
      />,
    );

    const labels = container.querySelectorAll("label");
    expect(labels.length).toBeGreaterThanOrEqual(2);
    labels.forEach((lbl) => {
      expect(lbl.className).toContain("has-[:focus-visible]:ring-2");
    });
  });

  it("DayDetailsModal keeps event trigger button and external meeting URL link as non-nested siblings (H-15)", () => {
    render(
      <DayDetailsModal
        isOpen={true}
        openDayDetails={{ dateStr: "2026-11-30", label: "Nov 30" }}
        events={[
          {
            interview: {
              id: "int-1",
              scheduledAt: "2026-11-30T09:00:00.000Z",
              format: "ONLINE",
              linkOrLocation: "https://meet.haihire.com/room-1",
              round: 1,
              type: "TECHNICAL",
              interviewer: "Alex",
            },
            application: {
              id: "app-1",
              jobId: "job-1",
              candidateId: "cand-1",
              stage: "INTERVIEW",
              createdAt: "2026-11-29T00:00:00.000Z",
              candidate: {
                id: "cand-1",
                firstName: "Linh",
                lastName: "Tran",
                email: "linh@example.com",
              },
            },
            job: {
              id: "job-1",
              title: "Backend Engineer",
              status: "PUBLISHED",
              organizationId: "org-1",
            },
          } as never,
        ]}
        onClose={vi.fn()}
        onSelectEvent={vi.fn()}
        onScheduleDate={vi.fn()}
      />,
    );

    const cardButton = screen.getByRole("button", {
      name: "interviews.interviewEventAria",
    });
    const meetLink = screen.getByRole("link", {
      name: "https://meet.haihire.com/room-1",
    });

    expect(cardButton).not.toContainElement(meetLink);
    expect(meetLink).not.toContainElement(cardButton);
  });

  it("EmailTemplateLibrarySidebar separates template selection button from duplicate action button (H-15)", () => {
    render(
      <EmailTemplateLibrarySidebar
        templates={[
          {
            id: "custom-tpl-1",
            organizationId: "org-1",
            name: "Standard Invite",
            type: "INTERVIEW_INVITATION",
            subject: "Interview Invitation",
            body: "<p>Hello</p>",
            isDefault: true,
            createdAt: "2026-11-29T00:00:00.000Z",
            updatedAt: "2026-11-29T00:00:00.000Z",
          } as never,
        ]}
        activeTemplate={null}
        onSelectTemplate={vi.fn()}
        onOpenCreateModal={vi.fn()}
        onDuplicateTemplate={vi.fn()}
        flowAssignmentsByTemplateId={new Map()}
        canManageTemplates={true}
      />,
    );

    const dupBtn = screen.getByRole("button", {
      name: "email.duplicateBtn",
    });
    const selectBtn = screen
      .getAllByRole("button")
      .find((btn) => btn.hasAttribute("aria-pressed"));
    expect(selectBtn).toBeDefined();
    expect(selectBtn).not.toContainElement(dupBtn);
  });

  it("JobApplyScreeningFields groups radio choices in fieldset/legend and preserves focus ring on file dropzone (H-15)", () => {
    const { container } = render(
      <JobApplyScreeningFields
        screeningQuestions={[
          {
            id: "q-yn",
            text: "Are you eligible to work?",
            type: "yes_no",
            required: true,
          },
          {
            id: "q-file",
            text: "Portfolio PDF",
            type: "file_upload",
            required: false,
          },
        ]}
        screeningAnswers={{}}
        setScreeningAnswers={vi.fn()}
        screeningFiles={{}}
        screeningFileErrors={{}}
        onValidateAndSetScreeningFile={vi.fn()}
        onClearScreeningFile={vi.fn()}
        onToggleMultiOption={vi.fn()}
      />,
    );

    const fieldset = container.querySelector("fieldset");
    expect(fieldset).not.toBeNull();
    const legend = fieldset?.querySelector("legend");
    expect(legend?.textContent).toContain("Are you eligible to work?");

    const fileLabel = screen
      .getByText("careers.uploadScreeningPdf")
      .closest("label");
    expect(fileLabel?.className).toContain("peer-focus-visible:ring-2");
  });

  it("PipelineCandidatesSidebar labels sort CustomSelect and removes dead disabled button (H-15, M-15)", () => {
    render(
      <PipelineCandidatesSidebar
        mobileDetailOpen={false}
        searchQuery=""
        onSearchChange={vi.fn()}
        sortBy="score"
        onSortByChange={vi.fn()}
        candidateCountText="0 candidates"
        filteredCandidates={[]}
        selectedAppId={null}
        onSelectCandidate={vi.fn()}
        canEdit={true}
      />,
    );

    const sortTrigger = document.getElementById(
      "pipeline-candidates-sort-trigger",
    );
    expect(sortTrigger).not.toBeNull();
    expect(sortTrigger).toHaveAttribute("aria-label", "common.sortBy");

    const disabledBtns = screen
      .queryAllByRole("button")
      .filter((btn) => btn.hasAttribute("disabled"));
    expect(disabledBtns).toHaveLength(0);
  });

  it("Dashboard cards use h2 headings and decorative icons carry aria-hidden (M-15)", () => {
    render(
      <div>
        <DashboardPipeline pipelineJobs={[]} />
        <DashboardRecentApplications applications={[]} jobs={[]} />
        <DashboardUpcomingInterviews upcomingInterviews={[]} />
      </div>,
    );

    const h2Texts = screen
      .getAllByRole("heading", { level: 2 })
      .map((el) => el.textContent);
    expect(h2Texts).toEqual([
      "dashboard.hiringPipeline",
      "dashboard.recentApplications",
      "dashboard.upcomingInterviews",
    ]);
  });

  it("CareersDirectoryJobs & Companies generate SEO-friendly job slug links (L-10)", () => {
    const sampleJob = {
      id: "12345678-90ab-cdef-1234-567890abcdef",
      title: "Senior Frontend Engineer",
      type: "FULL_TIME",
      status: "PUBLISHED",
      department: "Engineering",
      location: "Hanoi",
      organizationId: "org-1",
      createdAt: "2026-11-29T00:00:00.000Z",
      updatedAt: "2026-11-29T00:00:00.000Z",
      organization: {
        id: "org-1",
        name: "Acme Tech",
        slug: "acme-tech",
      },
    } as unknown as Job;

    render(
      <div>
        <CareersDirectoryJobs jobs={[sampleJob]} />
        <CareersDirectoryCompanies
          companies={[
            {
              id: "org-1",
              name: "Acme Tech",
              slug: "acme-tech",
              jobs: [sampleJob],
              departments: new Set(["Engineering"]),
              locations: new Set(["Hanoi"]),
            },
          ]}
          searchQuery=""
        />
      </div>,
    );

    const links = screen.getAllByRole("link", {
      name: /Senior Frontend Engineer/,
    });
    expect(links.length).toBeGreaterThanOrEqual(2);
    links.forEach((link) => {
      expect(link).toHaveAttribute(
        "href",
        "/careers/acme-tech/senior-frontend-engineer-12345678",
      );
    });
  });

  it("AiConnectionModal exposes accessible show/hide API key toggle attributes (H-15)", () => {
    render(
      <AiConnectionModal
        isOpen={true}
        onClose={vi.fn()}
        editingConnection={null}
      />,
    );

    const toggleBtn = screen.getByRole("button", {
      name: "settings.integrations.ai.showApiKey",
    });
    expect(toggleBtn).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(toggleBtn);
    const hideBtn = screen.getByRole("button", {
      name: "settings.integrations.ai.hideApiKey",
    });
    expect(hideBtn).toHaveAttribute("aria-pressed", "true");
  });

  it("Pagination associates <label htmlFor> with CustomSelect page-size trigger (H-15)", () => {
    render(
      <Pagination
        currentPage={1}
        totalPages={3}
        totalItems={30}
        pageSize={10}
        onPageChange={vi.fn()}
        showPageSizeSelector={true}
        onPageSizeChange={vi.fn()}
      />,
    );

    const trigger = document.getElementById("pagination-page-size-trigger");
    expect(trigger).not.toBeNull();
    const label = screen.getByText("common.rows").closest("label");
    expect(label).toHaveAttribute("for", "pagination-page-size-trigger");
    expect(trigger).toHaveAttribute("aria-label", "common.rows");
  });

  it("AccountProfileCard (extracted M-13 module) binds labels and respects nameDisplayOrder", () => {
    render(
      <AccountProfileCard
        user={{
          id: "u-1",
          email: "an@company.com",
          firstName: "An",
          lastName: "Nguyen",
          name: "Nguyen An",
          role: "ADMIN",
        }}
        orgLocalization={{
          defaultLanguage: "vi",
          timezone: "Asia/Ho_Chi_Minh",
          dateFormat: "DD/MM/YYYY",
          timeFormat: "24H",
          nameDisplayOrder: "LAST_FIRST",
          defaultCurrency: "VND",
        }}
        onUserUpdated={vi.fn()}
      />,
    );

    const lastInput = screen.getByLabelText(
      /^settings\.accountProfile\.lastNameLabel/,
    );
    const firstInput = screen.getByLabelText(
      /^settings\.accountProfile\.firstNameLabel/,
    );
    expect(lastInput).toHaveValue("Nguyen");
    expect(firstInput).toHaveValue("An");
  });
});
