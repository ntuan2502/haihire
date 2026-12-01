import { describe, expect, it } from "vitest";
import { sanitizeRichTextHtml } from "./sanitize-rich-text";

describe("sanitizeRichTextHtml", () => {
  it("preserves safe formatting and sanitized links", () => {
    const html =
      '<p>Hello <strong>world</strong> <a href="https://example.com" title="Site">link</a></p>';
    expect(sanitizeRichTextHtml(html)).toBe(
      '<p>Hello <strong>world</strong> <a href="https://example.com" target="_blank" rel="noopener noreferrer nofollow">link</a></p>',
    );
  });

  it("drops unsafe protocols and dangerous elements", () => {
    const html =
      '<p><a href="javascript:alert(1)">bad</a></p><script>alert(2)</script>';
    expect(sanitizeRichTextHtml(html)).toBe("<p><a>bad</a></p>");
  });

  it("terminates and preserves content on malformed attributes like stray quotes or equals", () => {
    expect(sanitizeRichTextHtml('<a ">">text</a>')).toContain("text");
    expect(
      sanitizeRichTextHtml('<a ="x" href="https://example.com">ok</a>'),
    ).toBe(
      '<a href="https://example.com" target="_blank" rel="noopener noreferrer nofollow">ok</a>',
    );
    expect(sanitizeRichTextHtml("<p >>hello</p>")).toContain("hello");
  });
});
