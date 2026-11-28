"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { CareersHeader } from "@/components/careers/careers-header";
import { CareersFooter } from "@/components/careers/careers-footer";

export interface JobDetailsShellProps {
  orgName?: string;
  orgSlug?: string;
  orgLogoUrl?: string | null;
  showShareButton?: boolean;
  onShare?: () => void;
  copiedLink?: boolean;
  shareLabel?: string;
  backHref?: string;
  backLabel?: string;
  children: ReactNode;
}

export function JobDetailsShell({
  orgName,
  orgSlug,
  orgLogoUrl,
  showShareButton = false,
  onShare,
  copiedLink = false,
  shareLabel,
  backHref,
  backLabel,
  children,
}: JobDetailsShellProps) {
  return (
    <div className="min-h-screen flex flex-col bg-background font-sans text-foreground antialiased selection:bg-primary selection:text-primary-foreground transition-colors duration-200">
      <CareersHeader
        orgName={orgName}
        orgSlug={orgSlug}
        orgLogoUrl={orgLogoUrl}
        showShareButton={showShareButton}
        onShare={onShare}
        copiedLink={copiedLink}
        shareLabel={shareLabel}
      />

      <main
        id="main-content"
        className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-6"
      >
        {backHref && backLabel && (
          <div>
            <Link
              href={backHref}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-primary transition-colors"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              <span>{backLabel}</span>
            </Link>
          </div>
        )}

        {children}
      </main>

      <CareersFooter
        orgName={orgName}
        orgSlug={orgSlug}
        orgLogoUrl={orgLogoUrl}
      />
    </div>
  );
}
