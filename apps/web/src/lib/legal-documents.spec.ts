import { describe, expect, it } from "vitest";
import {
  loadLegalDocument,
  parseInlineSegments,
  parseLegalMarkdown,
} from "./legal-documents";

describe("legal-documents", () => {
  it("parses inline bold and code segments without HTML injection", () => {
    const segments = parseInlineSegments(
      "Use **AES-256-GCM** and `privacy@haihire.tun.io.vn` safely.",
    );

    expect(segments).toEqual([
      { type: "text", text: "Use " },
      { type: "strong", text: "AES-256-GCM" },
      { type: "text", text: " and " },
      { type: "code", text: "privacy@haihire.tun.io.vn" },
      { type: "text", text: " safely." },
    ]);
  });

  it("parses frontmatter, section IDs, paragraphs, and bullet lists", () => {
    const sample = `---
version: "2.1"
effectiveDate: "2026-12-04"
title: "Sample Title"
summary: "Sample Summary"
---

## 1. Scope
First paragraph line.

- **Item A:** Description A
- Item B

## 2. Contact
Reach \`support@haihire.tun.io.vn\`.
`;

    const parsed = parseLegalMarkdown(sample, "privacy", "en");
    expect(parsed.version).toBe("2.1");
    expect(parsed.effectiveDate).toBe("2026-12-04");
    expect(parsed.title).toBe("Sample Title");
    expect(parsed.summary).toBe("Sample Summary");
    expect(parsed.sections).toHaveLength(2);
    expect(parsed.sections[0].id).toBe("section-1");
    expect(parsed.sections[0].blocks[0].type).toBe("paragraph");
    expect(parsed.sections[0].blocks[1].type).toBe("list");
    expect(parsed.sections[1].id).toBe("section-2");
  });

  it("loads synchronized Vietnamese and English Markdown files for privacy and terms", () => {
    for (const slug of ["privacy", "terms"] as const) {
      const docs = loadLegalDocument(slug);
      expect(docs.vi.version).toMatch(/^\d+\.\d+$/);
      expect(docs.en.version).toBe(docs.vi.version);
      expect(docs.vi.effectiveDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(docs.en.effectiveDate).toBe(docs.vi.effectiveDate);
      expect(docs.vi.sections).toHaveLength(10);
      expect(docs.en.sections).toHaveLength(10);

      const serializedVi = JSON.stringify(docs.vi);
      const serializedEn = JSON.stringify(docs.en);
      const expectedEmail =
        slug === "privacy"
          ? "privacy@haihire.tun.io.vn"
          : "legal@haihire.tun.io.vn";
      expect(serializedVi).toContain(expectedEmail);
      expect(serializedEn).toContain(expectedEmail);
      expect(serializedVi).not.toContain("@haihire.com");
      expect(serializedEn).not.toContain("@haihire.com");

      for (const section of [...docs.vi.sections, ...docs.en.sections]) {
        expect(section.blocks.length).toBeGreaterThan(0);
      }
    }
  });
});
