import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import {
  SCREENING_ANSWER_TEXT_MAX_LENGTH,
  formatNumberWithSeparators,
} from "@haihire/shared";
import { JobPublicApplyForm } from "./job-public-apply-form";
import type { Job } from "@/types";

const mockMutateAsync = vi.fn();
const mockLocale = vi.hoisted(() => ({ current: "en" }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock("@/hooks/use-queries", () => ({
  useCreateApplicationMutation: () => ({
    mutateAsync: mockMutateAsync,
    isPending: false,
  }),
}));

vi.mock("@/i18n", () => ({
  useI18n: () => ({
    locale: mockLocale.current,
    t: (key: string, params?: Record<string, string | number>) => {
      const dict: Record<string, string> = {
        "careers.applicationFormTitle": "Submit Your Application",
        "careers.submitApplication": "Submit Application Now",
        "careers.applicationFormSubtitle": "Fill in your details below.",
        "careers.personalInfoSectionTitle": "Personal information",
        "careers.documentsSectionTitle": "Resume & Cover letter",
        "careers.additionalNotesSectionTitle": "Additional information",
        "careers.firstName": "First name",
        "careers.lastName": "Last name",
        "careers.email": "Email address",
        "careers.phone": "Phone number (Optional)",
        "careers.phoneRequiredLabel": "Phone number",
        "careers.resume": "Resume attachment (CV)",
        "careers.dropCvHere": "Drop CV here",
        "careers.cvFormats": "PDF only",
        "careers.coverLetterLabel": "Cover letter",
        "careers.coverLetterPlaceholder": "Write your cover letter...",
        "validation.charCount": `${params?.count ?? 0} / ${params?.max ?? 0} characters`,
        "careers.screeningSectionTitle": "Screening questions",
        "careers.notes": "Notes",
        "careers.privacyNotice": "Privacy notice",
        "careers.readPrivacyPolicy": "Read Privacy Policy",
        "careers.talentPoolConsentLabel": "Retain in talent pool (optional)",
        "careers.errorPrivacyConsentRequired":
          "Please confirm your agreement to the Privacy Policy.",
        "careers.aiTransparencyNoticeTitle": "AI Transparency Notice",
        "careers.aiTransparencyNoticeBody":
          "AI tools assist with screening and never auto-reject.",
        "careers.placeholders.firstName": "Jane",
        "careers.placeholders.lastName": "Doe",
        "careers.placeholders.email": "jane@example.com",
        "careers.placeholders.phone": "0901234567",
        "careers.placeholders.notes": "Notes...",
        "careers.errorPhoneRequired": "Phone number is required.",
        "careers.errorCoverLetterRequired": "Cover letter is required.",
        "careers.errorScreeningRequired": `Required question: ${params?.question ?? ""}`,
        "careers.errorInvalidNumber": `Invalid number: ${params?.question ?? ""}`,
        "careers.errorInvalidDate": `Invalid date: ${params?.question ?? ""}`,
        "careers.errorInvalidUrl": `Invalid url: ${params?.question ?? ""}`,
        "careers.errorScreeningMaxLength": `Max length ${params?.max ?? SCREENING_ANSWER_TEXT_MAX_LENGTH}: ${params?.question ?? ""}`,
        "careers.uploadScreeningPdf": "Upload PDF (max 10 MB)",
        "careers.urlAnswerPlaceholder": "https://...",
        "careers.numberAnswerPlaceholder": "Enter a number",
        "jobs.wizard.optionalOption": "Optional",
        "jobs.wizard.answerPlaceholder": "Your answer...",
        "common.yes": "Yes",
        "common.no": "No",
      };
      return dict[key] || key;
    },
  }),
}));

describe("JobPublicApplyForm", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockLocale.current = "en";
    mockMutateAsync.mockResolvedValue({ id: "app-1" });
  });

  const configuredJob: Job = {
    id: "job-1",
    title: "Staff Engineer",
    department: "Engineering",
    location: "Hanoi",
    type: "FULL_TIME",
    status: "PUBLISHED",
    description: "<p>Build systems</p>",
    organizationId: "org-1",
    createdAt: "2026-11-25T00:00:00Z",
    updatedAt: "2026-11-25T00:00:00Z",
    applicationFormConfig: {
      phone: "hidden",
      resume: "optional",
      coverLetter: "required",
      screeningQuestions: [
        {
          id: "q-years",
          text: "Years of experience?",
          type: "short_text",
          required: true,
        },
        {
          id: "q-work",
          text: "Work model?",
          type: "single_choice",
          required: true,
          options: ["Remote", "Hybrid"],
        },
      ],
    },
  };

  it("hides phone, validates required cover letter & screening questions, and submits FormData", async () => {
    render(
      <JobPublicApplyForm
        job={configuredJob}
        orgName="Acme"
        orgSlug="acme"
        nameDisplayOrder="FIRST_LAST"
        refParam={null}
      />,
    );

    expect(screen.queryByLabelText(/Phone number/)).not.toBeInTheDocument();
    expect(screen.getByLabelText(/Cover letter/)).toBeInTheDocument();
    expect(screen.getByText("01.")).toBeInTheDocument();
    expect(screen.getByText(/Years of experience\?/)).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText("Jane"), {
      target: { value: "Jane" },
    });
    fireEvent.change(screen.getByPlaceholderText("Doe"), {
      target: { value: "Doe" },
    });
    fireEvent.change(screen.getByPlaceholderText("jane@example.com"), {
      target: { value: "jane@example.com" },
    });

    // Invalid email highlight check (e.g., TLD ending with digit)
    fireEvent.change(screen.getByPlaceholderText("jane@example.com"), {
      target: { value: "jane@example.com1" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Submit Application Now" }),
    );
    expect(screen.getByPlaceholderText("jane@example.com")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(mockMutateAsync).not.toHaveBeenCalled();

    // Fix email and verify missing cover letter + required screening fields highlight inline
    fireEvent.change(screen.getByPlaceholderText("jane@example.com"), {
      target: { value: "jane@example.com" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Submit Application Now" }),
    );
    expect(
      await screen.findByText("Cover letter is required."),
    ).toBeInTheDocument();
    expect(
      screen.getByPlaceholderText("Write your cover letter..."),
    ).toHaveAttribute("aria-invalid", "true");
    expect(mockMutateAsync).not.toHaveBeenCalled();

    // Fill cover letter & screening questions
    fireEvent.change(
      screen.getByPlaceholderText("Write your cover letter..."),
      {
        target: { value: "Excited to join Acme!" },
      },
    );
    fireEvent.change(screen.getByPlaceholderText("Your answer..."), {
      target: { value: "6 years" },
    });
    fireEvent.click(screen.getByLabelText("Remote"));
    fireEvent.click(screen.getByRole("checkbox", { name: /Privacy notice/ }));

    fireEvent.click(
      screen.getByRole("button", { name: "Submit Application Now" }),
    );

    await waitFor(() => {
      expect(mockMutateAsync).toHaveBeenCalledTimes(1);
    });

    const submittedFormData = mockMutateAsync.mock.calls[0][0] as FormData;
    expect(submittedFormData.get("privacyConsent")).toBe("true");
    expect(submittedFormData.get("talentPoolConsent")).toBe("false");
    expect(submittedFormData.get("coverLetter")).toBe("Excited to join Acme!");
    expect(
      JSON.parse(String(submittedFormData.get("screeningAnswers"))),
    ).toEqual([
      { questionId: "q-years", answer: "6 years" },
      { questionId: "q-work", answer: "Remote" },
    ]);
  });

  it("renders, validates, and submits number, date, url, and PDF file_upload screening questions", async () => {
    const jobWithAllTypes: Job = {
      ...configuredJob,
      id: "job-all-types",
      applicationFormConfig: {
        phone: "hidden",
        resume: "hidden",
        coverLetter: "hidden",
        screeningQuestions: [
          { id: "q-num", text: "Years exp", type: "number", required: true },
          { id: "q-date", text: "Start date", type: "date", required: true },
          { id: "q-url", text: "Portfolio URL", type: "url", required: true },
          {
            id: "q-cert",
            text: "Certificate PDF",
            type: "file_upload",
            required: true,
          },
        ],
      },
    };

    render(
      <JobPublicApplyForm
        job={jobWithAllTypes}
        orgName="Acme"
        orgSlug="acme"
        nameDisplayOrder="FIRST_LAST"
        refParam={null}
      />,
    );

    fireEvent.change(screen.getByPlaceholderText("Jane"), {
      target: { value: "Minh" },
    });
    fireEvent.change(screen.getByPlaceholderText("Doe"), {
      target: { value: "Le" },
    });
    fireEvent.change(screen.getByPlaceholderText("jane@example.com"), {
      target: { value: "minh@example.com" },
    });

    const yearsInput = screen.getByLabelText(/Years exp/) as HTMLInputElement;
    fireEvent.change(yearsInput, {
      target: { value: "35000000" },
    });
    expect(yearsInput.value).toBe("35,000,000");
    fireEvent.change(screen.getByLabelText(/Start date/), {
      target: { value: "2026-12-01" },
    });
    fireEvent.change(screen.getByLabelText(/Portfolio URL/), {
      target: { value: "not-a-valid-url" },
    });
    const pdfFile = new File(["%PDF-1.4\n%%EOF"], "certificate.pdf", {
      type: "application/pdf",
    });
    fireEvent.change(screen.getByLabelText("Certificate PDF"), {
      target: { files: [pdfFile] },
    });
    fireEvent.click(screen.getByRole("checkbox", { name: /Privacy notice/ }));

    // Invalid URL triggers inline alert
    fireEvent.click(
      screen.getByRole("button", { name: "Submit Application Now" }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Invalid url: Portfolio URL",
    );
    expect(mockMutateAsync).not.toHaveBeenCalled();

    // Fix URL and submit
    fireEvent.change(screen.getByLabelText(/Portfolio URL/), {
      target: { value: "https://portfolio.dev" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Submit Application Now" }),
    );

    await waitFor(() => {
      expect(mockMutateAsync).toHaveBeenCalledTimes(1);
    });

    const submittedFormData = mockMutateAsync.mock.calls[0][0] as FormData;
    expect(submittedFormData.get("screeningFile:q-cert")).toBeInstanceOf(File);
    expect((submittedFormData.get("screeningFile:q-cert") as File).name).toBe(
      "certificate.pdf",
    );
    expect(
      JSON.parse(String(submittedFormData.get("screeningAnswers"))),
    ).toEqual([
      { questionId: "q-num", answer: 35000000 },
      { questionId: "q-date", answer: "2026-12-01" },
      { questionId: "q-url", answer: "https://portfolio.dev" },
      { questionId: "q-cert", answer: null },
    ]);
  });

  it("supports vi decimal-comma input, scientific exponent notation, and rejects incomplete exponents", async () => {
    mockLocale.current = "vi";
    const numericJob: Job = {
      ...configuredJob,
      id: "job-vi-number",
      applicationFormConfig: {
        phone: "hidden",
        resume: "hidden",
        coverLetter: "hidden",
        screeningQuestions: [
          {
            id: "q-exp",
            text: "Expected bonus",
            type: "number",
            required: true,
          },
        ],
      },
    };

    render(
      <JobPublicApplyForm
        job={numericJob}
        orgName="Acme"
        orgSlug="acme"
        nameDisplayOrder="FIRST_LAST"
        refParam={null}
      />,
    );

    fireEvent.change(screen.getByPlaceholderText("Jane"), {
      target: { value: "Linh" },
    });
    fireEvent.change(screen.getByPlaceholderText("Doe"), {
      target: { value: "Pham" },
    });
    fireEvent.change(screen.getByPlaceholderText("jane@example.com"), {
      target: { value: "linh@example.com" },
    });
    fireEvent.click(screen.getByRole("checkbox", { name: /Privacy notice/ }));

    const bonusInput = screen.getByLabelText(
      /Expected bonus/,
    ) as HTMLInputElement;

    // Incomplete exponent is preserved without corrupting into digits, then rejected on submit
    fireEvent.change(bonusInput, { target: { value: "1e" } });
    expect(bonusInput.value).toBe("1e");
    fireEvent.click(
      screen.getByRole("button", { name: "Submit Application Now" }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Invalid number: Expected bonus",
    );
    expect(mockMutateAsync).not.toHaveBeenCalled();

    // Exponent input "1e3" stays "1e3" and submits 1000
    fireEvent.change(bonusInput, { target: { value: "1e3" } });
    expect(bonusInput.value).toBe("1e3");

    // Decimal comma input "1000,5" formats to "1.000,5" and submits 1000.5
    fireEvent.change(bonusInput, { target: { value: "1000,5" } });
    expect(bonusInput.value).toBe("1.000,5");

    fireEvent.click(
      screen.getByRole("button", { name: "Submit Application Now" }),
    );
    await waitFor(() => {
      expect(mockMutateAsync).toHaveBeenCalledTimes(1);
    });

    const submittedFormData = mockMutateAsync.mock.calls[0][0] as FormData;
    expect(
      JSON.parse(String(submittedFormData.get("screeningAnswers"))),
    ).toEqual([{ questionId: "q-exp", answer: 1000.5 }]);
  });

  it("reformats entered number answers when the user switches locale mid-form", async () => {
    mockLocale.current = "en";
    const multiNumberJob: Job = {
      ...configuredJob,
      id: "job-locale-switch",
      applicationFormConfig: {
        phone: "hidden",
        resume: "hidden",
        coverLetter: "hidden",
        screeningQuestions: [
          {
            id: "q-salary",
            text: "Target salary",
            type: "number",
            required: true,
          },
          { id: "q-years", text: "Years exp", type: "number", required: true },
        ],
      },
    };

    const { rerender } = render(
      <JobPublicApplyForm
        job={multiNumberJob}
        orgName="Acme"
        orgSlug="acme"
        nameDisplayOrder="FIRST_LAST"
        refParam={null}
      />,
    );

    fireEvent.change(screen.getByPlaceholderText("Jane"), {
      target: { value: "Linh" },
    });
    fireEvent.change(screen.getByPlaceholderText("Doe"), {
      target: { value: "Pham" },
    });
    fireEvent.change(screen.getByPlaceholderText("jane@example.com"), {
      target: { value: "linh@example.com" },
    });

    const salaryInput = screen.getByLabelText(
      /Target salary/,
    ) as HTMLInputElement;
    const yearsInput = screen.getByLabelText(/Years exp/) as HTMLInputElement;

    fireEvent.change(salaryInput, { target: { value: "1000.5" } });
    fireEvent.change(yearsInput, { target: { value: "5.5" } });
    expect(salaryInput.value).toBe("1,000.5");
    expect(yearsInput.value).toBe("5.5");

    // Switch locale from en -> vi without touching the number inputs again
    mockLocale.current = "vi";
    rerender(
      <JobPublicApplyForm
        job={multiNumberJob}
        orgName="Acme"
        orgSlug="acme"
        nameDisplayOrder="FIRST_LAST"
        refParam={null}
      />,
    );

    expect(salaryInput.value).toBe("1.000,5");
    expect(yearsInput.value).toBe("5,5");

    fireEvent.click(screen.getByRole("checkbox", { name: /Privacy notice/ }));
    fireEvent.click(
      screen.getByRole("button", { name: "Submit Application Now" }),
    );
    await waitFor(() => {
      expect(mockMutateAsync).toHaveBeenCalledTimes(1);
    });

    const submittedFormData = mockMutateAsync.mock.calls[0][0] as FormData;
    expect(
      JSON.parse(String(submittedFormData.get("screeningAnswers"))),
    ).toEqual([
      { questionId: "q-salary", answer: 1000.5 },
      { questionId: "q-years", answer: 5.5 },
    ]);
  });

  it("blocks duplicate rapid submissions via synchronous submittingRef guard (M-14)", async () => {
    let resolveSubmit!: () => void;
    mockMutateAsync.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          resolveSubmit = resolve;
        }),
    );

    const minimalJob: Job = {
      ...configuredJob,
      id: "job-double-submit",
      applicationFormConfig: {
        phone: "hidden",
        resume: "hidden",
        coverLetter: "hidden",
        screeningQuestions: [],
      },
    };

    const { container } = render(
      <JobPublicApplyForm
        job={minimalJob}
        orgName="Acme"
        orgSlug="acme"
        nameDisplayOrder="FIRST_LAST"
        refParam={null}
      />,
    );

    fireEvent.change(screen.getByPlaceholderText("Jane"), {
      target: { value: "Jane" },
    });
    fireEvent.change(screen.getByPlaceholderText("Doe"), {
      target: { value: "Doe" },
    });
    fireEvent.change(screen.getByPlaceholderText("jane@example.com"), {
      target: { value: "jane@example.com" },
    });
    fireEvent.click(screen.getByRole("checkbox", { name: /Privacy notice/ }));

    const form = container.querySelector("form")!;
    fireEvent.submit(form);
    fireEvent.submit(form);

    expect(mockMutateAsync).toHaveBeenCalledTimes(1);
    resolveSubmit();
    await waitFor(() => {
      expect(mockMutateAsync).toHaveBeenCalledTimes(1);
    });
  });

  it("filters phone letters, blocks invalid phone numbers, and submits canonical phone", async () => {
    const phoneJob: Job = {
      ...configuredJob,
      id: "job-phone-validation",
      applicationFormConfig: {
        phone: "optional",
        resume: "hidden",
        coverLetter: "hidden",
        screeningQuestions: [],
      },
    };

    const { container } = render(
      <JobPublicApplyForm
        job={phoneJob}
        orgName="Acme"
        orgSlug="acme"
        nameDisplayOrder="FIRST_LAST"
        refParam={null}
      />,
    );

    fireEvent.change(screen.getByPlaceholderText("Jane"), {
      target: { value: "Jane" },
    });
    fireEvent.change(screen.getByPlaceholderText("Doe"), {
      target: { value: "Doe" },
    });
    fireEvent.change(screen.getByPlaceholderText("jane@example.com"), {
      target: { value: "jane@example.com" },
    });

    const phoneInput = container.querySelector(
      "#career-phone",
    ) as HTMLInputElement;
    fireEvent.change(phoneInput, { target: { value: "tel: +84 912-345#" } });
    expect(phoneInput.value).toBe(" +84 912-345");

    fireEvent.change(phoneInput, { target: { value: "(0912" } });
    const form = container.querySelector("form")!;
    fireEvent.submit(form);
    expect(mockMutateAsync).not.toHaveBeenCalled();

    fireEvent.change(phoneInput, { target: { value: "+84 (912) 345-678" } });
    fireEvent.blur(phoneInput);
    expect(phoneInput.value).toBe("+84912345678");

    fireEvent.click(screen.getByRole("checkbox", { name: /Privacy notice/ }));
    fireEvent.submit(form);
    await waitFor(() => {
      expect(mockMutateAsync).toHaveBeenCalledTimes(1);
    });
    const formData = mockMutateAsync.mock.calls[0]?.[0] as FormData;
    expect(formData.get("candidatePhone")).toBe("+84912345678");
  });

  it("exposes required semantics on required screening questions and associates file upload errors via aria-invalid and aria-describedby", async () => {
    const screeningA11yJob: Job = {
      ...configuredJob,
      id: "job-screening-a11y",
      applicationFormConfig: {
        phone: "hidden",
        resume: "hidden",
        coverLetter: "hidden",
        screeningQuestions: [
          {
            id: "q-short",
            text: "Short text Q",
            type: "short_text",
            required: true,
          },
          {
            id: "q-multi",
            text: "Skills Q",
            type: "multiple_choice",
            required: true,
            options: ["TypeScript", "NestJS"],
          },
          {
            id: "q-file",
            text: "Portfolio PDF",
            type: "file_upload",
            required: true,
          },
        ],
      },
    };

    const { container } = render(
      <JobPublicApplyForm
        job={screeningA11yJob}
        orgName="Acme"
        orgSlug="acme"
        nameDisplayOrder="FIRST_LAST"
        refParam={null}
      />,
    );

    expect(container.querySelector("#career-q-q-short")).toHaveAttribute(
      "required",
    );
    expect(container.querySelector("#career-q-q-short")).toHaveAttribute(
      "aria-required",
      "true",
    );

    const multiFieldset = screen.getByRole("group", { name: /Skills Q/ });
    expect(multiFieldset).toHaveAttribute("aria-required", "true");
    for (const checkbox of multiFieldset.querySelectorAll(
      'input[type="checkbox"]',
    )) {
      expect(checkbox).not.toHaveAttribute("required");
    }

    const screeningFileInput = container.querySelector(
      "#career-q-q-file",
    ) as HTMLInputElement;
    expect(screeningFileInput).toHaveAttribute("required");
    expect(screeningFileInput).toHaveAttribute("aria-required", "true");

    // Trigger invalid file error -> file input must reference the FieldError via aria-describedby
    const badFile = new File(["not-a-pdf"], "notes.txt", {
      type: "text/plain",
    });
    fireEvent.change(screeningFileInput, { target: { files: [badFile] } });

    await waitFor(() => {
      expect(screeningFileInput).toHaveAttribute("aria-invalid", "true");
    });
    expect(screeningFileInput).toHaveAttribute(
      "aria-describedby",
      "career-q-q-file-error",
    );
    expect(container.querySelector("#career-q-q-file-error")).toBeTruthy();
  });

  it("blocks submission without privacy consent, supports optional talent pool opt-in, and renders AI transparency notice when enabled", async () => {
    const aiJob: Job = {
      ...configuredJob,
      id: "job-ai-transparency",
      aiAssistedScreening: true,
      applicationFormConfig: {
        phone: "hidden",
        resume: "hidden",
        coverLetter: "hidden",
        screeningQuestions: [],
      },
    };

    render(
      <JobPublicApplyForm
        job={aiJob}
        orgName="Acme"
        orgSlug="acme"
        nameDisplayOrder="FIRST_LAST"
        refParam={null}
      />,
    );

    expect(screen.getByRole("note")).toHaveTextContent(
      "AI Transparency Notice",
    );

    fireEvent.change(screen.getByPlaceholderText("Jane"), {
      target: { value: "An" },
    });
    fireEvent.change(screen.getByPlaceholderText("Doe"), {
      target: { value: "Tran" },
    });
    fireEvent.change(screen.getByPlaceholderText("jane@example.com"), {
      target: { value: "an@example.com" },
    });

    // Submit without privacy consent -> blocked with inline alert
    fireEvent.click(
      screen.getByRole("button", { name: "Submit Application Now" }),
    );
    expect(
      await screen.findByText(
        "Please confirm your agreement to the Privacy Policy.",
      ),
    ).toBeInTheDocument();
    const privacyCheckbox = screen.getByRole("checkbox", {
      name: /Privacy notice/,
    });
    expect(privacyCheckbox).toHaveAttribute("aria-invalid", "true");
    expect(mockMutateAsync).not.toHaveBeenCalled();

    // Check both required privacy consent and optional talent pool opt-in
    fireEvent.click(privacyCheckbox);
    fireEvent.click(
      screen.getByRole("checkbox", { name: /Retain in talent pool/ }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Submit Application Now" }),
    );

    await waitFor(() => {
      expect(mockMutateAsync).toHaveBeenCalledTimes(1);
    });
    const submittedFormData = mockMutateAsync.mock.calls[0][0] as FormData;
    expect(submittedFormData.get("privacyConsent")).toBe("true");
    expect(submittedFormData.get("talentPoolConsent")).toBe("true");
  });

  it("hides the AI transparency notice when aiAssistedScreening is false", () => {
    render(
      <JobPublicApplyForm
        job={{ ...configuredJob, aiAssistedScreening: false }}
        orgName="Acme"
        orgSlug="acme"
        nameDisplayOrder="FIRST_LAST"
        refParam={null}
      />,
    );

    expect(
      screen.getByRole("button", { name: "Submit Application Now" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("note")).not.toBeInTheDocument();
  });

  it("enforces maxLength and blocks screening text answers longer than SCREENING_ANSWER_TEXT_MAX_LENGTH client-side", async () => {
    const formattedMax = formatNumberWithSeparators(
      SCREENING_ANSWER_TEXT_MAX_LENGTH,
      { locale: "en" },
    );
    const overLimit = SCREENING_ANSWER_TEXT_MAX_LENGTH + 1;
    const formattedOver = formatNumberWithSeparators(overLimit, {
      locale: "en",
    });

    const longTextJob: Job = {
      ...configuredJob,
      id: "job-screening-max",
      applicationFormConfig: {
        phone: "hidden",
        resume: "hidden",
        coverLetter: "hidden",
        screeningQuestions: [
          {
            id: "q-long",
            text: "Architecture essay",
            type: "long_text",
            required: true,
          },
        ],
      },
    };

    render(
      <JobPublicApplyForm
        job={longTextJob}
        orgName="Acme"
        orgSlug="acme"
        nameDisplayOrder="FIRST_LAST"
        refParam={null}
      />,
    );

    const essayTextarea = screen.getByLabelText(/Architecture essay/);
    expect(essayTextarea.parentElement).toHaveTextContent(
      `0 / ${formattedMax} characters`,
    );

    fireEvent.change(screen.getByPlaceholderText("Jane"), {
      target: { value: "An" },
    });
    fireEvent.change(screen.getByPlaceholderText("Doe"), {
      target: { value: "Tran" },
    });
    fireEvent.change(screen.getByPlaceholderText("jane@example.com"), {
      target: { value: "an@example.com" },
    });

    expect(essayTextarea).toHaveAttribute(
      "maxLength",
      String(SCREENING_ANSWER_TEXT_MAX_LENGTH),
    );

    fireEvent.change(essayTextarea, {
      target: { value: "a".repeat(overLimit) },
    });
    expect(
      screen.getByText(`${formattedOver} / ${formattedMax} characters`),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("checkbox", { name: /Privacy notice/ }));
    fireEvent.click(
      screen.getByRole("button", { name: "Submit Application Now" }),
    );

    expect(
      await screen.findByText(
        `Max length ${SCREENING_ANSWER_TEXT_MAX_LENGTH}: Architecture essay`,
      ),
    ).toBeInTheDocument();
    expect(essayTextarea).toHaveAttribute("aria-invalid", "true");
    expect(mockMutateAsync).not.toHaveBeenCalled();
  });

  it("shows the AI transparency notice conservatively when aiAssistedScreening is unknown (null)", () => {
    render(
      <JobPublicApplyForm
        job={{ ...configuredJob, aiAssistedScreening: null }}
        orgName="Acme"
        orgSlug="acme"
        nameDisplayOrder="FIRST_LAST"
        refParam={null}
      />,
    );

    expect(screen.getByRole("note")).toHaveTextContent(
      "AI Transparency Notice",
    );
  });
});
