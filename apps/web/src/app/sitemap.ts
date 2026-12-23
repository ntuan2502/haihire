import type { MetadataRoute } from "next";
import { buildCareerJobSlug } from "@haihire/shared";
import { getApiBaseUrl } from "@/lib/api";
import { resolvePublicSiteUrl } from "@/lib/site-url";

export const dynamic = "force-dynamic";

interface PublicJobSitemapRecord {
  id: string;
  title?: string | null;
  status?: string | null;
  updatedAt?: string | Date | null;
  createdAt?: string | Date | null;
  organization?: {
    slug?: string | null;
  } | null;
}

const MAX_SITEMAP_PAGES = 20;
const PAGE_LIMIT = 100;

function toValidDate(value?: string | Date | null): Date | undefined {
  if (!value) return undefined;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

async function fetchPublishedJobsForSitemap(): Promise<
  PublicJobSitemapRecord[]
> {
  const apiBase = getApiBaseUrl().replace(/\/+$/, "");
  const allJobs: PublicJobSitemapRecord[] = [];

  try {
    for (let page = 1; page <= MAX_SITEMAP_PAGES; page++) {
      const res = await fetch(
        `${apiBase}/jobs/public?page=${page}&limit=${PAGE_LIMIT}`,
        {
          cache: "no-store",
          signal: AbortSignal.timeout(3000),
        },
      );
      if (!res.ok) {
        break;
      }
      const data = (await res.json()) as
        | PublicJobSitemapRecord[]
        | { data?: PublicJobSitemapRecord[]; totalPages?: number };
      const items = Array.isArray(data) ? data : data.data || [];
      allJobs.push(...items);
      const totalPages = Array.isArray(data) ? 1 : (data.totalPages ?? 1);
      if (page >= totalPages || items.length === 0) {
        break;
      }
    }
  } catch {
    // Graceful fallback: return static public routes + already collected pages
  }

  return allJobs;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = resolvePublicSiteUrl();
  const staticRoutes: MetadataRoute.Sitemap = [
    {
      url: `${siteUrl}/`,
      changeFrequency: "weekly",
      priority: 1,
    },
    {
      url: `${siteUrl}/careers`,
      changeFrequency: "daily",
      priority: 0.9,
    },
    {
      url: `${siteUrl}/roadmap`,
      changeFrequency: "monthly",
      priority: 0.5,
    },
    {
      url: `${siteUrl}/privacy`,
      changeFrequency: "yearly",
      priority: 0.3,
    },
    {
      url: `${siteUrl}/terms`,
      changeFrequency: "yearly",
      priority: 0.3,
    },
  ];

  const jobs = await fetchPublishedJobsForSitemap();
  const orgLastModified = new Map<string, Date | undefined>();
  const jobEntries: MetadataRoute.Sitemap = [];

  for (const job of jobs) {
    if (job.status && job.status !== "PUBLISHED") {
      continue;
    }
    const orgSlug = job.organization?.slug?.trim();
    if (!orgSlug || !job.id) {
      continue;
    }

    const lastModified =
      toValidDate(job.updatedAt) ?? toValidDate(job.createdAt);
    const prevOrgDate = orgLastModified.get(orgSlug);
    if (
      !orgLastModified.has(orgSlug) ||
      (lastModified && (!prevOrgDate || lastModified > prevOrgDate))
    ) {
      orgLastModified.set(orgSlug, lastModified);
    }

    const jobSlug = buildCareerJobSlug({ id: job.id, title: job.title });
    jobEntries.push({
      url: `${siteUrl}/careers/${encodeURIComponent(orgSlug)}/${encodeURIComponent(jobSlug)}`,
      ...(lastModified ? { lastModified } : {}),
      changeFrequency: "daily",
      priority: 0.7,
    });
  }

  const orgEntries: MetadataRoute.Sitemap = Array.from(
    orgLastModified.entries(),
  ).map(([orgSlug, lastModified]) => ({
    url: `${siteUrl}/careers/${encodeURIComponent(orgSlug)}`,
    ...(lastModified ? { lastModified } : {}),
    changeFrequency: "daily",
    priority: 0.8,
  }));

  return [...staticRoutes, ...orgEntries, ...jobEntries];
}
