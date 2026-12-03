"use client";

import { RichTextContent } from "@/components/shared/rich-text-content";
import { useI18n } from "@/i18n";

interface JobDetailsContentProps {
  job: { description?: string | null };
  emptyFallback?: string;
}

export function JobDetailsContent({
  job,
  emptyFallback,
}: JobDetailsContentProps) {
  const { t } = useI18n();

  return (
    <section className="p-5 @sm:p-8 rounded-xl bg-card text-card-foreground border border-border space-y-5">
      <h2 className="text-base font-semibold text-foreground pb-3 border-b border-border/70">
        {t("careers.jobDescription")}
      </h2>
      <RichTextContent
        content={job.description ?? ""}
        emptyFallback={emptyFallback}
      />
    </section>
  );
}
