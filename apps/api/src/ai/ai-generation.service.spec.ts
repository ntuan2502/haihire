import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { APP_ERROR_CODES } from "@haihire/shared";
import { AppBadRequestException } from "../common/app-exception";
import type { AiGatewayService } from "./ai-gateway.service";
import {
  AiGenerationService,
  sanitizeParsedCandidateCv,
} from "./ai-generation.service";
import * as pdfTextUtil from "./pdf-text.util";

describe("AiGenerationService", () => {
  let service: AiGenerationService;
  let mockGatewayService: {
    assertFeatureReady: ReturnType<typeof vi.fn>;
    execute: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    mockGatewayService = {
      assertFeatureReady: vi.fn().mockResolvedValue(undefined),
      execute: vi.fn(),
    };
    service = new AiGenerationService(
      mockGatewayService as unknown as AiGatewayService,
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("parses structured JSON questions via SCREENING_QUESTIONS gateway route and filters duplicates", async () => {
    mockGatewayService.execute.mockResolvedValueOnce({
      text: JSON.stringify({
        questions: [
          {
            text: "How many years of TypeScript experience do you have?",
            type: "number",
            required: true,
          },
          {
            text: "Portfolio or GitHub URL",
            type: "url",
            required: false,
          },
          {
            text: "Preferred work model",
            type: "single_choice",
            required: true,
            options: ["Remote", "Hybrid"],
          },
          {
            text: "Existing question?",
            type: "short_text",
            required: true,
          },
          {
            text: "Invalid single choice",
            type: "single_choice",
            required: true,
            options: ["Only one option"],
          },
        ],
      }),
      provider: "GEMINI",
      modelId: "gemini-4-hydrogen",
      connectionId: "conn-1",
      connectionName: "Primary Gemini",
      attempts: 1,
    });

    const res = await service.generateScreeningQuestions("org-1", {
      title: "Senior Frontend Engineer",
      description: "<p>Build React and TypeScript applications.</p>",
      language: "en",
      count: 5,
      existingQuestions: ["Existing question?"],
    });

    expect(mockGatewayService.execute).toHaveBeenCalledWith(
      "org-1",
      "SCREENING_QUESTIONS",
      expect.objectContaining({
        jsonMode: true,
        maxTokens: 2048,
      }),
    );
    expect(res.provider).toBe("GEMINI");
    expect(res.modelId).toBe("gemini-4-hydrogen");
    expect(res.questions).toEqual([
      {
        text: "How many years of TypeScript experience do you have?",
        type: "number",
        required: true,
      },
      {
        text: "Portfolio or GitHub URL",
        type: "url",
        required: false,
      },
      {
        text: "Preferred work model",
        type: "single_choice",
        required: true,
        options: ["Remote", "Hybrid"],
      },
    ]);
  });

  it("routes scoring criteria generation via SCORING_CRITERIA and throws on malformed JSON", async () => {
    mockGatewayService.execute.mockResolvedValueOnce({
      text: "not valid json at all",
      provider: "ANTHROPIC",
      modelId: "claude-sonnet-5-5",
      connectionId: "conn-2",
      connectionName: "Claude",
      attempts: 1,
    });

    await expect(
      service.generateScoringCriteria("org-1", {
        title: "Backend Engineer",
        description: "<p>NestJS</p>",
        language: "en",
        count: 5,
        existingTitles: [],
      }),
    ).rejects.toBeInstanceOf(AppBadRequestException);

    expect(mockGatewayService.execute).toHaveBeenCalledWith(
      "org-1",
      "SCORING_CRITERIA",
      expect.objectContaining({
        jsonMode: true,
      }),
    );
  });

  describe("parseCandidateCv", () => {
    const validPdfFile = {
      originalname: "Nguyen_Anh_Tuan_CV.pdf",
      mimetype: "application/pdf",
      buffer: Buffer.from("%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF"),
      size: 40,
    } as Express.Multer.File;

    it("extracts and sanitizes Vietnamese candidate details via CV_PARSING gateway route", async () => {
      vi.spyOn(pdfTextUtil, "extractPdfTextFromBuffer").mockResolvedValueOnce({
        text: "Nguyễn Anh Tuấn\nEmail: tuan@example.com\nSĐT: +84 912 345 678\nNgày sinh: 1998-05-12",
        truncated: false,
        rawLength: 92,
      });

      mockGatewayService.execute.mockResolvedValueOnce({
        text: JSON.stringify({
          firstName: "Tuấn",
          lastName: "Nguyễn Anh",
          displayName: null,
          email: "  TUAN@EXAMPLE.COM ",
          phone: "+84 912 345 678",
          gender: "nam",
          dateOfBirth: "1998-05-12",
        }),
        provider: "GEMINI",
        modelId: "gemini-4-hydrogen",
        connectionId: "conn-1",
        connectionName: "Primary Gemini",
        attempts: 1,
      });

      const res = await service.parseCandidateCv("org-1", validPdfFile);

      expect(mockGatewayService.execute).toHaveBeenCalledWith(
        "org-1",
        "CV_PARSING",
        expect.objectContaining({
          jsonMode: true,
          temperature: 0,
          pdfAttachment: {
            base64: validPdfFile.buffer.toString("base64"),
            filename: "Nguyen_Anh_Tuan_CV.pdf",
          },
        }),
      );
      expect(res.fields).toEqual({
        firstName: "Tuấn",
        lastName: "Nguyễn Anh",
        displayName: null,
        email: "tuan@example.com",
        phone: "+84 912 345 678",
        gender: "MALE",
        dateOfBirth: "1998-05-12",
      });
      expect(res.extractedFieldCount).toBe(6);
      expect(res.usedPdfAttachment).toBe(true);
    });

    it("sanitizes invalid email, impossible calendar dates, short phones, and falls back to fullName split", () => {
      const sanitized = sanitizeParsedCandidateCv({
        fullName: "Trần Thị Minh",
        displayName: "   ",
        email: "not-an-email",
        phone: "123",
        gender: "UNKNOWN_VALUE",
        dateOfBirth: "1995-02-31",
      });

      expect(sanitized).toEqual({
        firstName: "Minh",
        lastName: "Trần Thị",
        displayName: null,
        email: null,
        phone: null,
        gender: null,
        dateOfBirth: null,
      });
    });

    it("rejects non-PDF files before calling AI gateway", async () => {
      const badFile = {
        originalname: "resume.docx",
        mimetype: "application/octet-stream",
        buffer: Buffer.from("not-a-pdf"),
        size: 9,
      } as Express.Multer.File;

      await expect(
        service.parseCandidateCv("org-1", badFile),
      ).rejects.toBeInstanceOf(AppBadRequestException);
      expect(mockGatewayService.assertFeatureReady).not.toHaveBeenCalled();
      expect(mockGatewayService.execute).not.toHaveBeenCalled();
    });

    it("fails fast before extracting PDF text when CV_PARSING AI feature is disabled or unconfigured", async () => {
      mockGatewayService.assertFeatureReady.mockRejectedValueOnce(
        new AppBadRequestException(
          APP_ERROR_CODES.AI_NOT_CONFIGURED,
          "AI is disabled for CV_PARSING.",
        ),
      );
      const extractSpy = vi.spyOn(pdfTextUtil, "extractPdfTextFromBuffer");

      await expect(
        service.parseCandidateCv("org-1", validPdfFile),
      ).rejects.toMatchObject({
        code: APP_ERROR_CODES.AI_NOT_CONFIGURED,
      });

      expect(mockGatewayService.assertFeatureReady).toHaveBeenCalledWith(
        "org-1",
        "CV_PARSING",
      );
      expect(extractSpy).not.toHaveBeenCalled();
      expect(mockGatewayService.execute).not.toHaveBeenCalled();
    });

    it("sets requiresPdfAttachment true for scanned PDFs without extracted text and false when text is extracted", async () => {
      vi.spyOn(pdfTextUtil, "extractPdfTextFromBuffer")
        .mockResolvedValueOnce({
          text: "",
          truncated: false,
          rawLength: 0,
        })
        .mockResolvedValueOnce({
          text: "Nguyễn Anh Tuấn",
          truncated: false,
          rawLength: 15,
        });

      mockGatewayService.execute
        .mockResolvedValueOnce({
          text: '{"firstName":"Tuấn"}',
          provider: "GEMINI",
          modelId: "gemini-4-hydrogen",
          connectionId: "conn-1",
          connectionName: "Primary Gemini",
          attempts: 1,
        })
        .mockResolvedValueOnce({
          text: '{"firstName":"Tuấn"}',
          provider: "GEMINI",
          modelId: "gemini-4-hydrogen",
          connectionId: "conn-1",
          connectionName: "Primary Gemini",
          attempts: 1,
        });

      await service.parseCandidateCv("org-1", validPdfFile);
      expect(mockGatewayService.execute).toHaveBeenNthCalledWith(
        1,
        "org-1",
        "CV_PARSING",
        expect.objectContaining({ requiresPdfAttachment: true }),
      );

      await service.parseCandidateCv("org-1", validPdfFile);
      expect(mockGatewayService.execute).toHaveBeenNthCalledWith(
        2,
        "org-1",
        "CV_PARSING",
        expect.objectContaining({ requiresPdfAttachment: false }),
      );
    });

    it("throws AI_GENERATION_FAILED when text-only provider is invoked on scanned PDF without text", async () => {
      vi.spyOn(pdfTextUtil, "extractPdfTextFromBuffer").mockResolvedValueOnce({
        text: "",
        truncated: false,
        rawLength: 0,
      });

      mockGatewayService.execute.mockImplementationOnce(
        async (
          _orgId: string,
          _feature: string,
          req: { buildUserPrompt?: (supportsPdf: boolean) => string },
        ) => {
          const prompt = req.buildUserPrompt?.(false);
          return {
            text: prompt || "{}",
            provider: "OPENAI_COMPATIBLE",
            modelId: "local-llama",
            connectionId: "conn-3",
            connectionName: "Local",
            attempts: 1,
          };
        },
      );

      await expect(
        service.parseCandidateCv("org-1", validPdfFile),
      ).rejects.toMatchObject({
        code: APP_ERROR_CODES.AI_GENERATION_FAILED,
      });
    });
  });
});
