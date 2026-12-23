import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resolvePublicSiteUrl } from "@/lib/site-url";
import robots, { dynamic as robotsDynamic } from "./robots";
import sitemap from "./sitemap";

describe("Careers SEO routes (robots.ts & sitemap.ts)", () => {
  const originalFrontendUrl = process.env.FRONTEND_URL;
  const originalInternalApiUrl = process.env.INTERNAL_API_URL;
  const originalGatewayPort = process.env.GATEWAY_PORT;

  beforeEach(() => {
    vi.restoreAllMocks();
    process.env.FRONTEND_URL = "https://ats.haihire.vn";
    process.env.INTERNAL_API_URL = "http://api:3001";
    vi.stubGlobal("fetch", vi.fn());
  });

  afterEach(() => {
    process.env.FRONTEND_URL = originalFrontendUrl;
    process.env.INTERNAL_API_URL = originalInternalApiUrl;
    process.env.GATEWAY_PORT = originalGatewayPort;
    vi.unstubAllGlobals();
  });

  it("resolves canonical public site URL from comma-separated FRONTEND_URL or port fallback", () => {
    expect(
      resolvePublicSiteUrl({
        FRONTEND_URL: "https://ats.example.com/, https://alt.example.com",
      }),
    ).toBe("https://ats.example.com");
    expect(
      resolvePublicSiteUrl({ FRONTEND_URL: "", GATEWAY_PORT: "8080" }),
    ).toBe("http://localhost:8080");
  });

  it("generates robots.txt dynamically allowing public pages and disallowing private workspace routes", () => {
    expect(robotsDynamic).toBe("force-dynamic");
    const result = robots();
    expect(result.sitemap).toBe("https://ats.haihire.vn/sitemap.xml");
    const firstRule = Array.isArray(result.rules)
      ? result.rules[0]
      : result.rules;
    expect(firstRule.allow).toContain("/careers");
    expect(firstRule.disallow).toEqual(
      expect.arrayContaining([
        "/dashboard",
        "/settings",
        "/account",
        "/auth",
        "/api",
      ]),
    );
  });

  it("builds sitemap entries from paginated published public jobs with deduplicated org URLs", async () => {
    const fetchMock = vi
      .mocked(fetch)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          data: [
            {
              id: "12345678-aaaa-bbbb-cccc-000000000001",
              title: "Senior Backend Engineer",
              status: "PUBLISHED",
              updatedAt: "2026-12-20T00:00:00.000Z",
              organization: { slug: "acme-corp" },
            },
            {
              id: "87654321-aaaa-bbbb-cccc-000000000002",
              title: "Draft Ignored",
              status: "DRAFT",
              updatedAt: "2026-12-21T00:00:00.000Z",
              organization: { slug: "acme-corp" },
            },
          ],
          totalPages: 2,
        }),
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          data: [
            {
              id: "abcdef12-aaaa-bbbb-cccc-000000000003",
              title: "Product Designer",
              status: "PUBLISHED",
              updatedAt: "2026-12-22T00:00:00.000Z",
              organization: { slug: "acme-corp" },
            },
          ],
          totalPages: 2,
        }),
      } as Response);

    const entries = await sitemap();
    expect(fetchMock).toHaveBeenCalledTimes(2);

    const urls = entries.map((e) => e.url);
    expect(urls).toContain("https://ats.haihire.vn/");
    expect(urls).toContain("https://ats.haihire.vn/careers");
    expect(
      urls.filter((u) => u === "https://ats.haihire.vn/careers/acme-corp"),
    ).toHaveLength(1);
    expect(urls).toContain(
      "https://ats.haihire.vn/careers/acme-corp/senior-backend-engineer-12345678",
    );
    expect(urls).toContain(
      "https://ats.haihire.vn/careers/acme-corp/product-designer-abcdef12",
    );
    expect(urls.some((u) => u.includes("draft-ignored"))).toBe(false);
  });

  it("falls back gracefully to static public routes when API fails", async () => {
    vi.mocked(fetch).mockRejectedValueOnce(new Error("API unavailable"));

    const entries = await sitemap();
    expect(entries.map((e) => e.url)).toEqual([
      "https://ats.haihire.vn/",
      "https://ats.haihire.vn/careers",
      "https://ats.haihire.vn/roadmap",
      "https://ats.haihire.vn/privacy",
      "https://ats.haihire.vn/terms",
    ]);
  });
});
