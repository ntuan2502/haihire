import { describe, expect, it, beforeEach, vi } from "vitest";
import {
  APP_ERROR_CODES,
  AUDIT_ACTIONS,
  AUDIT_RESOURCES,
  SourcingChannel,
  resolveChannelFromDomain,
} from "@haihire/shared";
import { SourcingLinksService, parseDomain } from "./sourcing-links.service";
import {
  createMockTable,
  createMockPrismaService,
  type MockTable,
} from "../../test/helpers/prisma-composer-mock";
import type { PrismaService } from "../../prisma/prisma.service";

describe("SourcingLinksService", () => {
  let service: SourcingLinksService;

  let trackingLinkTable: MockTable<Record<string, unknown>>;
  let jobTable: MockTable<Record<string, unknown>>;
  let applicationTable: MockTable<Record<string, unknown>>;

  let mockPrisma: PrismaService;

  beforeEach(() => {
    trackingLinkTable = createMockTable([
      {
        id: "link-1",
        organizationId: "org-1",
        name: "LinkedIn Hiring Campaign",
        token: "tok-linkedin-1",
        source: SourcingChannel.LINKEDIN,
        customSource: null,
        jobId: "job-1",
        campaign: "q4-growth",
        medium: "social",
        utmSource: "linkedin",
        utmMedium: "social",
        utmCampaign: "q4-growth",
        clicksCount: 15,
        isActive: true,
        deletedAt: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      {
        id: "link-2",
        organizationId: "org-1",
        name: "Indeed Sponsored Ads",
        token: "tok-indeed-2",
        source: SourcingChannel.INDEED,
        customSource: "sponsored",
        jobId: "job-2",
        campaign: "tech-talent",
        medium: "cpc",
        utmSource: "indeed",
        utmMedium: "cpc",
        utmCampaign: "tech-talent",
        clicksCount: 30,
        isActive: false,
        deletedAt: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      {
        id: "link-deleted",
        organizationId: "org-1",
        name: "Deleted Link",
        token: "tok-deleted",
        source: SourcingChannel.OTHER,
        clicksCount: 5,
        isActive: false,
        deletedAt: new Date().toISOString(),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      {
        id: "link-diff-org",
        organizationId: "org-other",
        name: "Other Org Link",
        token: "tok-other-org",
        source: SourcingChannel.REFERRAL,
        clicksCount: 10,
        isActive: true,
        deletedAt: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ]);

    jobTable = createMockTable([
      {
        id: "job-1",
        title: "Frontend Engineer",
        organizationId: "org-1",
      },
      {
        id: "job-2",
        title: "Backend Engineer",
        organizationId: "org-1",
      },
    ]);

    const candidateTable = createMockTable([
      {
        id: "cand-1",
        organizationId: "org-1",
        email: "cand1@example.com",
      },
    ]);

    applicationTable = createMockTable([
      {
        id: "app-1",
        organizationId: "org-1",
        jobId: "job-1",
        candidateId: "cand-1",
        trackingLinkId: "link-1",
      },
      {
        id: "app-2",
        organizationId: "org-1",
        jobId: "job-1",
        candidateId: "cand-1",
        trackingLinkId: "link-1",
      },
    ]);

    mockPrisma = createMockPrismaService({
      trackingLink: trackingLinkTable,
      job: jobTable,
      candidate: candidateTable,
      application: applicationTable,
    });

    service = new SourcingLinksService(mockPrisma);
  });

  describe("Utility: parseDomain", () => {
    it("parses valid URLs and extracts normalized hostname without www", () => {
      expect(parseDomain("https://www.linkedin.com/jobs/view/123")).toBe(
        "linkedin.com",
      );
      expect(parseDomain("http://indeed.com")).toBe("indeed.com");
      expect(parseDomain("careers.google.com")).toBe("careers.google.com");
    });

    it("returns null on empty, null, or invalid URLs", () => {
      expect(parseDomain(null)).toBeNull();
      expect(parseDomain("")).toBeNull();
      expect(parseDomain("   ")).toBeNull();
    });

    it("resolves channel from domain correctly", () => {
      expect(resolveChannelFromDomain("linkedin.com")).toBe(
        SourcingChannel.LINKEDIN,
      );
      expect(resolveChannelFromDomain("indeed.com")).toBe(
        SourcingChannel.INDEED,
      );
      expect(resolveChannelFromDomain("google.com")).toBe(
        SourcingChannel.GOOGLE_JOBS,
      );
      expect(resolveChannelFromDomain("twitter.com")).toBe(
        SourcingChannel.TWITTER_X,
      );
      expect(resolveChannelFromDomain("x.com")).toBe(SourcingChannel.TWITTER_X);
      expect(resolveChannelFromDomain("customdomain.org")).toBe(
        SourcingChannel.OTHER,
      );
      expect(resolveChannelFromDomain(null)).toBe(SourcingChannel.DIRECT);
    });
  });

  describe("Group 1: updateLink", () => {
    it("updates link name and source successfully", async () => {
      await service.updateLink("org-1", "link-1", {
        name: "Updated LinkedIn Post",
        source: SourcingChannel.TWITTER_X,
      });

      const updated = trackingLinkTable.store.find((l) => l.id === "link-1");
      expect(updated?.name).toBe("Updated LinkedIn Post");
      expect(updated?.source).toBe(SourcingChannel.TWITTER_X);
    });

    it("updates full UTM parameters", async () => {
      await service.updateLink("org-1", "link-1", {
        utmSource: "twitter",
        utmMedium: "cpc",
        utmCampaign: "fall-hiring",
        utmTerm: "react",
        utmContent: "banner-ad",
      });

      const updated = trackingLinkTable.store.find((l) => l.id === "link-1");
      expect(updated?.utmSource).toBe("twitter");
      expect(updated?.utmMedium).toBe("cpc");
      expect(updated?.utmCampaign).toBe("fall-hiring");
      expect(updated?.utmTerm).toBe("react");
      expect(updated?.utmContent).toBe("banner-ad");
    });

    it("toggles isActive status", async () => {
      await service.updateLink("org-1", "link-1", {
        isActive: false,
      });

      const updated = trackingLinkTable.store.find((l) => l.id === "link-1");
      expect(updated?.isActive).toBe(false);
    });

    it("throws AppNotFoundException when link does not exist", async () => {
      await expect(
        service.updateLink("org-1", "non-existent-link", { name: "New Name" }),
      ).rejects.toMatchObject({
        code: APP_ERROR_CODES.TRACKING_LINK_NOT_FOUND,
      });
    });

    it("throws AppNotFoundException when link is soft-deleted", async () => {
      await expect(
        service.updateLink("org-1", "link-deleted", { name: "Revive Attempt" }),
      ).rejects.toMatchObject({
        code: APP_ERROR_CODES.TRACKING_LINK_NOT_FOUND,
      });
    });

    it("throws AppForbiddenException on cross-tenant link update", async () => {
      await expect(
        service.updateLink("org-1", "link-diff-org", { name: "Steal Link" }),
      ).rejects.toMatchObject({
        code: APP_ERROR_CODES.FORBIDDEN_READ_ONLY,
      });
    });
  });

  describe("Group 2: deleteLink", () => {
    it("soft-deletes link while preserving its pre-deletion isActive flag", async () => {
      await service.deleteLink("org-1", "link-1");

      const link = trackingLinkTable.store.find((l) => l.id === "link-1");
      expect(link?.deletedAt).toBeDefined();
      expect(link?.isActive).toBe(true);
    });

    it("throws AppNotFoundException when link does not exist", async () => {
      await expect(
        service.deleteLink("org-1", "non-existent-link"),
      ).rejects.toMatchObject({
        code: APP_ERROR_CODES.TRACKING_LINK_NOT_FOUND,
      });
    });

    it("throws AppNotFoundException when link is already soft-deleted", async () => {
      await expect(
        service.deleteLink("org-1", "link-deleted"),
      ).rejects.toMatchObject({
        code: APP_ERROR_CODES.TRACKING_LINK_NOT_FOUND,
      });
    });

    it("throws AppForbiddenException on cross-tenant delete attempt", async () => {
      await expect(
        service.deleteLink("org-1", "link-diff-org"),
      ).rejects.toMatchObject({
        code: APP_ERROR_CODES.FORBIDDEN_READ_ONLY,
      });
    });
  });

  describe("Group 3: findLinkByToken", () => {
    it("finds tracking link by exact token match", async () => {
      const link = await service.findLinkByToken("tok-linkedin-1");
      expect(link).toBeDefined();
      expect(link?.id).toBe("link-1");
      expect(link?.name).toBe("LinkedIn Hiring Campaign");
    });

    it("returns null when token does not match any link", async () => {
      const link = await service.findLinkByToken("non-existent-token");
      expect(link).toBeNull();
    });

    it("returns null when token is empty string", async () => {
      const link = await service.findLinkByToken("");
      expect(link).toBeNull();
    });
  });

  describe("Group 4: getLinks Filters & Search", () => {
    it("filters tracking links by isActive status and jobId", async () => {
      const resActive = await service.getLinks("org-1", {
        isActive: true,
        jobId: "job-1",
      });
      expect(resActive.total).toBe(1);
      expect(resActive.data[0]?.id).toBe("link-1");
      expect(resActive.data[0]?.jobTitle).toBe("Frontend Engineer");
      expect(resActive.data[0]?.applicationsCount).toBe(2);

      const resInactive = await service.getLinks("org-1", { isActive: false });
      expect(resInactive.total).toBe(1);
      expect(resInactive.data[0]?.id).toBe("link-2");
    });

    it("searches tracking links by name, token, or campaign", async () => {
      const byName = await service.getLinks("org-1", { search: "hiring" });
      expect(byName.total).toBe(1);
      expect(byName.data[0]?.id).toBe("link-1");

      const byToken = await service.getLinks("org-1", { search: "tok-indeed" });
      expect(byToken.total).toBe(1);
      expect(byToken.data[0]?.id).toBe("link-2");

      const byCampaign = await service.getLinks("org-1", {
        search: "tech-talent",
      });
      expect(byCampaign.total).toBe(1);
      expect(byCampaign.data[0]?.id).toBe("link-2");
    });

    it("records event-envelope audit logs on link create, update diff, and delete", async () => {
      const mockAuditLog = {
        logOrg: vi.fn().mockResolvedValue({}),
      };
      const auditedService = new SourcingLinksService(
        mockPrisma,
        undefined,
        undefined,
        mockAuditLog as never,
      );

      const created = await auditedService.createLink("org-1", "user-1", {
        name: "Campus Fair 2026",
        source: SourcingChannel.CAREER_SITE,
        jobId: "job-1",
      });

      expect(mockAuditLog.logOrg).toHaveBeenCalledWith(
        "org-1",
        "user-1",
        AUDIT_ACTIONS.SOURCING_LINK_CREATED,
        AUDIT_RESOURCES.SOURCING_LINK,
        expect.objectContaining({
          source: SourcingChannel.CAREER_SITE,
          jobId: "job-1",
        }),
        undefined,
        expect.objectContaining({
          targetId: created.id,
          targetLabel: "Campus Fair 2026",
        }),
      );

      mockAuditLog.logOrg.mockClear();
      await auditedService.updateLink(
        "org-1",
        "link-1",
        { name: "LinkedIn Q1 Refresh", isActive: false },
        "user-2",
      );
      expect(mockAuditLog.logOrg).toHaveBeenCalledWith(
        "org-1",
        "user-2",
        AUDIT_ACTIONS.SOURCING_LINK_UPDATED,
        AUDIT_RESOURCES.SOURCING_LINK,
        expect.objectContaining({ source: SourcingChannel.LINKEDIN }),
        undefined,
        expect.objectContaining({
          targetId: "link-1",
          targetLabel: "LinkedIn Q1 Refresh",
          changes: expect.arrayContaining([
            {
              field: "name",
              before: "LinkedIn Hiring Campaign",
              after: "LinkedIn Q1 Refresh",
            },
            { field: "isActive", before: true, after: false },
          ]),
        }),
      );

      mockAuditLog.logOrg.mockClear();
      await auditedService.deleteLink("org-1", "link-2", "user-2");
      expect(mockAuditLog.logOrg).toHaveBeenCalledWith(
        "org-1",
        "user-2",
        AUDIT_ACTIONS.SOURCING_LINK_DELETED,
        AUDIT_RESOURCES.SOURCING_LINK,
        expect.objectContaining({ token: "tok-indeed-2" }),
        undefined,
        expect.objectContaining({
          targetId: "link-2",
          targetLabel: "Indeed Sponsored Ads",
        }),
      );
    });
  });
});
