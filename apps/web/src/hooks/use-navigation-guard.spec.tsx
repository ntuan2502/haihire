import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useNavigationGuard } from "./use-navigation-guard";

function GuardHarness({
  enabled,
  onAttemptNavigate,
}: {
  enabled: boolean;
  onAttemptNavigate: (href: string) => void;
}) {
  useNavigationGuard(enabled, onAttemptNavigate);
  return (
    <div>
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
      <a href="/jobs">Internal Jobs Link</a>
      <a href="https://external.example.com" target="_blank" rel="noreferrer">
        External Blank Link
      </a>
      <a href="#section-1">Hash Link</a>
      <a href={window.location.pathname + window.location.search}>
        Same URL Link
      </a>
    </div>
  );
}

describe("useNavigationGuard", () => {
  it("intercepts internal link clicks when enabled", () => {
    const onAttempt = vi.fn();
    render(<GuardHarness enabled={true} onAttemptNavigate={onAttempt} />);

    const link = screen.getByRole("link", { name: "Internal Jobs Link" });
    const prevented = !fireEvent.click(link);
    expect(prevented).toBe(true);
    expect(onAttempt).toHaveBeenCalledWith("/jobs");
  });

  it("ignores modifier clicks, hash links, same-URL links, external _blank links, and disabled state", () => {
    const onAttempt = vi.fn();
    const { rerender } = render(
      <GuardHarness enabled={true} onAttemptNavigate={onAttempt} />,
    );

    fireEvent.click(screen.getByRole("link", { name: "Internal Jobs Link" }), {
      ctrlKey: true,
    });
    fireEvent.click(screen.getByRole("link", { name: "External Blank Link" }));
    fireEvent.click(screen.getByRole("link", { name: "Hash Link" }));
    fireEvent.click(screen.getByRole("link", { name: "Same URL Link" }));
    expect(onAttempt).not.toHaveBeenCalled();

    rerender(<GuardHarness enabled={false} onAttemptNavigate={onAttempt} />);
    fireEvent.click(screen.getByRole("link", { name: "Internal Jobs Link" }));
    expect(onAttempt).not.toHaveBeenCalled();
  });
});
