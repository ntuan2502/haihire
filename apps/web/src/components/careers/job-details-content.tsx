"use client";

import { RichTextContent } from "@/components/shared/rich-text-content";
import { useI18n } from "@/i18n";
import type { Job } from "@/types";

interface JobDetailsContentProps {
  job: Job;
}

export function JobDetailsContent({ job }: JobDetailsContentProps) {
  const { t } = useI18n();

  return (
    <section className="p-6 sm:p-8 rounded-xl bg-card text-card-foreground border border-border space-y-5">
      <h2 className="text-base font-semibold text-foreground pb-3 border-b border-border/70">
        {t("careers.jobDescription")}
      </h2>
      <RichTextContent content={job.description} />
    </section>
  );
}
