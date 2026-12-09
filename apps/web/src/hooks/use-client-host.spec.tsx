import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { useClientHost } from "./use-client-host";

function TestHostBadge({ fallback }: { fallback?: string }) {
  const host = useClientHost(fallback);
  return <span data-testid="host-badge">{host}</span>;
}

describe("useClientHost", () => {
  it("returns fallback during server rendering without hydration mismatch", () => {
    const html = renderToString(<TestHostBadge fallback="localhost:3000" />);
    expect(html).toContain("localhost:3000");
  });

  it("reads window.location.host on the client after mount", () => {
    render(<TestHostBadge fallback="localhost:3000" />);
    expect(screen.getByTestId("host-badge")).toHaveTextContent(
      window.location.host || "localhost:3000",
    );
  });
});
