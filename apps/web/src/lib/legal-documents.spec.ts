import { describe, expect, it } from "vitest";
import {
  CURRENT_PRIVACY_POLICY_VERSION,
  CURRENT_TERMS_OF_SERVICE_VERSION,
} from "@haihire/shared";
import { SUPPORTED_LOCALES, type SupportedLocale } from "@/i18n/config";
import {
  loadLegalDocument,
  parseInlineSegments,
  parseLegalMarkdown,
} from "./legal-documents";

const VALID_SAMPLE_MD = `---
version: "1.0"
effectiveDate: "2026-12-04"
title: "Sample Legal Doc"
summary: "Summary"
---

## 1. Scope
Valid body text.
`;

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

  it("loads synchronized legal Markdown files across all supported locales for privacy and terms", () => {
    const locales = Object.keys(SUPPORTED_LOCALES) as SupportedLocale[];

    for (const slug of ["privacy", "terms"] as const) {
      const docs = loadLegalDocument(slug);
      const baseline = docs[locales[0]];
      const expectedVersion =
        slug === "privacy"
          ? CURRENT_PRIVACY_POLICY_VERSION
          : CURRENT_TERMS_OF_SERVICE_VERSION;

      expect(baseline.version).toBe(expectedVersion);
      expect(baseline.effectiveDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(baseline.sections).toHaveLength(10);

      const expectedEmail =
        slug === "privacy"
          ? "privacy@haihire.tun.io.vn"
          : "legal@haihire.tun.io.vn";

      for (const locale of locales) {
        const doc = docs[locale];
        expect(doc.version).toBe(baseline.version);
        expect(doc.effectiveDate).toBe(baseline.effectiveDate);
        expect(doc.sections).toHaveLength(baseline.sections.length);

        const serialized = JSON.stringify(doc);
        expect(serialized).toContain(expectedEmail);
        expect(serialized).not.toContain("@haihire.com");

        for (const section of doc.sections) {
          expect(section.blocks.length).toBeGreaterThan(0);
        }
      }
    }
  });

  it("fails closed when a locale file is unreadable, has zero sections, or has an empty section", () => {
    expect(() =>
      loadLegalDocument("privacy", (_slug, locale) => {
        if (locale === "en") {
          throw new Error("ENOENT privacy.en.md");
        }
        return VALID_SAMPLE_MD;
      }),
    ).toThrow("ENOENT privacy.en.md");

    const noSectionsMd = `---\ntitle: Empty\n---\nNo headings.`;
    expect(() =>
      loadLegalDocument("privacy", (_slug, locale) =>
        locale === "en" ? noSectionsMd : VALID_SAMPLE_MD,
      ),
    ).toThrow("contains no sections");

    const emptySectionMd = `---
version: "1.0"
effectiveDate: "2026-12-04"
title: "Heading Only"
summary: "Summary"
---

## 1. Scope
Has text.

## 2. Empty Section
`;
    expect(() =>
      loadLegalDocument("terms", (_slug, locale) =>
        locale === "vi" ? emptySectionMd : VALID_SAMPLE_MD,
      ),
    ).toThrow('empty section "2. Empty Section"');
  });
});
