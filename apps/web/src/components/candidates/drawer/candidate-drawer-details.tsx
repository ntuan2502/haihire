"use client";

import { Mail, Phone } from "lucide-react";
import { CandidateProfileMetaGrid } from "@/components/candidates/shared/candidate-profile-meta-grid";
import { useLocalization } from "@/components/providers";
import {
  formatDate,
  getCandidateDisplayName,
  normalizeEmailAddress,
  type CandidateItem,
} from "@/lib/utils";

export interface CandidateDrawerDetailsProps {
  candidate: CandidateItem;
  details: {
    gender: string;
    dob: string;
    firstName: string;
    lastName: string;
    displayName: string;
  };
}

export function CandidateDrawerDetails({
  candidate,
  details,
}: CandidateDrawerDetailsProps) {
  const { localization, isConfigured } = useLocalization();
  const dateOverrides = isConfigured ? localization : undefined;

  const candidateDisplayName = getCandidateDisplayName(
    candidate.candidate ?? candidate,
    localization,
  );
  const normalizedEmail = normalizeEmailAddress(candidate.email);

  return (
    <div className="rounded-xl border border-border bg-card text-card-foreground p-5 sm:p-6 shadow-xs space-y-4 @container">
      {/* Candidate Name & Contact Header */}
      <div className="space-y-1">
        <h2 className="text-lg sm:text-xl font-bold text-foreground break-words">
          {candidateDisplayName}
        </h2>
        <div className="flex items-center gap-x-3 gap-y-1 text-xs text-muted-foreground flex-wrap">
          {normalizedEmail && (
            <a
              href={`mailto:${normalizedEmail}`}
              className="flex items-center gap-1 hover:text-primary transition-colors min-w-0 break-all"
            >
              <Mail
                className="h-3.5 w-3.5 text-muted-foreground shrink-0"
                aria-hidden="true"
              />
              <span>{normalizedEmail}</span>
            </a>
          )}
          {candidate.phone && (
            <a
              href={`tel:${candidate.phone}`}
              className="flex items-center gap-1 hover:text-primary transition-colors"
            >
              <Phone
                className="h-3.5 w-3.5 text-muted-foreground shrink-0"
                aria-hidden="true"
              />
              <span className="tabular-nums">{candidate.phone}</span>
            </a>
          )}
        </div>
      </div>

      {/* Compact Personal Metadata Grid */}
      <CandidateProfileMetaGrid
        firstName={details.firstName}
        lastName={details.lastName}
        genderLabel={details.gender}
        dob={details.dob}
        createdAtLabel={formatDate(candidate.createdAt, "short", dateOverrides)}
        updatedAtLabel={formatDate(
          candidate.updatedAt || candidate.createdAt,
          "short",
          dateOverrides,
        )}
      />
    </div>
  );
}
