"use client";

import type { TopReferrerItem } from "@haihire/shared";
import { Globe } from "lucide-react";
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
  iconVariant = "plain",
  domainMono = false,
}: ReferrersCardProps) {
  return (
    <div className="p-5 sm:p-6 rounded-xl bg-card text-card-foreground border border-border shadow-2xs space-y-4">
      <div className="flex items-center gap-2">
        {iconVariant === "tinted" ? (
          <div className="h-7 w-7 rounded-lg bg-primary/10 flex items-center justify-center text-primary shrink-0">
            <Globe className="h-4 w-4" aria-hidden="true" />
          </div>
        ) : (
          <Globe
            className="h-4 w-4 text-muted-foreground shrink-0"
            aria-hidden="true"
          />
        )}
        <h2 className="text-sm font-bold text-foreground">{title}</h2>
      </div>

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
    </div>
  );
}
