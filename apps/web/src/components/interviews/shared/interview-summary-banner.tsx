"use client";

import { Briefcase, User } from "lucide-react";
import { cn } from "cn";
import { type ScheduledInterviewInfo } from "@/lib/interviews";
import { InterviewRoundBadge } from "./interview-round-badge";
import { InterviewFormatBadge } from "./interview-format-badge";
import { InterviewDateTime } from "./interview-date-time";

export interface InterviewSummaryBannerProps {
  interview: Pick<
    ScheduledInterviewInfo,
    | "scheduledAt"
    | "type"
    | "format"
    | "linkOrLocation"
    | "round"
    | "interviewer"
  >;
  candidateName?: string | null;
  candidateEmail?: string | null;
  jobTitle?: string | null;
  interactiveFormat?: boolean;
  variant?: "card" | "embedded";
  className?: string;
}

export function InterviewSummaryBanner({
  interview,
  candidateName,
  candidateEmail,
  jobTitle,
  interactiveFormat = false,
  variant = "card",
  className,
}: InterviewSummaryBannerProps) {
  return (
    <div
      className={cn(
        "text-xs space-y-2",
        variant === "card" &&
          "rounded-lg border border-border bg-muted/40 p-3 text-card-foreground",
        className,
      )}
    >
      {(candidateName || jobTitle) && (
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 space-y-0.5">
            {candidateName && (
              <div className="font-bold text-foreground truncate">
                {candidateName}
              </div>
            )}
            {candidateEmail && (
              <div className="text-[11px] text-muted-foreground truncate">
                {candidateEmail}
              </div>
            )}
            {jobTitle && (
              <div className="inline-flex items-center gap-1.5 font-medium text-muted-foreground min-w-0 max-w-full">
                <Briefcase
                  className="h-3.5 w-3.5 text-primary shrink-0"
                  aria-hidden="true"
                />
                <span className="truncate">{jobTitle}</span>
              </div>
            )}
          </div>
          <InterviewRoundBadge interview={interview} />
        </div>
      )}

      {!candidateName && !jobTitle && (
        <div>
          <InterviewRoundBadge interview={interview} />
        </div>
      )}

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <InterviewDateTime scheduledAt={interview.scheduledAt} />
        <InterviewFormatBadge
          interview={interview}
          interactive={interactiveFormat}
        />
        {interview.interviewer && (
          <span className="inline-flex items-center gap-1 text-muted-foreground min-w-0">
            <User className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate font-medium text-foreground">
              {interview.interviewer}
            </span>
          </span>
        )}
      </div>
    </div>
  );
}
