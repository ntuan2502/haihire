import { Prisma } from "@prisma/client";
import type {
  AiCriterionEvaluation,
  JobScoringConfig,
  OrgLanguage,
} from "@haihire/shared";
import { EncryptionService } from "../../common/encryption.service.ts";
import {
  computeScoringInputHash,
  computeWeightedCriteriaScore,
} from "../../ai/ai-scoring-hash.util.ts";
import type { SeedClock } from "./seed-time.util.ts";

export type SeedAiEvalDisposition =
  | "STRONG"
  | "MEDIUM"
  | "LOW"
  | "NO_CV"
  | "SCANNED"
  | "TRUNCATED"
  | "STALE"
  | "FAILED"
  | "PENDING"
  | "UNSCORED";

export interface BuildAiEvaluationInput {
  id: string;
  organizationId: string;
  applicationId: string;
  jobTitle: string;
  jobDescription: string;
  experienceLevel: string | null;
  workplace: string | null;
  scoringConfig: JobScoringConfig;
  resumeUrl: string | null;
  resumeFileName: string | null;
  coverLetter: string | null;
  screeningAnswers: unknown;
  locale: OrgLanguage;
  disposition: SeedAiEvalDisposition;
  scoredAt: Date;
  seedIndex: number;
}

export interface BuiltAiEvaluationResult {
  evaluationRow: Prisma.ApplicationAiEvaluationCreateManyInput;
  matchScore: number | null;
}

