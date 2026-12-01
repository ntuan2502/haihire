import {
  describe,
  it,
  expect,
  beforeAll,
  afterAll,
  beforeEach,
  afterEach,
} from "vitest";
import { randomUUID } from "node:crypto";
import { JwtService } from "@nestjs/jwt";
import { ApplicationStage, Role } from "@prisma/client";
import {
  createTestApp,
  type TestAgent,
  type TestAppContext,
} from "../../src/test/helpers/test-app";
import { cleanDatabase } from "../../src/test/helpers/test-db";
import {
  createTestUser,
  createTestOrg,
  createTestJob,
  createTestCandidate,
  createTestApplication,
  generateTestAuthCookie,
} from "../../src/test/helpers/test-fixtures";
import { MinioService } from "../../src/minio/minio.service";

const PDF_CV_CONTENT = Buffer.from("%PDF-1.4 CV Content for Alpha\n%%EOF");
const PDF_PORTFOLIO_CONTENT = Buffer.from(
  "%PDF-1.4 Portfolio Content for Alpha\n%%EOF",
);

describe("Cross-Tenant Isolation E2E Security Test Suite (Real HTTP + DB + RLS + MinIO)", () => {
  let ctx: TestAppContext;
  let jwtService: JwtService;
  let minioService: MinioService;

  let orgAId: string;
  let orgBId: string;
  let candAId: string;
  let appAId: string;
  let cvUrl: string;
  let portfolioUrl: string;
  let agentA: TestAgent;
  let agentB: TestAgent;

  beforeAll(async () => {
    ctx = await createTestApp();
    jwtService = ctx.app.get(JwtService);
    minioService = ctx.app.get(MinioService);
  });

  afterAll(async () => {
    if (ctx) {
      await ctx.close();
    }
  });

  beforeEach(async () => {
    await cleanDatabase(ctx.prisma);

    const userA = await createTestUser(ctx.prisma, {
      email: `alice-${randomUUID().slice(0, 8)}@alpha.corp`,
      firstName: "Alice",
      lastName: "Recruiter",
    });
    const orgA = await createTestOrg(ctx.prisma, userA.id, {
      name: "Alpha Technology Corp",
    });
    orgAId = orgA.id;

    const userB = await createTestUser(ctx.prisma, {
      email: `bob-${randomUUID().slice(0, 8)}@beta.corp`,
      firstName: "Bob",
      lastName: "Intruder",
    });
    const orgB = await createTestOrg(ctx.prisma, userB.id, {
      name: "Beta Financial Partners",
    });
    orgBId = orgB.id;

    const jobA = await createTestJob(ctx.prisma, orgAId, userA.id, {
      title: "Principal Staff Engineer (Confidential)",
    });

    const makeMulterPdf = (name: string, buf: Buffer): Express.Multer.File =>
      ({
        fieldname: "file",
        originalname: name,
        encoding: "7bit",
        mimetype: "application/pdf",
        size: buf.length,
        buffer: buf,
      }) as Express.Multer.File;

    const cvUpload = await minioService.uploadFile(
      makeMulterPdf("cv.pdf", PDF_CV_CONTENT),
      "resumes",
      orgAId,
    );
    const portfolioUpload = await minioService.uploadFile(
      makeMulterPdf("portfolio.pdf", PDF_PORTFOLIO_CONTENT),
      "resumes",
      orgAId,
    );
    cvUrl = cvUpload.url;
    portfolioUrl = portfolioUpload.url;

    const cvStoredFile = await ctx.prisma.storedFile.create({
      data: {
        organizationId: orgAId,
        objectKey: cvUpload.fileName,
        originalName: "cv.pdf",
        mimeType: "application/pdf",
        sizeBytes: cvUpload.size,
      },
    });
    const portfolioStoredFile = await ctx.prisma.storedFile.create({
      data: {
        organizationId: orgAId,
        objectKey: portfolioUpload.fileName,
        originalName: "portfolio.pdf",
        mimeType: "application/pdf",
        sizeBytes: portfolioUpload.size,
      },
    });

    const candA = await createTestCandidate(ctx.prisma, orgAId, {
      firstName: "Charlie",
      lastName: "Alpha",
      email: "charlie@alpha-candidate.com",
      phone: "+84901234567",
    });
    candAId = candA.id;
    await ctx.prisma.candidate.update({
      where: { id: candAId },
      data: {
        resumeUrl: cvUrl,
        resumeFileName: "cv.pdf",
        resumeMimeType: "application/pdf",
        resumeFileSize: cvUpload.size,
        resumeFileId: cvStoredFile.id,
      },
    });

    await ctx.prisma.candidateDocument.create({
      data: {
        organizationId: orgAId,
        candidateId: candAId,
        name: "portfolio.pdf",
        url: portfolioUrl,
        size: portfolioUpload.size,
        mimeType: "application/pdf",
        type: "Portfolio",
        storedFileId: portfolioStoredFile.id,
      },
    });

    const appA = await createTestApplication(
      ctx.prisma,
      orgAId,
      jobA.id,
      candAId,
      {
        stage: ApplicationStage.APPLIED,
      },
    );
    appAId = appA.id;
    await ctx.prisma.application.update({
      where: { id: appAId },
      data: {
        resumeUrl: cvUrl,
        resumeFileName: "cv.pdf",
        resumeMimeType: "application/pdf",
        resumeFileSize: cvUpload.size,
        resumeFileId: cvStoredFile.id,
      },
    });

    agentA = ctx.createAgent();
    const tokenA = generateTestAuthCookie(
      jwtService,
      { ...userA, role: Role.ADMIN },
      orgAId,
    ).replace("haihire_token=", "");
    agentA.setCookie("haihire_token", tokenA);

    agentB = ctx.createAgent();
    const tokenB = generateTestAuthCookie(
      jwtService,
      { ...userB, role: Role.ADMIN },
      orgBId,
    ).replace("haihire_token=", "");
    agentB.setCookie("haihire_token", tokenB);
  });

  afterEach(async () => {
    if (minioService && orgAId) {
      await minioService.deleteTenantPrefix(orgAId).catch(() => {});
    }
    if (minioService && orgBId) {
      await minioService.deleteTenantPrefix(orgBId).catch(() => {});
    }
  });

  it("Case 1: User B calling GET /candidates/:id (Candidate A) returns 403/404 with ZERO PII leak", async () => {
    const res = await agentB.get(`/candidates/${candAId}`);
    expect([403, 404]).toContain(res.status);
    const bodyText = await res.text();
    expect(bodyText).not.toContain("charlie@alpha-candidate.com");
    expect(bodyText).not.toContain("Charlie");
  });

  it("Case 2: User B calling GET /applications/:id (Application A) returns 403/404 with ZERO data leak", async () => {
    const res = await agentB.get(`/applications/${appAId}`);
    expect([403, 404]).toContain(res.status);
    const bodyText = await res.text();
    expect(bodyText).not.toContain("Principal Staff Engineer");
    expect(bodyText).not.toContain("charlie@alpha-candidate.com");
  });

  it("Case 3: User B calling GET /candidates/:id/documents/download returns 403/404 without streaming PDF", async () => {
    const res = await agentB.get(
      `/candidates/${candAId}/documents/download?url=${encodeURIComponent(portfolioUrl)}&name=portfolio.pdf`,
    );
    expect([403, 404]).toContain(res.status);
    const bodyText = await res.text();
    expect(bodyText).not.toContain("Portfolio Content for Alpha");
  });

  it("Case 4: User B calling GET /applications/:id/documents/download returns 403/404 without streaming PDF", async () => {
    const res = await agentB.get(
      `/applications/${appAId}/documents/download?url=${encodeURIComponent(cvUrl)}&name=cv.pdf`,
    );
    expect([403, 404]).toContain(res.status);
    const bodyText = await res.text();
    expect(bodyText).not.toContain("CV Content for Alpha");
  });

  it("Case 5: User B calling PATCH /candidates/:id returns 403/404 and leaves DB record untouched", async () => {
    const res = await agentB.patch(`/candidates/${candAId}`, {
      firstName: "MALICIOUS",
    });
    expect([403, 404]).toContain(res.status);

    const candidateRow = await ctx.prisma.candidate.findUnique({
      where: { id: candAId },
    });
    expect(candidateRow?.firstName).toBe("Charlie");
    expect(candidateRow?.lastName).toBe("Alpha");
  });

  it("Case 6: User B calling PATCH /applications/:id/stage returns 403/404 and leaves stage APPLIED untouched (and User A can advance its own)", async () => {
    const res = await agentB.patch(`/applications/${appAId}/stage`, {
      stage: ApplicationStage.OFFER,
    });
    expect([403, 404]).toContain(res.status);

    const applicationRow = await ctx.prisma.application.findUnique({
      where: { id: appAId },
    });
    expect(applicationRow?.stage).toBe(ApplicationStage.APPLIED);

    // Positive control on an independent fixture proves PATCH /applications/:id/stage persists OFFER
    const controlCand = await ctx.prisma.candidate.create({
      data: {
        organizationId: orgAId,
        firstName: "Stage",
        lastName: "Control",
        email: `stage-ctrl-${randomUUID().slice(0, 8)}@alpha-candidate.com`,
      },
    });
    const controlJob = await ctx.prisma.job.findFirstOrThrow({
      where: { organizationId: orgAId, deletedAt: null },
      select: { id: true },
    });
    const controlApp = await ctx.prisma.application.create({
      data: {
        organizationId: orgAId,
        candidateId: controlCand.id,
        jobId: controlJob.id,
        stage: ApplicationStage.INTERVIEW,
      },
    });
    const controlRes = await agentA.patch(
      `/applications/${controlApp.id}/stage`,
      {
        stage: ApplicationStage.OFFER,
      },
    );
    expect(controlRes.status).toBe(200);
    const updatedControl = await ctx.prisma.application.findUnique({
      where: { id: controlApp.id },
    });
    expect(updatedControl?.stage).toBe(ApplicationStage.OFFER);
  });

  it("Case 7: Legitimate User A accesses Candidate A, Application A, and streams real PDF downloads", async () => {
    const candRes = await agentA.get(`/candidates/${candAId}`);
    expect(candRes.status).toBe(200);
    const candBody = (await candRes.json()) as {
      id: string;
      firstName?: string;
      email?: string;
    };
    expect(candBody.id).toBe(candAId);
    expect(candBody.firstName).toBe("Charlie");
    expect(candBody.email).toBe("charlie@alpha-candidate.com");

    const appRes = await agentA.get(`/applications/${appAId}`);
    expect(appRes.status).toBe(200);
    const appBody = (await appRes.json()) as { id: string; stage?: string };
    expect(appBody.id).toBe(appAId);
    expect(appBody.stage).toBe(ApplicationStage.APPLIED);

    const portfolioRes = await agentA.get(
      `/candidates/${candAId}/documents/download?url=${encodeURIComponent(portfolioUrl)}&name=portfolio.pdf`,
    );
    expect(portfolioRes.status).toBe(200);
    expect(await portfolioRes.text()).toContain("Portfolio Content for Alpha");

    const cvRes = await agentA.get(
      `/applications/${appAId}/documents/download?url=${encodeURIComponent(cvUrl)}&name=cv.pdf`,
    );
    expect(cvRes.status).toBe(200);
    expect(await cvRes.text()).toContain("CV Content for Alpha");
  });

  it("Case 8: TenantGuard rejects spoofed organizationId query and body parameters with 403 Forbidden", async () => {
    const spoofedQueryCandidates = await agentB.get(
      `/candidates?organizationId=${orgAId}`,
    );
    expect(spoofedQueryCandidates.status).toBe(403);

    const spoofedQueryApps = await agentB.get(
      `/applications?organizationId=${orgAId}`,
    );
    expect(spoofedQueryApps.status).toBe(403);

    const spoofedBodyCreate = await agentB.post("/candidates", {
      organizationId: orgAId,
      firstName: "Spoof",
      lastName: "User",
      email: "spoof@beta.corp",
    });
    expect(spoofedBodyCreate.status).toBe(403);
  });
});
