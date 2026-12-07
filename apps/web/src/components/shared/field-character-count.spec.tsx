import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { CharacterCount, FieldFooter } from "./field-character-count";

vi.mock("@/i18n", () => ({
  useI18n: () => ({
    locale: "en",
    t: (_key: string, params?: Record<string, string | number>) =>
      `${params?.count ?? 0} / ${params?.max ?? 0} characters`,
  }),
}));

describe("CharacterCount & FieldFooter", () => {
  it("renders formatted counter with muted tone below 90%", () => {
    const { container } = render(<CharacterCount count={120} max={1000} />);
    const el = screen.getByText("120 / 1,000 characters");
    expect(el).toBeInTheDocument();
    expect(el.className).toContain("text-muted-foreground");
    expect(container.firstChild).toBe(el);
  });

  it("renders amber warning tone at >= 90% and destructive tone at >= 100%", () => {
    const { rerender } = render(<CharacterCount count={900} max={1000} />);
    expect(screen.getByText("900 / 1,000 characters").className).toContain(
      "text-amber-600",
    );

    rerender(<CharacterCount count={1000} max={1000} />);
    expect(screen.getByText("1,000 / 1,000 characters").className).toContain(
      "text-destructive",
    );
  });

  it("renders FieldFooter with left error alert and right-aligned counter", () => {
    render(
      <FieldFooter
        errorId="bio-error"
        errorMessage="Field is required"
        count={0}
        max={500}
      />,
    );

    const alert = screen.getByRole("alert");
    expect(alert).toHaveAttribute("id", "bio-error");
    expect(alert).toHaveTextContent("Field is required");
    expect(screen.getByText("0 / 500 characters")).toBeInTheDocument();
  });
});
