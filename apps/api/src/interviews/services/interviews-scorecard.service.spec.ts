import { describe, it, expect, beforeEach } from "vitest";
import { InterviewsScorecardService } from "./interviews-scorecard.service";

describe("InterviewsScorecardService", () => {
  let service: InterviewsScorecardService;

  beforeEach(() => {
    service = new InterviewsScorecardService();
  });

  describe("serializeScorecard", () => {
    it("returns null when scorecard is undefined or null", () => {
      expect(service.serializeScorecard(undefined)).toBeNull();
      expect(service.serializeScorecard(null)).toBeNull();
    });

    it("returns raw string if already a string", () => {
      expect(service.serializeScorecard("test-scorecard")).toBe(
        "test-scorecard",
      );
    });

    it("serializes objects into JSON string", () => {
      const data = { rating: 5, comments: "Excellent" };
      expect(service.serializeScorecard(data)).toBe(JSON.stringify(data));
    });

    it("safely handles circular references without throwing", () => {
      const circular: Record<string, unknown> = {};
      circular.self = circular;
      expect(service.serializeScorecard(circular)).toBeNull();
    });
  });

  describe("parseScorecard", () => {
    it("returns null when scorecardStr is null or empty", () => {
      expect(service.parseScorecard(null)).toBeNull();
      expect(service.parseScorecard("")).toBeNull();
    });

    it("parses valid JSON string", () => {
      const parsed = service.parseScorecard<{ rating: number }>(
        '{"rating": 4}',
      );
      expect(parsed).toEqual({ rating: 4 });
    });

    it("returns null when JSON is invalid", () => {
      expect(service.parseScorecard("invalid json {")).toBeNull();
    });
  });

  describe("mergeScorecardWithAuditHistory", () => {
    it("stamps initial attribution and empty editHistory on first submission while stripping spoofed client metadata", () => {
      const merged = service.mergeScorecardWithAuditHistory(
        null,
        {
          overallRating: 5,
          recommendation: "STRONG_YES",
          feedback: "  Great architecture skills  ",
          submittedById: "spoofed-id",
          editHistory: [{ editedAt: "2020-01-01T00:00:00.000Z" }],
        },
        { id: "user-1", name: "Assigned Interviewer" },
      );

      expect(merged).toMatchObject({
        overallRating: 5,
        recommendation: "STRONG_YES",
        feedback: "Great architecture skills",
        evaluatedBy: "Assigned Interviewer",
        submittedById: "user-1",
        submittedByName: "Assigned Interviewer",
        editHistory: [],
      });
      expect(merged?.submittedAt).toEqual(expect.any(String));
      expect(merged?.updatedAt).toEqual(expect.any(String));
      expect(merged?.submittedById).not.toBe("spoofed-id");
    });

    it("appends previous snapshot into editHistory when scorable fields change and skips duplicate entry on no-op", () => {
      const initial = service.mergeScorecardWithAuditHistory(
        null,
        {
          overallRating: 4,
          recommendation: "YES",
          technicalScore: 4,
          feedback: "Solid",
        },
        { id: "user-1", name: "Nguyen Van A" },
      );

      const noop = service.mergeScorecardWithAuditHistory(
        initial,
        {
          overallRating: 4,
          recommendation: "YES",
          technicalScore: 4,
          feedback: "Solid",
        },
        { id: "user-1", name: "Nguyen Van A" },
      );
      expect(noop?.editHistory).toEqual([]);

      const edited = service.mergeScorecardWithAuditHistory(
        initial,
        {
          overallRating: 5,
          recommendation: "STRONG_YES",
          technicalScore: 5,
          feedback: "Outstanding",
        },
        { id: "user-1", name: "Nguyen Van A" },
      );

      expect(edited?.submittedById).toBe("user-1");
      expect(edited?.submittedAt).toBe(initial?.submittedAt);
      expect(edited?.editHistory).toHaveLength(1);
      expect(
        (edited?.editHistory as Array<Record<string, unknown>>)[0],
      ).toMatchObject({
        editedById: "user-1",
        editedByName: "Nguyen Van A",
        overallRating: 4,
        recommendation: "YES",
        technicalScore: 4,
        feedback: "Solid",
      });
    });
  });
});
