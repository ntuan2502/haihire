"use client";

import type { TopReferrerItem } from "@haihire/shared";
import { Globe } from "lucide-react";
import { SectionCard } from "@/components/shared";
import { cn } from "@/lib/utils";

export interface ReferrersCardProps {
  referrers: TopReferrerItem[];
  title: string;
  emptyText: string;
  iconVariant?: "plain" | "tinted";
  domainMono?: boolean;
}

/**
 * Shared card displaying referrer domains and application/click counts.
 */
export function ReferrersCard({
  referrers,
  title,
  emptyText,
  iconVariant: _iconVariant = "plain",
  domainMono = false,
}: ReferrersCardProps) {
  return (
    <SectionCard icon={Globe} title={title}>
      {referrers.length === 0 ? (
        <div className="py-6 text-center text-xs text-muted-foreground">
          {emptyText}
        </div>
      ) : (
        <div className="divide-y divide-border">
          {referrers.map((item) => (
            <div
              key={item.domain}
              className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2 text-xs"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Globe
                  className="h-3.5 w-3.5 text-muted-foreground shrink-0"
                  aria-hidden="true"
                />
                <span
                  className={cn(
                    "text-foreground truncate",
                    domainMono ? "font-mono" : "font-medium",
                  )}
                  title={item.domain}
                >
                  {item.domain}
                </span>
              </div>
              <span className="font-bold text-foreground tabular-nums shrink-0 pl-2">
                {item.count}
              </span>
            </div>
          ))}
        </div>
      )}
    </SectionCard>
  );
}
