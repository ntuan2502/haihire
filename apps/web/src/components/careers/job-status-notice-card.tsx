"use client";

import { Archive, ArrowRight, CalendarX2, FileSearch } from "lucide-react";
import { AppButton } from "@/components/shared";
import { cn } from "cn";

export type JobStatusNoticeVariant = "closed" | "expired" | "not_found";

export interface JobStatusNoticeAction {
  label: string;
  href: string;
}

export interface JobStatusNoticeCardProps {
  variant: JobStatusNoticeVariant;
  title: string;
  description: string;
  codeLabel?: string;
  headingLevel?: "h1" | "h2";
  primaryAction: JobStatusNoticeAction;
  secondaryAction?: JobStatusNoticeAction;
  testId?: string;
}

const STATUS_NOTICE_CONFIG: Record<
  JobStatusNoticeVariant,
  {
    Icon: typeof Archive;
    iconBoxClass: string;
  }
> = {
  closed: {
    Icon: Archive,
    iconBoxClass:
      "bg-amber-500/10 border-amber-500/20 text-amber-600 dark:text-amber-400",
  },
  expired: {
    Icon: CalendarX2,
    iconBoxClass:
      "bg-rose-500/10 border-rose-500/20 text-rose-600 dark:text-rose-400",
  },
  not_found: {
    Icon: FileSearch,
    iconBoxClass: "bg-muted border-border text-muted-foreground",
  },
};

export function JobStatusNoticeCard({
  variant,
  title,
  description,
  codeLabel,
  headingLevel = "h2",
  primaryAction,
  secondaryAction,
  testId,
}: JobStatusNoticeCardProps) {
  const { Icon, iconBoxClass } = STATUS_NOTICE_CONFIG[variant];
  const HeadingTag = headingLevel;

  return (
    <section
      data-testid={testId}
      className="rounded-xl bg-card text-card-foreground border border-border p-6 sm:p-8"
    >
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-6">
        <div className="flex items-start gap-4 flex-1 min-w-0">
          <div
            className={cn(
              "h-12 w-12 rounded-lg border flex items-center justify-center shrink-0",
              iconBoxClass,
            )}
          >
            <Icon className="h-6 w-6 stroke-[1.5]" aria-hidden="true" />
          </div>

          <div className="space-y-1.5 flex-1 min-w-0">
            {codeLabel && (
              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-mono font-medium bg-muted text-muted-foreground border border-border">
                {codeLabel}
              </span>
            )}
            <HeadingTag className="text-base sm:text-lg font-semibold text-foreground tracking-tight">
              {title}
            </HeadingTag>
            <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed max-w-2xl">
              {description}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0 pt-4 md:pt-0 border-t md:border-t-0 border-border">
          <AppButton
            href={primaryAction.href}
            size="lg"
            icon={ArrowRight}
            className="w-full sm:w-auto h-10 px-5 rounded-lg text-xs sm:text-sm font-medium select-none"
          >
            {primaryAction.label}
          </AppButton>
          {secondaryAction && (
            <AppButton
              href={secondaryAction.href}
              variant="outline"
              size="lg"
              className="w-full sm:w-auto h-10 px-5 rounded-lg text-xs sm:text-sm font-medium select-none"
            >
              {secondaryAction.label}
            </AppButton>
          )}
        </div>
      </div>
    </section>
  );
}
