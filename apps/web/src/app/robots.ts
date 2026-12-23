import type { MetadataRoute } from "next";
import { resolvePublicSiteUrl } from "@/lib/site-url";

export const dynamic = "force-dynamic";

export default function robots(): MetadataRoute.Robots {
  const siteUrl = resolvePublicSiteUrl();

  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/careers", "/roadmap", "/privacy", "/terms"],
        disallow: [
          "/dashboard",
          "/jobs",
          "/candidates",
          "/applications",
          "/interviews",
          "/source-tracking",
          "/settings",
          "/account",
          "/notifications",
          "/auth",
          "/api",
        ],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
