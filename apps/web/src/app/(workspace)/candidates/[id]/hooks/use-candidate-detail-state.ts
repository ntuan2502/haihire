import { useState, useMemo } from "react";
import { useParams } from "next/navigation";
import { useAuth } from "@/context/auth-context";
import {
  useAllJobs,
  useCandidate,
  useCandidateNotes,
} from "@/hooks/use-queries";
import {
  isValidUuid,
  formatDate,
  resolveCandidateProfile,
  parseCandidateDocuments,
  getCandidateDisplayName,
} from "@/lib/utils";
import { useLocalization } from "@/components/providers";
import type { CandidateDetailTab } from "@/components/candidates/shared/candidate-detail-tabs";
import { useI18n } from "@/i18n";

export function useCandidateDetailState() {
  const params = useParams();
  const { t } = useI18n();
  const { user, canEdit } = useAuth();
  const { localization, isConfigured } = useLocalization();
  const candidateIdStr = Array.isArray(params?.id) ? params.id[0] : params?.id;

  const isCandidateIdValid = isValidUuid(candidateIdStr);
  const { data: candidate, isLoading: candidateLoading } = useCandidate(
    isCandidateIdValid ? candidateIdStr : null,
  );
  const { data: candidateNotesList } = useCandidateNotes(
    isCandidateIdValid ? candidateIdStr : undefined,
  );
  const { data: jobs = [], isLoading: jobsLoading } = useAllJobs(
    user?.organizationId,
  );

  const [activeTab, setActiveTab] =
    useState<CandidateDetailTab>("applications");
  const [stageFilter, setStageFilter] = useState("ALL");

  const candidateApps = useMemo(() => {
    return candidate?.applications || [];
  }, [candidate]);

  const filteredCandidateApps = useMemo(() => {
    if (stageFilter === "ALL") return candidateApps;
    return candidateApps.filter((a) => a.stage === stageFilter);
  }, [candidateApps, stageFilter]);

  const candidateDocuments = useMemo(() => {
    if (!candidate) return [];
    if (candidate.allDocuments && candidate.allDocuments.length > 0) {
      return candidate.allDocuments;
    }
    const directDocs = parseCandidateDocuments({
      id: candidate.id,
      resumeUrl: candidate.resumeUrl || "",
      resumeFileName: candidate.resumeFileName || "Resume.pdf",
      resumeFileSize: candidate.resumeFileSize,
      resumeMimeType: candidate.resumeMimeType,
      createdAt: candidate.createdAt,
    });
    const allDocs = [...directDocs];
    const seenUrls = new Set(allDocs.map((d) => d.url).filter(Boolean));

    for (const app of candidateApps) {
      const appDocs = parseCandidateDocuments({
        id: app.id,
        resumeUrl: app.resumeUrl || "",
        resumeFileName: app.resumeFileName || "Application_Resume.pdf",
        resumeFileSize: app.resumeFileSize,
        resumeMimeType: app.resumeMimeType,
        createdAt: app.createdAt,
      });
      for (const d of appDocs) {
        if (d.url && !seenUrls.has(d.url)) {
          seenUrls.add(d.url);
          allDocs.push({
            ...d,
            sourceApplicationId: app.id,
            jobTitle: app.job?.title,
          });
        }
      }
    }
    return allDocs;
  }, [candidate, candidateApps]);

  const parsedNotes = resolveCandidateProfile(
    candidate?.name,
    candidate,
    localization,
  );
  const gender = candidate?.gender || parsedNotes.gender;
  const dob = candidate?.dateOfBirth
    ? formatDate(candidate.dateOfBirth, "numeric", {
        ...(isConfigured ? localization : {}),
        timezone: "UTC",
      })
    : parsedNotes.dob;
  const candidateName = candidate
    ? getCandidateDisplayName(candidate, localization)
    : t("candidates.candidateName");
  const candidateEmail = candidate?.email || "—";
  const candidatePhone = candidate?.phone || "";
  const dateOverrides = isConfigured ? localization : undefined;
  const candidateCreated = formatDate(
    candidate?.createdAt,
    undefined,
    dateOverrides,
  );
  const candidateUpdated = formatDate(
    candidate?.updatedAt || candidate?.createdAt,
    undefined,
    dateOverrides,
  );

  const notesCount = candidateNotesList
    ? candidateNotesList.length
    : (candidate?.notesCount ?? 0);
  const loading = candidateLoading || jobsLoading;

  return {
    candidateIdStr,
    isCandidateIdValid,
    candidate,
    jobs,
    canEdit,
    loading,
    notesCount,
    activeTab,
    setActiveTab,
    stageFilter,
    setStageFilter,
    candidateApps,
    filteredCandidateApps,
    candidateDocuments,
    parsedNotes,
    gender,
    dob,
    candidateName,
    candidateEmail,
    candidatePhone,
    candidateCreated,
    candidateUpdated,
  };
}
