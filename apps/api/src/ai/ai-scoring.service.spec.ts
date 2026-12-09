import { EventEmitter } from "node:events";
import { request as httpsRequest } from "node:https";
import { Readable } from "node:stream";
import { gzipSync } from "node:zlib";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { EncryptionService } from "../common/encryption.service";
import type { MinioService } from "../minio/minio.service";
import type { PrismaService } from "../prisma/prisma.service";
import { installMockAiHttp } from "../test/helpers/mock-ai-http";
import {
  createMockPrismaService,
  createMockTable,
} from "../test/helpers/prisma-composer-mock";
import { AiGatewayService } from "./ai-gateway.service";
import {
  AI_SCORING_STALE_ERROR_MESSAGE,
  AI_SCORING_STALE_MS,
  AiScoringService,
  computeScoringInputHash,
  computeWeightedCriteriaScore,
} from "./ai-scoring.service";
import { AiSettingsService } from "./ai-settings.service";

const { mockExtractPdfTextFromBuffer } = vi.hoisted(() => ({
  mockExtractPdfTextFromBuffer: vi.fn(),
}));

vi.mock("node:https", () => ({ request: vi.fn() }));

vi.mock("./pdf-text.util", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./pdf-text.util")>();
  return {
    ...actual,
    extractPdfTextFromBuffer: mockExtractPdfTextFromBuffer,
  };
});

