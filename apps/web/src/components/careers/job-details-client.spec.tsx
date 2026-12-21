import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { JobDetailsClient } from "./job-details-client";
import type { Job, Organization } from "@/types";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
  }),
  useSearchParams: () => ({
    get: vi.fn().mockReturnValue(null),
  }),
}));

vi.mock("@/i18n", () => ({
  useI18n: () => ({
    t: (key: string, params?: Record<string, string | number>) => {
      if (key === "jobs.salary.withPeriod") {
        let text = "{amount} {period}";
        if (params) {
          for (const [k, v] of Object.entries(params)) {
            text = text.replace(new RegExp(`\\{${k}\\}`, "g"), String(v));
          }
        }
        return text;
      }
      return key;
    },
    locale: "en",
    setLocale: vi.fn(),
  }),
  SUPPORTED_LOCALES: {
    en: { name: "English", flag: "🇺🇸" },
    vi: { name: "Tiếng Việt", flag: "🇻🇳" },
  },
}));

vi.mock("@/context/auth-context", () => ({
  useAuth: () => ({
    user: null,
    logout: vi.fn(),
  }),
}));

vi.mock("@/hooks/use-queries", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/hooks/use-queries")>();
  return {
    ...actual,
    useCreateApplicationMutation: () => ({
      mutateAsync: vi.fn(),
      isPending: false,
    }),
  };
});

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return {
    ...actual,
    sourcingApi: {
      trackClick: vi.fn(),
    },
  };
});

describe("JobDetailsClient Accessibility", () => {
  const mockJob: Job = {
    id: "job-1",
    organizationId: "org-1",
    title: "Senior Full-Stack Engineer",
    slug: "senior-full-stack-engineer",
    department: "Engineering",
    location: "Hanoi",
    workplace: "HYBRID",
    type: "FULL_TIME",
    status: "PUBLISHED",
    applicationDeadline: "2099-12-31",
    startDate: "2099-01-15",
    openings: 2,
    description: "<p>Build high performance applications.</p>",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const mockOrg: Organization = {
    id: "org-1",
    name: "HaiHire Tech",
    slug: "haihire-tech",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  it("renders keyboard-accessible resume file input and associated label dropzone", () => {
    const { container } = render(
      <JobDetailsClient
        initialJob={mockJob}
        initialOrg={mockOrg}
        orgSlug="haihire-tech"
        jobSlug="senior-full-stack-engineer"
      />,
    );

    const fileInput = screen.getByLabelText(
      "careers.resume",
    ) as HTMLInputElement;
    expect(fileInput).toBeInTheDocument();
    expect(fileInput.tagName).toBe("INPUT");
    expect(fileInput.type).toBe("file");
    expect(fileInput).toHaveClass("sr-only");

    const dropzoneLabel = container.querySelector(
      `label[for="${fileInput.id}"]`,
    );
    expect(dropzoneLabel).toBeInTheDocument();

    fileInput.focus();
    expect(document.activeElement).toBe(fileInput);
  });

  it("allows selecting a file and renders accessible remove button", () => {
    render(
      <JobDetailsClient
        initialJob={mockJob}
        initialOrg={mockOrg}
        orgSlug="haihire-tech"
        jobSlug="senior-full-stack-engineer"
      />,
    );

    const fileInput = screen.getByLabelText(
      "careers.resume",
    ) as HTMLInputElement;
    const file = new File(["test content"], "resume.pdf", {
      type: "application/pdf",
    });

    fireEvent.change(fileInput, { target: { files: [file] } });

    expect(screen.getByText("resume.pdf")).toBeInTheDocument();

    const removeBtn = screen.getByLabelText("common.delete");
    expect(removeBtn).toBeInTheDocument();
    expect(removeBtn.tagName).toBe("BUTTON");

    fireEvent.click(removeBtn);
    expect(screen.queryByText("resume.pdf")).not.toBeInTheDocument();
  });

  it("renders single-column editorial layout with an above-the-fold Apply jump CTA", () => {
    render(
      <JobDetailsClient
        initialJob={mockJob}
        initialOrg={mockOrg}
        orgSlug="haihire-tech"
        jobSlug="senior-full-stack-engineer"
      />,
    );

    const applyJump = screen.getByRole("link", { name: "careers.applyNow" });
    expect(applyJump).toHaveAttribute("href", "#apply-form");
    expect(
      screen.getByRole("heading", { name: "Senior Full-Stack Engineer" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "careers.jobDescription" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "careers.applicationFormTitle" }),
    ).toBeInTheDocument();
  });

  it("renders unified shell, Hero, and notice card for expired jobs while hiding JD and apply form", () => {
    render(
      <JobDetailsClient
        initialJob={{
          ...mockJob,
          applicationDeadline: "2020-01-01",
        }}
        initialOrg={mockOrg}
        orgSlug="haihire-tech"
        jobSlug="senior-full-stack-engineer"
      />,
    );

    expect(screen.getByRole("main")).toHaveClass("max-w-4xl");
    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "Senior Full-Stack Engineer",
      }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("job-expired-notice")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", {
        level: 2,
        name: "careers.jobExpired.title",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("careers.jobExpired.description"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "careers.jobClosed.viewOtherJobs" }),
    ).toHaveAttribute("href", "/careers/haihire-tech");
    expect(
      screen.queryByRole("heading", { name: "careers.jobDescription" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByLabelText("careers.resume")).not.toBeInTheDocument();
  });

  it("renders localized salary via i18n keys without truncating long salary text", () => {
    const { rerender } = render(
      <JobDetailsClient
        initialJob={{
          ...mockJob,
          salaryMin: 35000000,
          salaryMax: 55000000,
          salaryCurrency: "VND",
          salaryPeriod: "MONTH",
          salaryNegotiable: false,
        }}
        initialOrg={mockOrg}
        orgSlug="haihire-tech"
        jobSlug="senior-full-stack-engineer"
      />,
    );

    const salarySpan = screen.getByText(
      /VND 35,000,000 - 55,000,000.*jobs\.salary\.perMonth/,
    );
    expect(salarySpan).toBeInTheDocument();
    expect(salarySpan).not.toHaveClass("truncate");
    expect(salarySpan).toHaveClass("break-words");

    rerender(
      <JobDetailsClient
        initialJob={{
          ...mockJob,
          salaryRange: "Negotiable",
          salaryNegotiable: true,
        }}
        initialOrg={mockOrg}
        orgSlug="haihire-tech"
        jobSlug="senior-full-stack-engineer"
      />,
    );
    expect(screen.getByText("jobs.salary.negotiable")).toBeInTheDocument();
  });
});
