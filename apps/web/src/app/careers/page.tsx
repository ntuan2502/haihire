import type { Metadata } from "next";
import { CareersDirectoryClient } from "@/components/careers/careers-directory-client";
import { getApiBaseUrl } from "@/lib/api/client";
import type { Job } from "@/types";

export const dynamic = "force-dynamic";

const getApiBase = () => getApiBaseUrl().replace(/\/+$/, "");

async function fetchPublicJobs(): Promise<Job[]> {
  try {
    const allJobs: Job[] = [];
    let page = 1;
    while (page <= 100) {
      const res = await fetch(
        `${getApiBase()}/jobs/public?page=${page}&limit=100`,
        { cache: "no-store" },
      );
      if (!res.ok) break;
      const data = await res.json();
      const items: Job[] = Array.isArray(data) ? data : data.data || [];
      allJobs.push(...items);
      const totalPages = Array.isArray(data) ? 1 : (data.totalPages ?? 1);
      if (page >= totalPages || items.length === 0) break;
      page += 1;
    }
    return allJobs;
  } catch {
    return [];
  }
}

export const metadata: Metadata = {
  title: "Career Opportunities | HaiHire ATS",
  description:
    "Browse open roles across verified companies powered by HaiHire.",
};

export default async function CareersDirectoryPage() {
  const jobs = await fetchPublicJobs();

  return <CareersDirectoryClient initialJobs={jobs} />;
}