describe("AiScoringService", () => {
  let service: AiScoringService;
  let appTable: ReturnType<typeof createMockTable>;
  let evalTable: ReturnType<typeof createMockTable>;
  let jobTable: ReturnType<typeof createMockTable>;
  let candidateTable: ReturnType<typeof createMockTable>;
  let orgTable: ReturnType<typeof createMockTable>;
  let aiSettingTable: ReturnType<typeof createMockTable>;
  let aiConnectionTable: ReturnType<typeof createMockTable>;
  let aiRouteTable: ReturnType<typeof createMockTable>;
  let encryptionService: EncryptionService;
  let gatewayService: AiGatewayService;
  let settingsService: AiSettingsService;
  let mockMinio: {
    getObjectStream: ReturnType<typeof vi.fn>;
  };
  let mockEvents: { emit: ReturnType<typeof vi.fn> };
  let mockQueue: { add: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    vi.clearAllMocks();

    appTable = createMockTable([
      {
        id: "app-1",
        organizationId: "org-1",
        jobId: "job-1",
        candidateId: "cand-1",
        resumeUrl: "tenants/org-1/resumes/cv.pdf",
        resumeFileName: "alice-cv.pdf",
        coverLetter: "Passionate TypeScript & React engineer.",
        screeningAnswers: [
          {
            questionId: "q1",
            questionText: "Years of TypeScript?",
            type: "number",
            answer: 5,
          },
        ],
        matchScore: null,
        createdAt: new Date().toISOString(),
      },
      {
        id: "app-2",
        organizationId: "org-1",
        jobId: "job-1",
        candidateId: "cand-2",
        resumeUrl: null,
        resumeFileName: null,
        coverLetter: null,
        screeningAnswers: null,
        matchScore: null,
        createdAt: new Date().toISOString(),
      },
    ]);

    evalTable = createMockTable([]);
    jobTable = createMockTable([
      {
        id: "job-1",
        organizationId: "org-1",
        title: "Senior Frontend Engineer",
        department: "Engineering",
        location: "Remote",
        experienceLevel: "SENIOR",
        workplace: "REMOTE",
        description: "<p>React, TypeScript, Next.js required.</p>",
        scoringConfig: {
          autoScore: false,
          criteria: [
            {
              id: "c1",
              key: "react_ts",
              title: "React & TypeScript Mastery",
              category: "Technical",
              description: "Deep production mastery of React and TypeScript.",
              weight: 70,
              maxScore: 10,
            },
            {
              id: "c2",
              key: "product_thinking",
              title: "Product Thinking",
              category: "Experience",
              description: "End-to-end UX ownership.",
              weight: 30,
              maxScore: 10,
            },
          ],
        },
        deletedAt: null,
      },
    ]);
    candidateTable = createMockTable([
      {
        id: "cand-1",
        organizationId: "org-1",
        deletedAt: null,
      },
      {
        id: "cand-2",
        organizationId: "org-1",
        deletedAt: null,
      },
    ]);
    orgTable = createMockTable([
      {
        id: "org-1",
        defaultLanguage: "en",
      },
    ]);
    encryptionService = new EncryptionService();
    const connId = "11111111-1111-4111-8111-111111111111";

    aiSettingTable = createMockTable([
      {
        id: "ai-set-1",
        organizationId: "org-1",
        isEnabled: true,
        autoScoreApplications: false,
        defaultRouteMode: "SINGLE",
        defaultRouteTargets: [
          { connectionId: connId, modelId: null, weight: 1 },
        ],
      },
    ]);
    aiConnectionTable = createMockTable([
      {
        id: connId,
        organizationId: "org-1",
        name: "Primary Gemini",
        provider: "GEMINI",
        defaultModelId: "gemini-4-hydrogen",
        encryptedApiKey: encryptionService.encrypt("AIza-test-key"),
        apiKeyLast4: "-key",
        baseUrl: null,
        isEnabled: true,
        lastStatus: "HEALTHY",
        consecutiveFailures: 0,
      },
    ]);
    aiRouteTable = createMockTable([]);

    const mockPrisma = createMockPrismaService({
      application: appTable,
      applicationAiEvaluation: evalTable,
      job: jobTable,
      candidate: candidateTable,
      organization: orgTable,
      organizationAiSetting: aiSettingTable,
      organizationAiConnection: aiConnectionTable,
      organizationAiFeatureRoute: aiRouteTable,
    }) as unknown as PrismaService;

    gatewayService = new AiGatewayService(mockPrisma, encryptionService);
    settingsService = new AiSettingsService(
      mockPrisma,
      encryptionService,
      gatewayService,
    );

    mockMinio = {
      getObjectStream: vi
        .fn()
        .mockResolvedValue(Readable.from([Buffer.from("%PDF-1.4 sample")])),
    };
    mockEvents = { emit: vi.fn() };
    mockQueue = { add: vi.fn().mockResolvedValue({ id: "job-q-1" }) };

    service = new AiScoringService(
      mockPrisma,
      settingsService,
      gatewayService,
      mockMinio as unknown as MinioService,
      mockEvents as never,
      mockQueue as never,
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("computes deterministic weighted criteria scores and stable input hashes", () => {
    const weighted = computeWeightedCriteriaScore([
      { weight: 70, score: 10, maxScore: 10 },
      { weight: 30, score: 8, maxScore: 10 },
    ]);
    // 100*0.7 + 80*0.3 = 70 + 24 = 94
    expect(weighted).toBe(94);

    const h1 = computeScoringInputHash({
      jobTitle: "Engineer",
      jobDescription: "<p>React</p>",
      resumeUrl: "cv.pdf",
      scoringConfig: { criteria: [], autoScore: false },
    });
    const h2 = computeScoringInputHash({
      jobTitle: "Engineer",
      jobDescription: "React",
      resumeUrl: "cv.pdf",
      scoringConfig: { criteria: [], autoScore: false },
    });
    expect(h1).toBe(h2);
  });

  it("scores application per configured criterion and syncs matchScore", async () => {
    const longCv = "Senior TypeScript and React engineer. ".repeat(15);
    mockExtractPdfTextFromBuffer.mockResolvedValueOnce({
      text: longCv,
      truncated: false,
      rawLength: longCv.length,
    });

    installMockAiHttp(httpsRequest, () => ({
      status: 200,
      body: {
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    criteria: [
                      {
                        key: "react_ts",
                        score: 10,
                        confidence: 95,
                        evidence:
                          "5 years building enterprise React and TypeScript platforms.",
                        strengths: ["5 years TS", "Next.js App Router"],
                        gaps: [],
                      },
                      {
                        key: "product_thinking",
                        score: 8,
                        confidence: 80,
                        evidence: "Led SaaS onboarding redesign.",
                        strengths: ["Reduced onboarding friction"],
                        gaps: ["No B2B analytics metrics listed"],
                      },
                    ],
                    summary: "Excellent frontend match across all criteria.",
                    suggestedQuestions: [
                      "Walk through your Next.js caching strategy.",
                    ],
                  }),
                },
              ],
            },
          },
        ],
      },
    }));

    const evaluation = await service.scoreApplicationNow("org-1", "app-1");

    // Weighted: 100*0.7 + 80*0.3 = 94
    expect(evaluation.status).toBe("COMPLETED");
    expect(evaluation.overallScore).toBe(94);
    expect(evaluation.criteriaResults).toHaveLength(2);
    expect(evaluation.criteriaResults?.[0]).toMatchObject({
      key: "react_ts",
      score: 10,
      maxScore: 10,
      confidence: 95,
      confidenceLevel: "high",
      normalizedWeight: 70,
    });
    expect(evaluation.warningCode).toBeNull();
    expect(evaluation.isStale).toBe(false);
    expect((appTable.store[0] as { matchScore: number }).matchScore).toBe(94);
    expect(mockEvents.emit).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "APPLICATIONS_CHANGED",
        organizationId: "org-1",
      }),
    );
  });

  it("falls back to native PDF inline attachment when scanned PDF yields <200 chars", async () => {
    mockExtractPdfTextFromBuffer.mockResolvedValueOnce({
      text: "",
      truncated: false,
      rawLength: 12,
    });

    let capturedRequestBody = "";
    installMockAiHttp(httpsRequest, (_url, _opts, body) => {
      capturedRequestBody = body;
      return {
        status: 200,
        body: {
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      criteria: [
                        {
                          key: "react_ts",
                          score: 8,
                          confidence: 70,
                          evidence: "Visual CV shows React projects.",
                          strengths: ["React experience"],
                          gaps: [],
                        },
                        {
                          key: "product_thinking",
                          score: 7,
                          confidence: 65,
                          evidence: "Owned UI delivery.",
                          strengths: ["Cross-team work"],
                          gaps: [],
                        },
                      ],
                      summary: "Solid candidate evaluated from scanned PDF.",
                      suggestedQuestions: ["Verify TS depth"],
                    }),
                  },
                ],
              },
            },
          ],
        },
      };
    });

    const evaluation = await service.scoreApplicationNow("org-1", "app-1");

    expect(evaluation.status).toBe("COMPLETED");
    expect(evaluation.warningCode).toBeNull();
    const requestBody = JSON.parse(capturedRequestBody);
    expect(requestBody.contents[0].parts[0].inlineData.mimeType).toBe(
      "application/pdf",
    );
  });

  it("respects autoScore on both org setting and per-job scoringConfig, and supports job batch scoring", async () => {
    await service.maybeAutoEnqueueOnApply("org-1", "app-1");
    expect(mockQueue.add).not.toHaveBeenCalled();

    // Enabling per-job autoScore triggers background enqueue cleanly
    (
      jobTable.store[0] as { scoringConfig: { autoScore: boolean } }
    ).scoringConfig.autoScore = true;
    await service.maybeAutoEnqueueOnApply("org-1", "app-1");
    expect(mockQueue.add).toHaveBeenCalledTimes(1);

    // Reset evaluation status and test job batch enqueue
    evalTable.store.splice(0, evalTable.store.length);
    mockQueue.add.mockClear();
    const batch = await service.enqueueJobPendingScores("org-1", "job-1", 20);
    expect(batch.enqueued).toBe(2);
    expect(mockQueue.add).toHaveBeenCalledTimes(2);

    // Supports addBulk fast path when BullMQ Queue.addBulk is present (M-06)
    evalTable.store.splice(0, evalTable.store.length);
    const addBulk = vi.fn().mockResolvedValue([]);
    (mockQueue as unknown as { addBulk?: ReturnType<typeof vi.fn> }).addBulk =
      addBulk;
    const bulkBatch = await service.enqueueJobPendingScores(
      "org-1",
      "job-1",
      20,
    );
    expect(bulkBatch.enqueued).toBe(2);
    expect(addBulk).toHaveBeenCalledTimes(1);
    expect(addBulk.mock.calls[0]?.[0]).toHaveLength(2);
    delete (mockQueue as unknown as { addBulk?: ReturnType<typeof vi.fn> })
      .addBulk;
  });

  it("executes external AI HTTP fetch outside active withTenantRls DB transactions", async () => {
    const rlsPrisma = createMockPrismaService({
      application: appTable,
      applicationAiEvaluation: evalTable,
      job: jobTable,
      candidate: candidateTable,
      organization: orgTable,
      organizationAiSetting: aiSettingTable,
      organizationAiConnection: aiConnectionTable,
      organizationAiFeatureRoute: aiRouteTable,
    }) as unknown as PrismaService & {
      withTenantRls: (
        orgId: string,
        fn: (tx: PrismaService) => Promise<unknown>,
      ) => Promise<unknown>;
    };

    let activeRlsTxDepth = 0;
    let txPhaseCount = 0;
    let fetchDepthObserved = -1;

    rlsPrisma.withTenantRls = vi.fn(async (_orgId, fn) => {
      txPhaseCount += 1;
      activeRlsTxDepth += 1;
      try {
        return await fn(rlsPrisma);
      } finally {
        activeRlsTxDepth -= 1;
      }
    });

    const isolatedGateway = new AiGatewayService(rlsPrisma, encryptionService);
    const isolatedSettings = new AiSettingsService(
      rlsPrisma,
      encryptionService,
      isolatedGateway,
    );
    const isolatedService = new AiScoringService(
      rlsPrisma,
      isolatedSettings,
      isolatedGateway,
      mockMinio as unknown as MinioService,
      mockEvents as never,
      mockQueue as never,
    );

    mockExtractPdfTextFromBuffer.mockResolvedValueOnce({
      text: "Senior TypeScript engineer. ".repeat(15),
      truncated: false,
      rawLength: 420,
    });

    installMockAiHttp(httpsRequest, async () => {
      fetchDepthObserved = activeRlsTxDepth;
      return {
        status: 200,
        body: {
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      criteria: [
                        {
                          key: "react_ts",
                          score: 9,
                          confidence: 90,
                          evidence: "5 years React & TS.",
                          strengths: ["TypeScript"],
                          gaps: [],
                        },
                        {
                          key: "product_thinking",
                          score: 8,
                          confidence: 80,
                          evidence: "Built SaaS dashboard.",
                          strengths: ["Product focus"],
                          gaps: [],
                        },
                      ],
                      summary: "Strong candidate.",
                      suggestedQuestions: ["Tell us about scaling React apps."],
                    }),
                  },
                ],
              },
            },
          ],
        },
      };
    });

    const evaluation = await isolatedService.scoreApplicationNow(
      "org-1",
      "app-1",
    );

    expect(evaluation.status).toBe("COMPLETED");
    expect(txPhaseCount).toBe(2);
    expect(fetchDepthObserved).toBe(0);
  });

  it("keeps PROCESSING status across non-final BullMQ retries and marks FAILED only on the final attempt", async () => {
    mockExtractPdfTextFromBuffer.mockResolvedValue({
      text: "Senior TypeScript engineer. ".repeat(15),
      truncated: false,
      rawLength: 420,
    });

    const highDemandBody = {
      error: {
        message:
          "This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again later.",
      },
    };

    installMockAiHttp(httpsRequest, () => ({
      status: 503,
      body: highDemandBody,
    }));

    await expect(
      service.scoreApplicationNow("org-1", "app-1", {
        markFailedOnError: false,
      }),
    ).rejects.toThrow(/high demand/i);

    const midRow = evalTable.store[0] as {
      status: string;
      errorMessage: string | null;
    };
    expect(midRow.status).toBe("PROCESSING");
    expect(midRow.errorMessage).toBeNull();

    await expect(
      service.scoreApplicationNow("org-1", "app-1", {
        markFailedOnError: true,
      }),
    ).rejects.toThrow(/high demand/i);

    const finalRow = evalTable.store[0] as {
      status: string;
      errorMessage: string | null;
    };
    expect(finalRow.status).toBe("FAILED");
    expect(finalRow.errorMessage).toMatch(/high demand/i);
  });

  it("resets PENDING evaluations to FAILED when addBulk or partial queue dispatch rejects, preserving retryability", async () => {
    // 1. addBulk rejection resets all selected PENDING evaluations to FAILED
    evalTable.store.splice(0, evalTable.store.length);
    const addBulk = vi.fn().mockRejectedValue(new Error("Redis ECONNREFUSED"));
    (mockQueue as unknown as { addBulk?: ReturnType<typeof vi.fn> }).addBulk =
      addBulk;

    await expect(
      service.enqueueJobPendingScores("org-1", "job-1", 20),
    ).rejects.toThrow("Redis ECONNREFUSED");

    expect(evalTable.store).toHaveLength(2);
    expect(
      evalTable.store.every(
        (r) => (r as { status: string }).status === "FAILED",
      ),
    ).toBe(true);
    delete (mockQueue as unknown as { addBulk?: ReturnType<typeof vi.fn> })
      .addBulk;

    // Subsequent batch attempt can immediately retry the FAILED rows once addBulk recovers
    mockQueue.add.mockClear();
    mockQueue.add
      .mockResolvedValueOnce({ id: "q-1" })
      .mockRejectedValueOnce(new Error("Partial enqueue failure"));

    await expect(
      service.enqueueJobPendingScores("org-1", "job-1", 20),
    ).rejects.toThrow("Partial enqueue failure");

    const statuses = evalTable.store.map(
      (r) => (r as { status: string }).status,
    );
    expect(statuses).toContain("PENDING");
    expect(statuses).toContain("FAILED");
  });

  it("decodes gzip-encoded AI provider responses when upstream ignores Accept-Encoding: identity", async () => {
    const gzipPayload = gzipSync(
      Buffer.from(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      criteria: [
                        {
                          key: "react_ts",
                          score: 9,
                          confidence: 90,
                          evidence: "Strong TypeScript background.",
                          strengths: ["TypeScript"],
                          gaps: [],
                        },
                      ],
                      summary: "Gzip decoded successfully.",
                      suggestedQuestions: [],
                    }),
                  },
                ],
              },
            },
          ],
        }),
        "utf8",
      ),
    );
    mockExtractPdfTextFromBuffer.mockResolvedValue({
      text: "Senior TypeScript engineer. ".repeat(15),
      truncated: false,
      rawLength: 420,
    });

    vi.mocked(httpsRequest).mockImplementation(((
      _url: unknown,
      _opts: unknown,
      onResponse: unknown,
    ) => {
      const outbound = new EventEmitter();
      const end = vi.fn(() => {
        const res = new EventEmitter() as EventEmitter & {
          statusCode: number;
          headers: Record<string, string>;
          destroy: ReturnType<typeof vi.fn>;
        };
        res.statusCode = 200;
        res.headers = { "content-encoding": "gzip" };
        res.destroy = vi.fn();
        (onResponse as (r: unknown) => void)?.(res);
        queueMicrotask(() => {
          res.emit("data", gzipPayload);
          res.emit("end");
        });
      });
      return Object.assign(outbound, { end, destroy: vi.fn() }) as never;
    }) as never);

    const result = await service.scoreApplicationNow("org-1", "app-1");
    expect(result.status).toBe("COMPLETED");
    expect(result.overallScore).toBeGreaterThan(0);
  });

  it("removes existing failed BullMQ job before re-enqueueing with removeOnFail:true and rolls back DB to FAILED if add throws", async () => {
    const removeFn = vi.fn().mockResolvedValue(undefined);
    const getJobFn = vi.fn().mockResolvedValue({
      id: "ai-score-app-1",
      getState: vi.fn().mockResolvedValue("failed"),
      remove: removeFn,
    });
    (mockQueue as unknown as { getJob?: ReturnType<typeof vi.fn> }).getJob =
      getJobFn;

    const queued = await service.enqueueApplicationScore("org-1", "app-1");
    expect(queued.status).toBe("PENDING");
    expect(getJobFn).toHaveBeenCalledWith("ai-score-app-1");
    expect(removeFn).toHaveBeenCalledTimes(1);
    expect(mockQueue.add).toHaveBeenCalledWith(
      "score-application",
      { organizationId: "org-1", applicationId: "app-1" },
      expect.objectContaining({
        jobId: "ai-score-app-1",
        removeOnFail: true,
      }),
    );

    mockQueue.add.mockRejectedValueOnce(new Error("Redis unavailable"));
    await expect(
      service.enqueueApplicationScore("org-1", "app-1"),
    ).rejects.toThrow("Redis unavailable");

    const evalRow = (await evalTable.findFirst({
      where: { organizationId: "org-1", applicationId: "app-1" },
    })) as Record<string, unknown> | null;
    expect(evalRow?.status).toBe("FAILED");
    expect(evalRow?.errorMessage).toContain("Redis unavailable");
  });

  it("recovers stale PENDING/PROCESSING evaluations without touching fresh or COMPLETED rows, and re-enqueues stale rows in batch", async () => {
    const now = Date.now();
    const staleDate = new Date(now - AI_SCORING_STALE_MS - 10_000);
    const freshDate = new Date(now - 5_000);
    const orgStore = orgTable.store as Array<Record<string, unknown>>;
    const evalStore = evalTable.store as Array<Record<string, unknown>>;

    orgStore[0].deletedAt = null;
    evalStore.push(
      {
        id: "eval-stale",
        organizationId: "org-1",
        applicationId: "app-1",
        status: "PROCESSING",
        errorMessage: null,
        createdAt: staleDate,
        updatedAt: staleDate,
      },
      {
        id: "eval-fresh",
        organizationId: "org-1",
        applicationId: "app-2",
        status: "PENDING",
        errorMessage: null,
        createdAt: freshDate,
        updatedAt: freshDate,
      },
      {
        id: "eval-done",
        organizationId: "org-1",
        applicationId: "app-3",
        status: "COMPLETED",
        overallScore: 88,
        errorMessage: null,
        createdAt: staleDate,
        updatedAt: staleDate,
      },
    );

    // Batch should include stale app-1 while skipping fresh pending app-2
    (appTable.store as Array<Record<string, unknown>>).push({
      id: "app-3",
      organizationId: "org-1",
      jobId: "job-1",
      candidateId: "cand-1",
      matchScore: 88,
      createdAt: staleDate.toISOString(),
    });
    mockQueue.add.mockClear();
    const batch = await service.enqueueJobPendingScores("org-1", "job-1", 20);
    expect(batch.enqueued).toBe(1);
    expect(batch.applicationIds).toEqual(["app-1"]);

    // Restore stale state on app-1 and run periodic sweeper
    evalStore[0].status = "PROCESSING";
    evalStore[0].updatedAt = staleDate;
    const sweep = await service.recoverStaleEvaluations();
    expect(sweep).toEqual({ scannedOrgs: 1, recoveredCount: 1 });
    expect(evalStore[0].status).toBe("FAILED");
    expect(evalStore[0].errorMessage).toBe(AI_SCORING_STALE_ERROR_MESSAGE);
    expect(evalStore[1].status).toBe("PENDING");
    expect(evalStore[2].status).toBe("COMPLETED");

    // Safety-net markEvaluationFailed never overwrites COMPLETED
    await service.markEvaluationFailed("org-1", "app-3", "should ignore");
    expect(evalStore[2].status).toBe("COMPLETED");
  });
});