export function buildApplicationAiEvaluation(
  input: BuildAiEvaluationInput,
): BuiltAiEvaluationResult | null {
  if (
    input.disposition === "UNSCORED" ||
    input.scoringConfig.criteria.length === 0
  ) {
    return null;
  }

  const realInputHash = computeScoringInputHash({
    jobTitle: input.jobTitle,
    jobDescription: input.jobDescription,
    experienceLevel: input.experienceLevel,
    workplace: input.workplace,
    scoringConfig: input.scoringConfig,
    resumeUrl: input.resumeUrl,
    resumeFileName: input.resumeFileName,
    coverLetter: input.coverLetter,
    screeningAnswers: input.screeningAnswers,
  });

  if (input.disposition === "PENDING") {
    return {
      matchScore: null,
      evaluationRow: {
        id: input.id,
        organizationId: input.organizationId,
        applicationId: input.applicationId,
        status: "PENDING",
        overallScore: null,
        breakdown: Prisma.JsonNull,
        summary: null,
        strengths: Prisma.JsonNull,
        gaps: Prisma.JsonNull,
        suggestedQuestions: Prisma.JsonNull,
        warningCode: null,
        cvExtractedChars: null,
        provider: null,
        modelId: null,
        inputHash: realInputHash,
        errorMessage: null,
        scoredAt: null,
        createdAt: input.scoredAt,
        updatedAt: input.scoredAt,
      },
    };
  }

  if (input.disposition === "FAILED") {
    return {
      matchScore: null,
      evaluationRow: {
        id: input.id,
        organizationId: input.organizationId,
        applicationId: input.applicationId,
        status: "FAILED",
        overallScore: null,
        breakdown: Prisma.JsonNull,
        summary: null,
        strengths: Prisma.JsonNull,
        gaps: Prisma.JsonNull,
        suggestedQuestions: Prisma.JsonNull,
        warningCode: null,
        cvExtractedChars: input.resumeUrl ? 2450 : 0,
        provider: "OPENAI",
        modelId: "gpt-4o-mini",
        inputHash: realInputHash,
        errorMessage:
          input.locale === "vi"
            ? "Vượt giới hạn gọi API từ nhà cung cấp (HTTP 429). Vui lòng thử chấm lại."
            : "Provider rate limit exceeded (HTTP 429). Please retry scoring.",
        scoredAt: input.scoredAt,
        createdAt: input.scoredAt,
        updatedAt: input.scoredAt,
      },
    };
  }

  const warningCode =
    input.disposition === "NO_CV"
      ? "NO_CV"
      : input.disposition === "SCANNED"
        ? "CV_UNREADABLE_SCANNED"
        : input.disposition === "TRUNCATED"
          ? "CV_TRUNCATED"
          : null;

  const cvExtractedChars =
    input.disposition === "NO_CV"
      ? 0
      : input.disposition === "SCANNED"
        ? 118
        : input.disposition === "TRUNCATED"
          ? 14820
          : 2640 + (input.seedIndex % 9) * 210;

  const isVi = input.locale === "vi";
  const baseRatio =
    input.disposition === "STRONG" || input.disposition === "STALE"
      ? 0.88
      : input.disposition === "MEDIUM" || input.disposition === "TRUNCATED"
        ? 0.68
        : input.disposition === "NO_CV"
          ? 0.52
          : input.disposition === "SCANNED"
            ? 0.44
            : 0.34;

  const totalWeight =
    input.scoringConfig.criteria.reduce(
      (sum, c) => sum + Math.max(0, c.weight),
      0,
    ) || 1;

  const criteriaResults: AiCriterionEvaluation[] =
    input.scoringConfig.criteria.map((c, idx) => {
      const safeMax = c.maxScore > 0 ? c.maxScore : 10;
      const jitter = ((input.seedIndex + idx) % 3) * 0.04 - 0.03;
      const ratio = Math.max(0.15, Math.min(0.98, baseRatio + jitter));
      const score = Math.max(1, Math.min(safeMax, Math.round(safeMax * ratio)));
      const confidence =
        warningCode === "NO_CV" || warningCode === "CV_UNREADABLE_SCANNED"
          ? 38
          : 84 - (idx % 3) * 5;
      const confidenceLevel: "high" | "medium" | "low" =
        confidence >= 75 ? "high" : confidence >= 50 ? "medium" : "low";
      return {
        key: c.key,
        title: c.title,
        category: c.category,
        weight: c.weight,
        normalizedWeight: Math.round(
          (Math.max(0, c.weight) / totalWeight) * 100,
        ),
        score,
        maxScore: safeMax,
        confidence,
        confidenceLevel,
        evidence: isVi
          ? `Ghi nhận trực tiếp từ hồ sơ ứng tuyển và câu trả lời sàng lọc cho tiêu chí "${c.title}".`
          : `Observed directly from application dossier and screening responses for "${c.title}".`,
        strengths:
          score / safeMax >= 0.7
            ? [
                isVi
                  ? `Đáp ứng tốt yêu cầu cốt lõi ở tiêu chí ${c.title}.`
                  : `Strong alignment demonstrated for ${c.title}.`,
              ]
            : [],
        gaps:
          score / safeMax < 0.7
            ? [
                isVi
                  ? `Cần làm rõ thêm bằng chứng thực chiến cho ${c.title} khi phỏng vấn.`
                  : `Probe deeper on production proof points for ${c.title}.`,
              ]
            : [],
      };
    });

  const overallScore = computeWeightedCriteriaScore(criteriaResults);
  const strengths = Array.from(
    new Set(criteriaResults.flatMap((c) => c.strengths)),
  ).slice(0, 5);
  const gaps = Array.from(
    new Set(criteriaResults.flatMap((c) => c.gaps)),
  ).slice(0, 5);

  const summary =
    warningCode === "NO_CV"
      ? isVi
        ? "Ứng viên không đính kèm CV PDF; điểm số được đánh giá thận trọng dựa trên thư giới thiệu và câu trả lời sàng lọc."
        : "No PDF resume attached; score reflects cautious evaluation from cover letter and screening answers."
      : warningCode === "CV_UNREADABLE_SCANNED"
        ? isVi
          ? "Tệp CV có dấu hiệu là bản scan ảnh (rất ít văn bản trích xuất được). Cần yêu cầu bản PDF có text hoặc phỏng vấn xác minh."
          : "Resume appears to be a scanned image PDF with minimal extractable text. Verify skills live."
        : warningCode === "CV_TRUNCATED"
          ? isVi
            ? "Hồ sơ dài hơn giới hạn phân tích (đã cắt bớt). Các kinh nghiệm trọng tâm vẫn thể hiện mức độ phù hợp khá tốt."
            : "Resume exceeded token truncation threshold; core senior signals still indicate solid fit."
          : overallScore >= 80
            ? isVi
              ? "Ứng viên phù hợp cao với vị trí, có kinh nghiệm thực chiến rõ ràng và số liệu đo lường thuyết phục."
              : "Strong overall match with clear production track record and quantified impact."
            : overallScore >= 55
              ? isVi
                ? "Ứng viên đạt mức phù hợp trung bình khá; đáp ứng nền tảng nhưng cần đào sâu thêm ở vòng kỹ thuật."
                : "Solid mid-tier fit; meets baseline expectations with a few areas to validate live."
              : isVi
                ? "Mức độ phù hợp thấp so với yêu cầu trọng yếu của vị trí. Cân nhắc kỹ trước khi đưa vào vòng phỏng vấn."
                : "Low match against core job requirements. Recommend cautious review before advancing.";

  const suggestedQuestions = isVi
    ? [
        `Hãy chia sẻ một tình huống thực tế bạn giải quyết vấn đề khó nhất liên quan đến ${input.jobTitle}.`,
        "Kết quả đo lường cụ thể nào bạn tự hào nhất trong 12 tháng gần đây?",
      ]
    : [
        `Walk us through the hardest problem you personally solved relevant to ${input.jobTitle}.`,
        "What measurable outcome from the past 12 months are you most proud of?",
      ];

  const isStale = input.disposition === "STALE";
  const provider = input.seedIndex % 2 === 0 ? "OPENAI" : "GEMINI";
  const modelId = provider === "OPENAI" ? "gpt-4o-mini" : "gemini-2.5-flash";

  return {
    matchScore: overallScore,
    evaluationRow: {
      id: input.id,
      organizationId: input.organizationId,
      applicationId: input.applicationId,
      status: "COMPLETED",
      overallScore,
      breakdown: {
        version: 2,
        criteria: criteriaResults,
      } as unknown as Prisma.InputJsonValue,
      summary,
      strengths: strengths as unknown as Prisma.InputJsonValue,
      gaps: gaps as unknown as Prisma.InputJsonValue,
      suggestedQuestions:
        suggestedQuestions as unknown as Prisma.InputJsonValue,
      warningCode,
      cvExtractedChars,
      provider,
      modelId,
      inputHash: isStale ? "stale-seed-hash-0000000000000001" : realInputHash,
      errorMessage: null,
      scoredAt: input.scoredAt,
      createdAt: input.scoredAt,
      updatedAt: input.scoredAt,
    },
  };
}

