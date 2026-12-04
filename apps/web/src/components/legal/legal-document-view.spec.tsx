import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { vi as viLocale } from "@/i18n/locales/vi";
import { LegalDocumentView } from "@/components/legal";
import { loadLegalDocument } from "@/lib/legal-documents";

describe("LegalDocumentView", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.history.replaceState(null, "", "/");
  });

  it("renders title, metadata, TOC anchors, and related links without a top switcher", () => {
    const documents = loadLegalDocument("privacy");
    render(<LegalDocumentView slug="privacy" documents={documents} />);

    expect(
      screen.getByRole("heading", { level: 1, name: documents.vi.title }),
    ).toBeInTheDocument();

    expect(
      screen.getByText(new RegExp(`v${documents.vi.version}`)),
    ).toBeInTheDocument();
    expect(
      screen.getByText(new RegExp(documents.vi.effectiveDate)),
    ).toBeInTheDocument();

    const tocNav = screen.getByRole("navigation", {
      name: viLocale.legal.tocAria,
    });
    const tocLinks = tocNav.querySelectorAll("a");
    expect(tocLinks).toHaveLength(documents.vi.sections.length);
    expect(tocLinks[0]).toHaveAttribute("aria-current", "location");

    const firstHeading = documents.vi.sections[0].heading;
    expect(
      screen.getByRole("heading", { level: 2, name: firstHeading }),
    ).toBeInTheDocument();

    expect(
      screen.getByRole("link", { name: viLocale.landing.footerTerms }),
    ).toHaveAttribute("href", "/terms");
    expect(
      screen.getByRole("link", { name: viLocale.legal.viewRoadmap }),
    ).toHaveAttribute("href", "/roadmap");
  });

  it("smooth-scrolls on TOC click and updates active section on scroll", () => {
    const documents = loadLegalDocument("privacy");
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
      cb(0);
      return 1;
    });
    const scrollToSpy = vi
      .spyOn(window, "scrollTo")
      .mockImplementation(() => {});

    render(<LegalDocumentView slug="privacy" documents={documents} />);

    const secondHeading = documents.vi.sections[1].heading;
    const thirdHeading = documents.vi.sections[2].heading;

    const secondLink = screen.getByRole("link", { name: secondHeading });
    fireEvent.click(secondLink);
    expect(scrollToSpy).toHaveBeenCalledWith(
      expect.objectContaining({ behavior: "smooth" }),
    );
    expect(secondLink).toHaveAttribute("aria-current", "location");

    const sectionPositions: Record<string, number> = {
      "section-1": -400,
      "section-2": -120,
      "section-3": 90,
    };
    for (const [index, section] of documents.vi.sections.entries()) {
      const el = document.getElementById(section.id)!;
      const top = sectionPositions[section.id] ?? 400 + index * 120;
      vi.spyOn(el, "getBoundingClientRect").mockReturnValue({
        top,
      } as DOMRect);
    }

    act(() => {
      window.dispatchEvent(new Event("scrollend"));
    });

    const thirdLink = screen.getByRole("link", { name: thirdHeading });
    expect(thirdLink).toHaveAttribute("aria-current", "location");
    expect(secondLink).not.toHaveAttribute("aria-current");
  });
});
