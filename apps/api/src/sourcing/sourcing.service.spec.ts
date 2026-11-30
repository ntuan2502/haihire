import { describe, expect, it, vi, beforeEach } from "vitest";
import { createMockPrismaService } from "../test/helpers/prisma-composer-mock";
import { SourcingService } from "./sourcing.service";
import { SourcingChannel, updateTrackingLinkSchema } from "@haihire/shared";

describe("SourcingService", () => {
  let service: SourcingService;
  const inMemoryLinks: Array<Record<string, unknown>> = [];
  const inMemoryClicks: Array<Record<string, unknown>> = [];
  const inMemoryJobs: Array<Record<string, unknown>> = [];
  const inMemoryApps: Array<Record<string, unknown>> = [];
  const inMemoryCandidates: Array<Record<string, unknown>> = [];

  let executeTxSpy: ReturnType<typeof vi.fn>;
  let mockRedis: ReturnType<typeof createMockRedis>;
  let mockPrisma: ReturnType<typeof createMockPrismaService>;

  const mockActivitiesService = {
    createActivity: vi.fn().mockResolvedValue({ id: "act-1" }),
  };

  function createMockRedis() {
    const store = new Map<string, { value: string; expiresAt: number }>();

    return {
      set: vi.fn(
        async (
          key: string,
          value: string,
          _px?: string,
          ttl?: number,
          nx?: string,
        ) => {
          const now = Date.now();
          const existing = store.get(key);
          if (existing && existing.expiresAt > now) {
            if (nx === "NX") {
              return null;
            }
          }
          const expiresAt = ttl ? now + ttl : Infinity;
          store.set(key, { value, expiresAt });
          return "OK";
        },
      ),
      eval: vi.fn(
        async (_script: string, _numkeys: number, key: string, arg: string) => {
          const now = Date.now();
          const existing = store.get(key);
          if (existing && existing.expiresAt > now && existing.value === arg) {
            store.delete(key);
            return 1;
          }
          return 0;
        },
      ),
      store,
    };
  }

  beforeEach(() => {
    inMemoryLinks.length = 0;
    inMemoryClicks.length = 0;
    inMemoryJobs.length = 0;
    inMemoryApps.length = 0;
    inMemoryCandidates.length = 0;

    mockRedis = createMockRedis();

    mockPrisma = createMockPrismaService({
      job: inMemoryJobs,
      candidate: inMemoryCandidates,
      application: inMemoryApps,
      trackingClick: inMemoryClicks,
      trackingLink: inMemoryLinks,
      user: [{ id: "user-1", name: "Recruiter Bob" }],
    });
    executeTxSpy = (mockPrisma as unknown as { executeTx: unknown })
      .executeTx as ReturnType<typeof vi.fn>;

    service = new SourcingService(
      mockPrisma as never,
      mockActivitiesService as never,
      mockRedis,
    );
  });

  it("should create a new tracking link with unique token", async () => {
    inMemoryJobs.push({
      id: "job-1",
      title: "Senior Developer",
      organizationId: "org-1",
    });

    const link = await service.createLink("org-1", "user-1", {
      name: "LinkedIn Hiring Campaign",
      source: SourcingChannel.LINKEDIN,
      jobId: "job-1",
      campaign: "spring-2026",
    });

    expect(link.name).toBe("LinkedIn Hiring Campaign");
    expect(link.source).toBe(SourcingChannel.LINKEDIN);
    expect(link.token).toMatch(/^lnk-[a-f0-9]{6}$/);
    expect(link.jobTitle).toBe("Senior Developer");
    expect(inMemoryLinks).toHaveLength(1);
  });

  it("should record public clicks and increment click count in transaction", async () => {
    inMemoryLinks.push({
      id: "link-1",
      token: "lnk-test1",
      source: SourcingChannel.LINKEDIN,
      clicksCount: 2,
      isActive: true,
      deletedAt: null,
    });

    const res = await service.recordClick(
      "lnk-test1",
      "https://www.linkedin.com/feed",
      "127.0.0.1",
      "Mozilla/5.0",
    );

    expect(res.success).toBe(true);
    expect(executeTxSpy).toHaveBeenCalledTimes(1);
    expect(inMemoryLinks[0].clicksCount).toBe(3);
    expect(inMemoryClicks).toHaveLength(1);
    expect(inMemoryClicks[0].referrerDomain).toBe("linkedin.com");
  });

  it("should return paginated links with conversion rate", async () => {
    inMemoryJobs.push({
      id: "job-1",
      title: "Lead Architect",
      organizationId: "org-1",
    });
    inMemoryLinks.push({
      id: "link-1",
      organizationId: "org-1",
      name: "Indeed Link",
      token: "lnk-indeed",
      source: SourcingChannel.INDEED,
      jobId: "job-1",
      clicksCount: 10,
      isActive: true,
      deletedAt: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    inMemoryCandidates.push({
      id: "cand-1",
      organizationId: "org-1",
      deletedAt: null,
    });
    inMemoryApps.push({
      id: "app-1",
      organizationId: "org-1",
      trackingLinkId: "link-1",
      jobId: "job-1",
      candidateId: "cand-1",
    });

    const result = await service.getLinks("org-1", { page: 1, limit: 10 });
    expect(result.total).toBe(1);
    expect(result.data[0].applicationsCount).toBe(1);
    expect(result.data[0].clicksCount).toBe(10);
    expect(result.data[0].conversionRate).toBe(10); // 1 / 10 = 10%
  });

  it("should calculate correct sourcing overview stats and funnel", async () => {
    inMemoryJobs.push({
      id: "job-1",
      title: "Product Designer",
      organizationId: "org-1",
    });
    inMemoryLinks.push({
      id: "link-1",
      organizationId: "org-1",
      name: "Handshake Interns",
      token: "lnk-handshake",
      source: SourcingChannel.HANDSHAKE,
      jobId: "job-1",
      clicksCount: 50,
      isActive: true,
      deletedAt: null,
    });
    inMemoryCandidates.push(
      { id: "cand-1", organizationId: "org-1", deletedAt: null },
      { id: "cand-2", organizationId: "org-1", deletedAt: null },
      { id: "cand-3", organizationId: "org-1", deletedAt: null },
    );
    inMemoryApps.push(
      {
        id: "app-1",
        organizationId: "org-1",
        jobId: "job-1",
        candidateId: "cand-1",
        stage: "APPLIED",
        sourceChannel: SourcingChannel.HANDSHAKE,
        trackingLinkId: "link-1",
        createdAt: new Date().toISOString(),
      },
      {
        id: "app-2",
        organizationId: "org-1",
        jobId: "job-1",
        candidateId: "cand-2",
        stage: "HIRED",
        sourceChannel: SourcingChannel.LINKEDIN,
        referrerDomain: "linkedin.com",
        createdAt: new Date().toISOString(),
      },
      {
        id: "app-3",
        organizationId: "org-1",
        jobId: "job-1",
        candidateId: "cand-3",
        stage: "APPLIED",
        sourceChannel: SourcingChannel.DIRECT,
        createdAt: new Date().toISOString(),
      },
    );

    const stats = await service.getStats("org-1", "30d");

    expect(stats.totalApplications).toBe(3);
    expect(stats.trackedCount).toBe(2); // app-1 and app-2
    expect(stats.untrackedCount).toBe(1); // app-3
    expect(stats.attributionRate).toBe(67); // 2/3 = 67%
    expect(stats.activeLinksCount).toBe(1);

    // Channel breakdown
    const handshakeBreakdown = stats.channelBreakdown.find(
      (c) => c.channel === SourcingChannel.HANDSHAKE,
    );
    expect(handshakeBreakdown?.count).toBe(1);

    // Conversion by source
    const linkedinFunnel = stats.conversionBySource.find(
      (f) => f.source === SourcingChannel.LINKEDIN,
    );
    expect(linkedinFunnel?.hired).toBe(1);
    expect(linkedinFunnel?.hireRate).toBe(100);
  });

  it("should strictly scope getStats to current organization and never leak other tenant data", async () => {
    // Org-1 resources
    inMemoryJobs.push({
      id: "job-org1",
      title: "Dev Org 1",
      organizationId: "org-1",
    });
    inMemoryCandidates.push({
      id: "cand-org1",
      name: "Alice",
      email: "alice@org1.com",
      organizationId: "org-1",
    });
    inMemoryApps.push({
      id: "app-org1",
      organizationId: "org-1",
      jobId: "job-org1",
      candidateId: "cand-org1",
      stage: "APPLIED",
      sourceChannel: SourcingChannel.LINKEDIN,
      createdAt: new Date().toISOString(),
    });

    // Org-2 resources (other tenant)
    inMemoryJobs.push({
      id: "job-org2",
      title: "Dev Org 2",
      organizationId: "org-2",
    });
    inMemoryCandidates.push({
      id: "cand-org2",
      name: "Bob",
      email: "bob@org2.com",
      organizationId: "org-2",
    });
    inMemoryApps.push({
      id: "app-org2",
      organizationId: "org-2",
      jobId: "job-org2",
      candidateId: "cand-org2",
      stage: "APPLIED",
      sourceChannel: SourcingChannel.INDEED,
      createdAt: new Date().toISOString(),
    });

    const statsOrg1 = await service.getStats("org-1", "all");

    // Only org-1's applications should be included
    expect(statsOrg1.totalApplications).toBe(1);
    expect(statsOrg1.channelBreakdown).toHaveLength(1);
    expect(statsOrg1.channelBreakdown[0].channel).toBe(
      SourcingChannel.LINKEDIN,
    );

    // Org-2 data must not appear
    const org2Source = statsOrg1.channelBreakdown.find(
      (c) => c.channel === SourcingChannel.INDEED,
    );
    expect(org2Source).toBeUndefined();
  });

  it("recordClick handles concurrent calls without lost updates", async () => {
    inMemoryLinks.push({
      id: "link-concurrent",
      token: "lnk-conc1",
      source: SourcingChannel.LINKEDIN,
      clicksCount: 0,
      isActive: true,
      deletedAt: null,
    });

    // Simulate async I/O delay in transaction to test concurrent race condition resilience
    executeTxSpy.mockImplementation(
      async (fn: (tx: unknown) => Promise<unknown>) => {
        await new Promise((resolve) => setTimeout(resolve, 2));
        return fn(mockPrisma);
      },
    );

    // Fire 10 concurrent click events with the same token
    const clickPromises = Array.from({ length: 10 }, (_, i) =>
      service.recordClick(
        "lnk-conc1",
        "https://linkedin.com",
        `10.0.0.${i + 1}`,
        `TestAgent-${i}`,
      ),
    );

    const results = await Promise.all(clickPromises);

    expect(results.every((r) => r.success)).toBe(true);
    expect(inMemoryLinks[0].clicksCount).toBe(10);
    expect(inMemoryClicks).toHaveLength(10);
    expect(executeTxSpy).toHaveBeenCalledTimes(10);
  });

  it("recordClick acquires distributed lock, increments counter, and releases lock", async () => {
    inMemoryLinks.push({
      id: "link-single",
      token: "lnk-single",
      source: SourcingChannel.LINKEDIN,
      clicksCount: 0,
      isActive: true,
      deletedAt: null,
    });

    const result = await service.recordClick(
      "lnk-single",
      "https://google.com",
      "127.0.0.1",
      "Browser",
    );

    expect(result.success).toBe(true);
    expect(mockRedis.set).toHaveBeenCalledWith(
      "click:lock:lnk-single",
      expect.any(String),
      "PX",
      5000,
      "NX",
    );
    expect(mockRedis.eval).toHaveBeenCalledWith(
      expect.stringContaining('redis.call("get", KEYS[1]) == ARGV[1]'),
      1,
      "click:lock:lnk-single",
      expect.any(String),
    );
    expect(mockRedis.store.has("click:lock:lnk-single")).toBe(false);
    expect(inMemoryLinks[0].clicksCount).toBe(1);
  });

  it("recordClick retries and eventually acquires lock when initially held by another process", async () => {
    inMemoryLinks.push({
      id: "link-retry",
      token: "lnk-retry",
      source: SourcingChannel.LINKEDIN,
      clicksCount: 0,
      isActive: true,
      deletedAt: null,
    });

    // Reject the first acquisition independently of scheduler timing.
    mockRedis.set.mockResolvedValueOnce(null);

    const result = await service.recordClick(
      "lnk-retry",
      "https://linkedin.com",
      "127.0.0.1",
      "Browser",
      { retryIntervalMs: 1, maxWaitMs: 1000 },
    );

    expect(result.success).toBe(true);
    expect(mockRedis.set).toHaveBeenCalledTimes(2);
    expect(inMemoryLinks[0].clicksCount).toBe(1);
    expect(mockRedis.store.has("click:lock:lnk-retry")).toBe(false);
  });

  it("recordClick proceeds without lock when wait time exceeds maxWaitMs timeout", async () => {
    inMemoryLinks.push({
      id: "link-timeout",
      token: "lnk-timeout",
      source: SourcingChannel.LINKEDIN,
      clicksCount: 0,
      isActive: true,
      deletedAt: null,
    });

    // Lock permanently held
    mockRedis.store.set("click:lock:lnk-timeout", {
      value: "permanent-lock",
      expiresAt: Date.now() + 100000,
    });

    const result = await service.recordClick(
      "lnk-timeout",
      "https://linkedin.com",
      "127.0.0.1",
      "Browser",
      { maxWaitMs: 30, retryIntervalMs: 10 },
    );

    // High-availability fallback: click is still recorded without blocking user
    expect(result.success).toBe(true);
    expect(inMemoryLinks[0].clicksCount).toBe(1);
  });

  it("recordClick releases distributed lock even when transaction throws error", async () => {
    inMemoryLinks.push({
      id: "link-fail",
      token: "lnk-fail",
      source: SourcingChannel.LINKEDIN,
      clicksCount: 10,
      isActive: true,
      deletedAt: null,
    });

    executeTxSpy.mockImplementationOnce(async () => {
      throw new Error("DB Connection Error during transaction");
    });

    await expect(
      service.recordClick(
        "lnk-fail",
        "https://linkedin.com",
        "127.0.0.1",
        "TestAgent",
      ),
    ).rejects.toThrow("DB Connection Error during transaction");

    // Lock must be cleanly released despite exception
    expect(mockRedis.eval).toHaveBeenCalledWith(
      expect.stringContaining('redis.call("get", KEYS[1]) == ARGV[1]'),
      1,
      "click:lock:lnk-fail",
      expect.any(String),
    );
    expect(mockRedis.store.has("click:lock:lnk-fail")).toBe(false);
    expect(inMemoryLinks[0].clicksCount).toBe(10);
    expect(inMemoryClicks).toHaveLength(0);
  });

  it("serializes concurrent calls across multiple simulated instances sharing Redis", async () => {
    inMemoryLinks.push({
      id: "link-multi-instance",
      token: "lnk-multi",
      source: SourcingChannel.LINKEDIN,
      clicksCount: 0,
      isActive: true,
      deletedAt: null,
    });

    const sharedRedis = createMockRedis();
    const instance1 = new SourcingService(
      mockPrisma as never,
      mockActivitiesService as never,
      sharedRedis,
    );
    const instance2 = new SourcingService(
      mockPrisma as never,
      mockActivitiesService as never,
      sharedRedis,
    );

    // Simulate async transaction I/O delay
    executeTxSpy.mockImplementation(
      async (fn: (tx: unknown) => Promise<unknown>) => {
        await new Promise((resolve) => setTimeout(resolve, 2));
        return fn(mockPrisma);
      },
    );

    // 50 calls from instance 1 + 50 calls from instance 2 concurrently (100 total)
    const promises = [
      ...Array.from({ length: 50 }, (_, i) =>
        instance1.recordClick(
          "lnk-multi",
          "https://linkedin.com",
          `10.0.1.${i + 1}`,
          `Node1-Agent-${i}`,
          {
            maxWaitMs: 15000,
            retryIntervalMs: 10,
          },
        ),
      ),
      ...Array.from({ length: 50 }, (_, i) =>
        instance2.recordClick(
          "lnk-multi",
          "https://linkedin.com",
          `10.0.2.${i + 1}`,
          `Node2-Agent-${i}`,
          {
            maxWaitMs: 15000,
            retryIntervalMs: 10,
          },
        ),
      ),
    ];

    const results = await Promise.all(promises);

    expect(results.every((r) => r.success)).toBe(true);
    expect(inMemoryLinks[0].clicksCount).toBe(100);
    expect(inMemoryClicks).toHaveLength(100);
    expect(executeTxSpy).toHaveBeenCalledTimes(100);
  }, 20000);

  it("should reject getAttributionLog for a jobId belonging to another organization", async () => {
    inMemoryJobs.push({
      id: "job-org2",
      title: "Other Org Job",
      organizationId: "org-2",
    });

    await expect(
      service.getAttributionLog("org-1", { jobId: "job-org2" }),
    ).rejects.toThrow("Access denied to this job's attribution log");
  });

  it("should reject updateLink when dto.jobId belongs to another organization", async () => {
    inMemoryJobs.push({
      id: "job-org2",
      title: "Other Org Job",
      organizationId: "org-2",
    });
    inMemoryLinks.push({
      id: "link-org1",
      organizationId: "org-1",
      name: "Org 1 Link",
      token: "lnk-org1",
      source: SourcingChannel.LINKEDIN,
      clicksCount: 0,
      isActive: true,
      deletedAt: null,
    });

    await expect(
      service.updateLink("org-1", "link-org1", { jobId: "job-org2" }),
    ).rejects.toThrow("Job not found");
  });

  it("BUG-06: updateTrackingLinkSchema accepts nullable customSource and cleared UTM fields", () => {
    const parsed = updateTrackingLinkSchema.safeParse({
      name: "LinkedIn Post",
      source: SourcingChannel.LINKEDIN,
      customSource: null,
      jobId: null,
      utmSource: null,
      utmMedium: null,
      utmCampaign: null,
      utmTerm: null,
      utmContent: null,
    });
    expect(parsed.success).toBe(true);
  });

  it("BUG-07: getStats and getAttributionLog exclude soft-deleted candidates", async () => {
    inMemoryJobs.push({
      id: "job-sd-1",
      title: "Backend Role",
      organizationId: "org-1",
      deletedAt: null,
    });
    inMemoryCandidates.push(
      {
        id: "cand-active-1",
        firstName: "Active",
        lastName: "Applicant",
        email: "active@org1.com",
        organizationId: "org-1",
        deletedAt: null,
      },
      {
        id: "cand-deleted-1",
        firstName: "Ghost",
        lastName: "Deleted",
        email: "ghost@org1.com",
        organizationId: "org-1",
        deletedAt: new Date(),
      },
    );
    inMemoryApps.push(
      {
        id: "app-active-1",
        organizationId: "org-1",
        jobId: "job-sd-1",
        candidateId: "cand-active-1",
        stage: "APPLIED",
        sourceChannel: SourcingChannel.LINKEDIN,
        createdAt: new Date().toISOString(),
      },
      {
        id: "app-deleted-1",
        organizationId: "org-1",
        jobId: "job-sd-1",
        candidateId: "cand-deleted-1",
        stage: "APPLIED",
        sourceChannel: SourcingChannel.INDEED,
        createdAt: new Date().toISOString(),
      },
    );

    const stats = await service.getStats("org-1", "all");
    expect(stats.totalApplications).toBe(1);
    expect(stats.recentAttributed).toHaveLength(1);
    expect(stats.recentAttributed[0]?.candidateId).toBe("cand-active-1");

    const log = await service.getAttributionLog("org-1", {});
    expect(log.data).toHaveLength(1);
    expect(log.data[0]?.candidateId).toBe("cand-active-1");
  });

  it("caps getLinks & getAttributionLog limits at 100 and skips click increments on inactive links (M-06 / M-09)", async () => {
    const linksPage = await service.getLinks("org-1", { limit: 500 });
    expect(linksPage.limit).toBe(100);

    const logPage = await service.getAttributionLog("org-1", { limit: 999 });
    expect(logPage.limit).toBe(100);

    inMemoryLinks.push({
      id: "link-inactive",
      organizationId: "org-1",
      name: "Paused",
      source: SourcingChannel.DIRECT,
      token: "tok-paused",
      isActive: false,
      clicksCount: 5,
      deletedAt: null,
    });
    const res = await service.recordClick("tok-paused");
    expect(res.success).toBe(false);
    expect(
      inMemoryLinks.find((l) => l.id === "link-inactive")?.clicksCount,
    ).toBe(5);
  });
});
