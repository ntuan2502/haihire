import { describe, expect, it } from "vitest";
import { parseJsonPayload, stripHtmlTags } from "./ai-text.util";

describe("ai-text.util", () => {
  describe("stripHtmlTags", () => {
    it("strips HTML tags, normalizes whitespace, and decodes common entities", () => {
      const html =
        "<p>Senior&nbsp;Backend &amp; Frontend Engineer &lt;Remote&gt;</p><ul><li>Node.js</li><li>Postgres</li></ul>";
      expect(stripHtmlTags(html)).toBe(
        "Senior Backend & Frontend Engineer <Remote> Node.js Postgres",
      );
    });

    it("returns empty string for whitespace or markup-only inputs", () => {
      expect(stripHtmlTags("<div>  <br/> &nbsp; </div>")).toBe("");
    });
  });

  describe("parseJsonPayload", () => {
    it("parses JSON wrapped in markdown fences and leading prose", () => {
      expect(
        parseJsonPayload('```json\n{"score": 88, "skills": ["TS"]}\n```'),
      ).toEqual({ score: 88, skills: ["TS"] });

      expect(
        parseJsonPayload('Here is the evaluation:\n{"score": 92}\nDone.'),
      ).toEqual({ score: 92 });
    });

    it("throws Invalid JSON error when payload has no valid JSON object", () => {
      expect(() => parseJsonPayload("Not valid JSON at all")).toThrow(
        "Invalid JSON",
      );
      expect(() => parseJsonPayload("{broken json")).toThrow("Invalid JSON");
    });
  });
});
