import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { RichTextContent } from "./rich-text-content";

describe("RichTextContent", () => {
  it("strips dangerous XSS tags, event handlers, and javascript URLs from HTML", () => {
    const { container } = render(
      <RichTextContent
        content={
          '<h2>Overview</h2><p onclick="alert(1)">Hello<script>alert("xss")</script></p>' +
          '<img src="x" onerror="alert(2)" />' +
          '<a href="javascript:alert(3)">Click</a>'
        }
      />,
    );

    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent(
      "Overview",
    );
    expect(screen.getByText("Hello")).toBeInTheDocument();
    expect(container.querySelector("script")).toBeNull();
    expect(container.querySelector("img")).toBeNull();
    expect(container.innerHTML).not.toContain("onclick");
    expect(container.innerHTML).not.toContain("javascript:");
  });

  it("blocks SSR regex-bypass XSS payloads (void tags, whitespace end-tags, HTML entity URIs, unclosed tags) with identical SSR/client output (C-03)", async () => {
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { sanitizeRichTextHtml } = await import("@/lib/sanitize-rich-text");

    const malicious =
      "<p>Start</p>" +
      '<embed src="javascript:alert(1)" />' +
      '<meta http-equiv="refresh" content="0;url=javascript:alert(2)">' +
      '<base href="https://evil.test/">' +
      '<form action="https://evil.test/steal"><input value="x"></form>' +
      '<script>alert("open-space")</script >' +
      '<svg onload="alert(4)"><script>alert(5)</script></svg>' +
      '<a href="&#106;avascript:alert(6)">EntityLink</a>' +
      '<a href="https://haihire.vn/jobs?a=1&b=2">SafeLink</a>' +
      "<p>Tail<b>Bold</p>" +
      "<script>unclosed-xss";

    const clean = sanitizeRichTextHtml(malicious);
    expect(clean).not.toContain("<embed");
    expect(clean).not.toContain("<meta");
    expect(clean).not.toContain("<base");
    expect(clean).not.toContain("<form");
    expect(clean).not.toContain("<svg");
    expect(clean).not.toContain("<script");
    expect(clean).not.toContain("open-space");
    expect(clean).not.toContain("unclosed-xss");
    expect(clean).not.toContain("javascript:");
    expect(clean).toContain(
      '<a href="https://haihire.vn/jobs?a=1&amp;b=2" target="_blank" rel="noopener noreferrer nofollow">SafeLink</a>',
    );
    expect(clean).toContain("<p>Tail<b>Bold</b></p>");

    const ssrMarkup = renderToStaticMarkup(
      <RichTextContent content={malicious} />,
    );
    const { container } = render(<RichTextContent content={malicious} />);
    expect(container.innerHTML).toBe(ssrMarkup);
  });

  it("renders legacy plain text using whitespace-pre-line fallback", () => {
    render(<RichTextContent content={"Line one\nLine two"} />);

    const el = screen.getByText(/Line one/);
    expect(el.className).toContain("whitespace-pre-line");
    expect(el.textContent).toBe("Line one\nLine two");
  });
});
