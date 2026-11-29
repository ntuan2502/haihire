import { describe, it, expect } from "vitest";
import { buildCareerJobPath, buildCareerJobSlug } from "./jobs";
import { MAX_PDF_FILE_SIZE_BYTES, validatePdfFile } from "./utils";

describe("Career Job SEO Slugs (L-10)", () => {
  it("builds {slugified-title}-{shortId} from title and first 8 chars of job id", () => {
    expect(
      buildCareerJobSlug({
        id: "12345678-90ab-cdef-1234-567890abcdef",
        title: "Senior Frontend Engineer",
      }),
    ).toBe("senior-frontend-engineer-12345678");
  });

  it("transliterates Vietnamese diacritics via slugify", () => {
    expect(
      buildCareerJobSlug({
        id: "abcdef12-0000-0000-0000-000000000000",
        title: "Kỹ sư Phần mềm Cấp cao",
      }),
    ).toBe("ky-su-phan-mem-cap-cao-abcdef12");
  });

  it("falls back to full job.id when title yields an empty slug", () => {
    expect(buildCareerJobSlug({ id: "job-raw-id-99", title: "---" })).toBe(
      "job-raw-id-99",
    );
    expect(buildCareerJobSlug({ id: "job-raw-id-99", title: null })).toBe(
      "job-raw-id-99",
    );
  });

  it("builds complete public career URL path for orgSlug and job", () => {
    expect(
      buildCareerJobPath("acme-corp", {
        id: "98765432-1111-2222-3333-444444444444",
        title: "Product Designer",
      }),
    ).toBe("/careers/acme-corp/product-designer-98765432");
  });
});

describe("validatePdfFile helper (M-14)", () => {
  it("accepts valid PDF files within the 10MB limit", () => {
    const file = new File(["%PDF-1.4"], "resume.pdf", {
      type: "application/pdf",
    });
    expect(validatePdfFile(file)).toBeNull();
  });

  it("rejects non-PDF extensions or spoofed MIME types", () => {
    const txtFile = new File(["plain text"], "notes.txt", {
      type: "text/plain",
    });
    expect(validatePdfFile(txtFile)).toBe("invalidType");

    const spoofedFile = new File(["binary"], "resume.pdf", {
      type: "image/png",
    });
    expect(validatePdfFile(spoofedFile)).toBe("invalidType");
  });

  it("rejects PDF files exceeding 10MB", () => {
    const largeFile = new File(["x"], "huge.pdf", {
      type: "application/pdf",
    });
    Object.defineProperty(largeFile, "size", {
      value: MAX_PDF_FILE_SIZE_BYTES + 1,
    });
    expect(validatePdfFile(largeFile)).toBe("tooLarge");
  });
});
