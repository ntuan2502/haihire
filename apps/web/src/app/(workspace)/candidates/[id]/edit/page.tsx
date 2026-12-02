"use client";

import { useState, useEffect, useRef, type FormEvent } from "react";
import { useParams, useRouter } from "next/navigation";
import { useAuth } from "@/context/auth-context";
import { usePermissionState } from "@/hooks/use-has-permission";
import {
  useCandidate,
  useDebouncedCandidateDuplicateCheck,
  useUpdateCandidateDetailsMutation,
} from "@/hooks/use-queries";
import { CandidateEditSummaryCard } from "@/components/candidates/candidate-edit-summary-card";
import { CandidateFormLayout } from "@/components/candidates/candidate-form-layout";
import { LoadingSpinner } from "@/components/shared/loading-spinner";
import { StatusState } from "@/components/shared/status-state";
import { Loader2, Save } from "lucide-react";
import { normalizeDateForInput, isValidUuid } from "@/lib/utils";
import type { Gender } from "@/types";
import { useLocalization } from "@/components/providers/localization-provider";
import { useI18n } from "@/i18n";
import { parseCandidatePhone } from "@haihire/shared";
import { getApiErrorMessage } from "@/lib/api-error";
import { toast } from "@/lib/toast";

function EditCandidatePageContent() {
  const params = useParams();
  const router = useRouter();
  const { loading: authLoading } = useAuth();
  const { localization } = useLocalization();
  const isLastFirst = localization.nameDisplayOrder === "LAST_FIRST";
  const { t } = useI18n();
  const canUpdateCandidateState = usePermissionState("candidate:update");
  const canUpdateCandidate = canUpdateCandidateState.allowed;
  const permLoading = canUpdateCandidateState.isLoading;

  useEffect(() => {
    if (!authLoading && !permLoading && !canUpdateCandidate) {
      router.replace("/candidates");
    }
  }, [authLoading, permLoading, canUpdateCandidate, router]);

  const rawId = Array.isArray(params?.id) ? params.id[0] : params?.id;

  const { data: candidate, isLoading: candidateLoading } = useCandidate(rawId);
  const updateCandidateDetailsMutation = useUpdateCandidateDetailsMutation();

  // Strict UUID validation — edit candidate URL MUST be a valid UUID
  const isCandidateIdValid = isValidUuid(rawId);

  // Form States
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [gender, setGender] = useState<Gender | "NOT_SPECIFIED">(
    "NOT_SPECIFIED",
  );
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [isInitialized, setIsInitialized] = useState(false);

  // Status & Validation
  const [errorMsg, setErrorMsg] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submittingRef = useRef(false);

  const { data: duplicateCheck } = useDebouncedCandidateDuplicateCheck({
    email,
    phone,
    firstName,
    lastName,
    dateOfBirth,
    excludeId: candidate?.id,
    enabled: isInitialized && Boolean(candidate?.id),
  });

  // Pre-fill form when candidate data is loaded
  useEffect(() => {
    if (candidate && !isInitialized) {
      setFirstName(candidate.firstName || "");
      setLastName(candidate.lastName || "");
      setDisplayName(candidate.displayName || "");
      setEmail(candidate.email || "");
      setPhone(candidate.phone || "");

      const effGender = candidate.gender;
      if (
        effGender === "MALE" ||
        effGender === "FEMALE" ||
        effGender === "OTHER"
      ) {
        setGender(effGender);
      } else {
        setGender("NOT_SPECIFIED");
      }
      const effDob = candidate.dateOfBirth;
      if (effDob) {
        setDateOfBirth(normalizeDateForInput(effDob));
      }
      setIsInitialized(true);
    }
  }, [candidate, isInitialized]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!candidate || submittingRef.current || isSubmitting) return;

    setErrorMsg("");

    if (isLastFirst) {
      if (!lastName.trim()) {
        setErrorMsg(t("candidates.errors.lastNameRequired"));
        return;
      }
      if (!firstName.trim()) {
        setErrorMsg(t("candidates.errors.firstNameRequired"));
        return;
      }
    } else {
      if (!firstName.trim()) {
        setErrorMsg(t("candidates.errors.firstNameRequired"));
        return;
      }
      if (!lastName.trim()) {
        setErrorMsg(t("candidates.errors.lastNameRequired"));
        return;
      }
    }
    if (!email.trim() || !email.includes("@")) {
      setErrorMsg(t("candidates.errors.validEmailRequired"));
      return;
    }

    const parsedPhone = parseCandidatePhone(phone);
    if (parsedPhone.invalid) {
      setErrorMsg(t("candidates.errors.validPhoneRequired"));
      return;
    }

    submittingRef.current = true;
    try {
      setIsSubmitting(true);

      await updateCandidateDetailsMutation.mutateAsync({
        id: candidate.id,
        data: {
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          displayName: displayName.trim() || null,
          gender: gender && gender !== "NOT_SPECIFIED" ? gender : undefined,
          dateOfBirth: dateOfBirth ? dateOfBirth : undefined,
          email: email.trim(),
          phone: parsedPhone.value ?? (candidate.phone ? "" : undefined),
        },
      });

      // Navigate back to Candidate Detail using UUID
      toast.success(t("candidates.updateSuccessToast"));
      router.push(`/candidates/${candidate.id}`);
    } catch (err: unknown) {
      console.error("Failed to update candidate:", err);
      setErrorMsg(getApiErrorMessage(err, t, "candidates.updateFailed"));
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  if (candidateLoading && !isInitialized && isCandidateIdValid) {
    return <LoadingSpinner />;
  }

  if ((!isCandidateIdValid || !candidate) && !candidateLoading) {
    return (
      <div className="flex-1 flex flex-col">
        <StatusState
          status="404"
          variant="page"
          title={t("candidates.noCandidatesFound")}
          description={
            !isCandidateIdValid
              ? t("candidates.invalidCandidateId")
              : t("candidates.candidateNotFound")
          }
          actionLabel={`${t("common.back")}: ${t("candidates.title")}`}
          onAction={() => router.push("/candidates")}
          actionVariant="outline"
        />
      </div>
    );
  }

  return (
    <CandidateFormLayout
      idPrefix="candidate-edit"
      backHref={candidate ? `/candidates/${candidate.id}` : "/candidates"}
      backLabel={t("common.back")}
      title={t("candidates.editCandidateTitle")}
      subtitle={t("candidates.editCandidateSubtitle")}
      sidebar={
        candidate ? <CandidateEditSummaryCard candidate={candidate} /> : null
      }
      isLastFirst={isLastFirst}
      firstName={firstName}
      onFirstNameChange={setFirstName}
      lastName={lastName}
      onLastNameChange={setLastName}
      displayName={displayName}
      onDisplayNameChange={setDisplayName}
      email={email}
      onEmailChange={setEmail}
      phone={phone}
      onPhoneChange={setPhone}
      gender={gender}
      onGenderChange={setGender}
      dateOfBirth={dateOfBirth}
      onDateOfBirthChange={setDateOfBirth}
      duplicateCheck={duplicateCheck}
      errorMsg={errorMsg}
      onSubmit={handleSubmit}
      onCancel={() =>
        router.push(candidate ? `/candidates/${candidate.id}` : "/candidates")
      }
      isSubmitting={isSubmitting}
      submitLabel={isSubmitting ? t("common.saving") : t("common.save")}
      submitIcon={
        isSubmitting ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
        ) : (
          <Save className="h-3.5 w-3.5" aria-hidden="true" />
        )
      }
    />
  );
}

export default function EditCandidatePage() {
  return <EditCandidatePageContent />;
}