export interface SampleDisabledAiConfig {
  setting: Prisma.OrganizationAiSettingCreateInput;
  connections: Prisma.OrganizationAiConnectionCreateInput[];
  routes: Prisma.OrganizationAiFeatureRouteCreateInput[];
}

/**
 * Builds DISABLED sample AI settings/connections/routes for Demo 1 on a clean DB.
 * Uses EncryptionService (AES-256-GCM) so decryption never crashes when inspecting the UI,
 * while keeping `isEnabled: false` everywhere so no background scoring jobs fire outbound requests.
 */
export function buildDemo1DisabledSampleAiConfig(
  organizationId: string,
  clock: SeedClock,
): SampleDisabledAiConfig {
  const encryption = new EncryptionService();
  const primaryConnId = "00000000-9101-4001-8000-000000000001";
  const fallbackConnId = "00000000-9101-4001-8000-000000000002";

  const encryptedOpenAi = encryption.encrypt(
    "sk-demo-disabled-0000000000001234",
  );
  const encryptedGemini = encryption.encrypt(
    "AIzaSyDemoDisabled00000000005678",
  );

  return {
    setting: {
      id: "00000000-9100-4001-8000-000000000001",
      organization: { connect: { id: organizationId } },
      isEnabled: false,
      autoScoreApplications: false,
      defaultRouteMode: "FAILOVER",
      defaultRouteTargets: [
        { connectionId: primaryConnId, modelId: "gpt-4o-mini", priority: 1 },
        {
          connectionId: fallbackConnId,
          modelId: "gemini-2.5-flash",
          priority: 2,
        },
      ] as unknown as Prisma.InputJsonValue,
      createdAt: clock.daysAgo(20),
      updatedAt: clock.daysAgo(2),
    },
    connections: [
      {
        id: primaryConnId,
        organization: { connect: { id: organizationId } },
        name: "OpenAI Primary (Sample - Disabled)",
        provider: "OPENAI",
        defaultModelId: "gpt-4o-mini",
        encryptedApiKey: encryptedOpenAi,
        apiKeyLast4: "1234",
        baseUrl: null,
        isEnabled: false,
        lastStatus: "UNTESTED",
        lastError: null,
        lastTestedAt: null,
        lastUsedAt: null,
        consecutiveFailures: 0,
        createdAt: clock.daysAgo(20),
        updatedAt: clock.daysAgo(2),
      },
      {
        id: fallbackConnId,
        organization: { connect: { id: organizationId } },
        name: "Gemini Fallback (Sample - Disabled)",
        provider: "GEMINI",
        defaultModelId: "gemini-2.5-flash",
        encryptedApiKey: encryptedGemini,
        apiKeyLast4: "5678",
        baseUrl: null,
        isEnabled: false,
        lastStatus: "ERROR",
        lastError: "API key not verified (sample connection disabled)",
        lastTestedAt: clock.daysAgo(3),
        lastUsedAt: null,
        consecutiveFailures: 1,
        createdAt: clock.daysAgo(18),
        updatedAt: clock.daysAgo(3),
      },
    ],
    routes: [
      {
        id: "00000000-9102-4001-8000-000000000001",
        organization: { connect: { id: organizationId } },
        feature: "APPLICATION_SCORING",
        isEnabled: false,
        mode: "FAILOVER",
        targets: [
          { connectionId: primaryConnId, modelId: "gpt-4o-mini", priority: 1 },
          {
            connectionId: fallbackConnId,
            modelId: "gemini-2.5-flash",
            priority: 2,
          },
        ] as unknown as Prisma.InputJsonValue,
        createdAt: clock.daysAgo(16),
        updatedAt: clock.daysAgo(2),
      },
      {
        id: "00000000-9102-4001-8000-000000000002",
        organization: { connect: { id: organizationId } },
        feature: "SCREENING_QUESTIONS",
        isEnabled: false,
        mode: "INHERIT_DEFAULT",
        targets: [] as unknown as Prisma.InputJsonValue,
        createdAt: clock.daysAgo(16),
        updatedAt: clock.daysAgo(2),
      },
    ],
  };
}
