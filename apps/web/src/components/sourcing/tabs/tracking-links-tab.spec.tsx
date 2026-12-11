import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { SourcingChannel, type TrackingLinkItem } from "@haihire/shared";
import { TrackingLinksTab } from "./tracking-links-tab";

vi.mock("@/i18n", () => ({
  useI18n: () => ({
    t: (key: string) => key,
    locale: "en",
  }),
}));

vi.mock("@/hooks/use-copy-to-clipboard", () => ({
  useCopyToClipboard: () => ({
    copiedKey: null,
    copy: vi.fn(),
  }),
}));

const sampleLink: TrackingLinkItem = {
  id: "link-1",
  name: "LinkedIn Senior Dev",
  token: "abc123",
  source: SourcingChannel.LINKEDIN,
  customSource: null,
  utmSource: "linkedin",
  utmMedium: "social",
  utmCampaign: "q4-hiring",
  utmContent: null,
  jobId: "job-1",
  jobTitle: "Senior Backend Engineer",
  isActive: true,
  clicksCount: 42,
  applicationsCount: 5,
  conversionRate: 11.9,
  createdAt: "2026-01-01T00:00:00.000Z",
};

const originalInnerWidth = window.innerWidth;
const originalMatchMedia = window.matchMedia;

describe("TrackingLinksTab mobile overflow menu", () => {
  afterEach(() => {
    Object.defineProperty(window, "innerWidth", {
      configurable: true,
      writable: true,
      value: originalInnerWidth,
    });
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: originalMatchMedia,
    });
  });

  it("renders mobile cards with top-right overflow menu exposing copy, preview, edit, toggle, and delete", () => {
    Object.defineProperty(window, "innerWidth", {
      configurable: true,
      writable: true,
      value: 375,
    });
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: true,
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    });

    const onEditLink = vi.fn();
    const onToggleStatus = vi.fn();
    const onDeleteLink = vi.fn();

    render(
      <TrackingLinksTab
        data={{
          data: [sampleLink],
          total: 1,
          page: 1,
          limit: 20,
          totalPages: 1,
        }}
        page={1}
        onPageChange={vi.fn()}
        orgSlug="alpha"
        onEditLink={onEditLink}
        onToggleStatus={onToggleStatus}
        onDeleteLink={onDeleteLink}
      />,
    );

    expect(screen.queryByRole("table")).not.toBeInTheDocument();

    const overflowTrigger = screen.getByRole("button", {
      name: "common.actions: LinkedIn Senior Dev",
    });
    fireEvent.pointerDown(overflowTrigger, { button: 0, ctrlKey: false });
    fireEvent.click(overflowTrigger);

    expect(
      screen.getByRole("menuitem", { name: "sourcing.links.copyLink" }),
    ).toBeInTheDocument();

    const previewLink = screen.getByRole("menuitem", {
      name: "sourcing.modal.previewLabel",
    });
    expect(previewLink).toHaveAttribute("target", "_blank");
    expect(previewLink).toHaveAttribute("rel", "noopener noreferrer");

    fireEvent.click(screen.getByRole("menuitem", { name: "common.edit" }));
    expect(onEditLink).toHaveBeenCalledWith(sampleLink);

    fireEvent.pointerDown(overflowTrigger, { button: 0, ctrlKey: false });
    fireEvent.click(overflowTrigger);
    fireEvent.click(
      screen.getByRole("menuitem", { name: "sourcing.links.toggleStatus" }),
    );
    expect(onToggleStatus).toHaveBeenCalledWith("link-1", true);

    fireEvent.pointerDown(overflowTrigger, { button: 0, ctrlKey: false });
    fireEvent.click(overflowTrigger);
    fireEvent.click(screen.getByRole("menuitem", { name: "common.delete" }));
    expect(
      screen.getByRole("heading", { name: "sourcing.links.deleteTitle" }),
    ).toBeInTheDocument();
  });
});
