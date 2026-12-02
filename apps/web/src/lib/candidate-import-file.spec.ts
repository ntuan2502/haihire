import { describe, expect, it } from "vitest";
import writeXlsxFile, { type SheetData } from "write-excel-file/universal";
import { CANDIDATE_IMPORT_MAX_FILE_BYTES } from "@haihire/shared";
import {
  buildCandidateImportTemplateXlsxData,
  detectCandidateImportFileFormat,
  formatSpreadsheetCell,
  normalizeSpreadsheetSheet,
  parseCandidateImportFile,
} from "./candidate-import-file";

const XLSX_MIME =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

async function createXlsxFile(
  data: SheetData,
  filename = "candidates.xlsx",
): Promise<File> {
  const blob = await writeXlsxFile(data, { sheet: "Candidates" }).toBlob();
  return new File([blob], filename, { type: XLSX_MIME });
}

async function createMultiSheetXlsxFile(
  sheets: Array<{ sheet: string; data: SheetData }>,
  filename = "multi.xlsx",
): Promise<File> {
  const blob = await writeXlsxFile(sheets).toBlob();
  return new File([blob], filename, { type: XLSX_MIME });
}

describe("candidate-import-file", () => {
  describe("detectCandidateImportFileFormat", () => {
    it("recognizes .csv and .xlsx extensions and rejects legacy .xls", () => {
      expect(
        detectCandidateImportFileFormat({ name: "list.csv", type: "text/csv" }),
      ).toBe("csv");
      expect(
        detectCandidateImportFileFormat({
          name: "Candidates.XLSX",
          type: XLSX_MIME,
        }),
      ).toBe("xlsx");
      expect(
        detectCandidateImportFileFormat({
          name: "legacy.xls",
          type: "application/vnd.ms-excel",
        }),
      ).toBeNull();
      expect(
        detectCandidateImportFileFormat({
          name: "resume.pdf",
          type: "application/pdf",
        }),
      ).toBeNull();
    });

    it("falls back to MIME type only when the filename has no extension", () => {
      expect(
        detectCandidateImportFileFormat({ name: "upload", type: XLSX_MIME }),
      ).toBe("xlsx");
      expect(
        detectCandidateImportFileFormat({ name: "upload", type: "text/csv" }),
      ).toBe("csv");
      expect(
        detectCandidateImportFileFormat({ name: "upload", type: "" }),
      ).toBeNull();
    });
  });

  describe("formatSpreadsheetCell", () => {
    it("formats UTC Date cells as ISO YYYY-MM-DD strings without timezone drift", () => {
      expect(formatSpreadsheetCell(new Date(Date.UTC(1998, 4, 12)))).toBe(
        "1998-05-12",
      );
      expect(formatSpreadsheetCell(new Date("invalid"))).toBe("");
    });

    it("normalizes strings, finite numbers, booleans, and nullish values", () => {
      expect(formatSpreadsheetCell("  Tuấn  ")).toBe("Tuấn");
      expect(formatSpreadsheetCell(912345678)).toBe("912345678");
      expect(formatSpreadsheetCell(Number.NaN)).toBe("");
      expect(formatSpreadsheetCell(true)).toBe("true");
      expect(formatSpreadsheetCell(null)).toBe("");
      expect(formatSpreadsheetCell(undefined)).toBe("");
    });
  });

  describe("normalizeSpreadsheetSheet", () => {
    it("drops blank rows, trims trailing empty columns, and enforces row/column limits", () => {
      const normalized = normalizeSpreadsheetSheet([
        ["  ", null, ""],
        ["First Name", "Email", null, ""],
        ["Tuấn", "tuan@example.com", "", null],
        [null, null],
      ]);

      expect(normalized).toEqual({
        headers: ["First Name", "Email"],
        rows: [["Tuấn", "tuan@example.com"]],
        exceededRowLimit: false,
        exceededColumnLimit: false,
      });

      expect(
        normalizeSpreadsheetSheet([["A", "B", "C"]], { maxColumns: 2 }),
      ).toEqual({
        headers: [],
        rows: [],
        exceededRowLimit: false,
        exceededColumnLimit: true,
      });

      expect(
        normalizeSpreadsheetSheet([["A"], ["1"], ["2"]], { maxRows: 1 }),
      ).toEqual({
        headers: [],
        rows: [],
        exceededRowLimit: true,
        exceededColumnLimit: false,
      });
    });
  });

  describe("parseCandidateImportFile (.xlsx & .csv)", () => {
    it("parses a real single-sheet .xlsx file with Vietnamese text, numeric cells, and UTC Date cells", async () => {
      const file = await createXlsxFile([
        [
          { value: "First Name", type: String },
          { value: "Last Name", type: String },
          { value: "Email", type: String },
          { value: "Date of Birth", type: String },
          { value: "Phone", type: String },
        ],
        [null, null, null, null, null],
        [
          { value: "Tuấn", type: String },
          { value: "Nguyễn Anh", type: String },
          { value: "tuan@example.com", type: String },
          {
            value: new Date(Date.UTC(1998, 4, 12)),
            type: Date,
            format: "yyyy-mm-dd",
          },
          { value: 912345678, type: Number },
        ],
      ]);

      const result = await parseCandidateImportFile(file);
      expect(result.ok).toBe(true);
      if (!result.ok) return;

      expect(result.format).toBe("xlsx");
      expect(result.defaultSheetIndex).toBe(0);
      expect(result.sheets).toHaveLength(1);
      expect(result.sheets[0].headers).toEqual([
        "First Name",
        "Last Name",
        "Email",
        "Date of Birth",
        "Phone",
      ]);
      expect(result.sheets[0].rows).toEqual([
        ["Tuấn", "Nguyễn Anh", "tuan@example.com", "1998-05-12", "912345678"],
      ]);
    });

    it("selects the first non-empty worksheet in a multi-sheet .xlsx workbook", async () => {
      const file = await createMultiSheetXlsxFile([
        {
          sheet: "Instructions",
          data: [],
        },
        {
          sheet: "Applicants",
          data: [
            [
              { value: "Full Name", type: String },
              { value: "Email", type: String },
            ],
            [
              { value: "Lan Trần", type: String },
              { value: "lan@example.com", type: String },
            ],
          ],
        },
      ]);

      const result = await parseCandidateImportFile(file);
      expect(result.ok).toBe(true);
      if (!result.ok) return;

      expect(result.sheets.map((s) => s.name)).toEqual([
        "Instructions",
        "Applicants",
      ]);
      expect(result.defaultSheetIndex).toBe(1);
      expect(result.sheets[1].rows).toEqual([["Lan Trần", "lan@example.com"]]);
    });

    it("rejects spoofed or corrupted .xlsx files failing magic bytes or archive parsing", async () => {
      const spoofed = new File(["plain text"], "fake.xlsx", {
        type: XLSX_MIME,
      });
      expect(await parseCandidateImportFile(spoofed)).toEqual({
        ok: false,
        errorCode: "invalidXlsx",
      });

      const corruptedZip = new File(
        [new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0xff, 0x00, 0x01])],
        "corrupt.xlsx",
        { type: XLSX_MIME },
      );
      expect(await parseCandidateImportFile(corruptedZip)).toEqual({
        ok: false,
        errorCode: "invalidXlsx",
      });
    });

    it("rejects files exceeding the 25 MB limit without reading content", async () => {
      const oversized = new File(["x"], "huge.xlsx", { type: XLSX_MIME });
      Object.defineProperty(oversized, "size", {
        value: CANDIDATE_IMPORT_MAX_FILE_BYTES + 1,
      });

      expect(await parseCandidateImportFile(oversized)).toEqual({
        ok: false,
        errorCode: "tooLarge",
      });
    });

    it("builds a valid .xlsx template that round-trips through parseCandidateImportFile", async () => {
      const templateData = buildCandidateImportTemplateXlsxData();
      const file = await createXlsxFile(templateData, "template.xlsx");
      const parsed = await parseCandidateImportFile(file);

      expect(parsed.ok).toBe(true);
      if (!parsed.ok) return;
      expect(parsed.sheets[0].headers).toContain("Email");
      expect(parsed.sheets[0].rows).toHaveLength(2);
      expect(parsed.sheets[0].rows[0]?.[4]).toBe("0912345678");
    });
  });
});
