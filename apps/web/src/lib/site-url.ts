/**
 * Resolves the canonical public origin URL for SEO artifacts (`sitemap.xml`, `robots.txt`)
 * using existing `FRONTEND_URL`, `GATEWAY_PORT`, and `FRONTEND_PORT` environment variables.
 */
export function resolvePublicSiteUrl(
  envMap: Record<string, string | undefined> = process.env,
): string {
  const rawFrontendUrl = envMap.FRONTEND_URL?.trim();
  if (rawFrontendUrl) {
    const candidates = rawFrontendUrl
      .split(",")
      .map((entry) => entry.trim())
      .filter(Boolean);
    for (const candidate of candidates) {
      try {
        const parsed = new URL(candidate);
        if (parsed.protocol === "https:" || parsed.protocol === "http:") {
          return parsed.origin;
        }
      } catch {
        // Ignore malformed entry and check next candidate
      }
    }
  }

  const port = envMap.GATEWAY_PORT || envMap.FRONTEND_PORT || "3000";
  return `http://localhost:${port}`;
}
