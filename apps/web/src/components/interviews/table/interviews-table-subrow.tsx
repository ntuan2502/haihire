"use client";

import { History } from "lucide-react";
import { type ScheduledInterviewInfo } from "@/lib/interviews";
import { InterviewHistoryCard } from "@/components/interviews/shared";
import { useI18n } from "@/i18n";

interface InterviewsTableSubrowProps {
  previousInterviews: ScheduledInterviewInfo[];
  visibleColumnCount: number;
}

export function InterviewsTableSubrow({
  previousInterviews,
  visibleColumnCount,
}: InterviewsTableSubrowProps) {
  const { t } = useI18n();

  return (
    <tr className="bg-muted/40 border-t border-border">
      <td colSpan={visibleColumnCount} className="px-6 py-3.5">
        <div className="space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-bold text-foreground">
            <History className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            <span>
              {t("interviews.previousRoundsCount", {
                count: previousInterviews.length,
              })}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {previousInterviews.map((prev, pIdx) => (
              <InterviewHistoryCard
                key={prev.id || `${prev.scheduledAt}-${pIdx}`}
                interview={prev}
              />
            ))}
          </div>
        </div>
      </td>
    </tr>
  );
}
