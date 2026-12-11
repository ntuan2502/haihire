"use client";

import { useState, useEffect, useRef, type FormEvent } from "react";
import { useParams, useRouter } from "next/navigation";
import { useAuth } from "@/context/auth-context";
import { usePermissionState } from "@/hooks/use-has-permission";
import { useUnsavedChangesWarning } from "@/hooks/use-unsaved-changes-warning";
import { useFormErrors } from "@/hooks/use-form-errors";
import {
  useCandidate,
  useDebouncedCandidateDuplicateCheck,
  useUpdateCandidateDetailsMutation,
} from "@/hooks/use-queries";
import { CandidateEditSummaryCard } from "@/components/candidates/candidate-edit-summary-card";
import {
  CandidateFormLayout,
  getCandidateFormFocusConfig,
  mapCandidateApiErrors,
  validateCandidateEmailOnBlur,
  validateCandidateFormFields,
  validateCandidatePhoneOnBlur,
  type CandidateFormField,
} from "@/components/candidates/candidate-form-layout";
import { LoadingSpinner, StatusState } from "@/components/shared";
import { normalizeDateForInput, isValidUuid } from "@/lib/utils";
import type { Candidate, Gender } from "@/types";
import { useLocalization } from "@/components/providers";
import { useI18n } from "@/i18n";
import { parseCandidatePhone } from "@haihire/shared";
import { getApiErrorMessage } from "@/lib/api-error";
import { toast } from "@/lib/toast";

interface CandidateEditSnapshot {
  firstName: string;
  lastName: string;
  displayName: string;
  email: string;
  phone: string;
  gender: Gender | "NOT_SPECIFIED";
  dateOfBirth: string;
}

function buildCandidateEditSnapshot(
  candidate: Candidate,
): CandidateEditSnapshot {
  const effGender = candidate.gender;
  return {
    firstName: candidate.firstName || "",
    lastName: candidate.lastName || "",
    displayName: candidate.displayName || "",
    email: candidate.email || "",
    phone: candidate.phone || "",
    gender:
      effGender === "MALE" || effGender === "FEMALE" || effGender === "OTHER"
        ? effGender
        : "NOT_SPECIFIED",
    dateOfBirth: candidate.dateOfBirth
      ? normalizeDateForInput(candidate.dateOfBirth)
      : "",
  };
}

function areCandidateSnapshotsEqual(
  a: CandidateEditSnapshot,
  b: CandidateEditSnapshot,
): boolean {
  return (
    a.firstName === b.firstName &&
    a.lastName === b.lastName &&
    a.displayName === b.displayName &&
    a.email === b.email &&
    a.phone === b.phone &&
    a.gender === b.gender &&
    a.dateOfBirth === b.dateOfBirth
  );
}

function isCandidateSnapshotDirty(
  current: CandidateEditSnapshot,
  baseline: CandidateEditSnapshot,
): boolean {
  return (
    current.firstName.trim() !== baseline.firstName.trim() ||
    current.lastName.trim() !== baseline.lastName.trim() ||
    current.displayName.trim() !== baseline.displayName.trim() ||
    current.email.trim() !== baseline.email.trim() ||
    current.phone.trim() !== baseline.phone.trim() ||
    current.gender !== baseline.gender ||
    current.dateOfBirth !== baseline.dateOfBirth
  );
}

export default function EditCandidatePage() {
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

  // Strict UUID validation — edit candidate URL MUST be a valid UUID
  const isCandidateIdValid = isValidUuid(rawId);

  const { data: candidate, isLoading: candidateLoading } = useCandidate(
    isCandidateIdValid ? rawId : null,
  );
  const updateCandidateDetailsMutation = useUpdateCandidateDetailsMutation();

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
  const [initialSnapshot, setInitialSnapshot] =
    useState<CandidateEditSnapshot | null>(null);
  const latestFormValuesRef = useRef<CandidateEditSnapshot>({
    firstName,
    lastName,
    displayName,
    email,
    phone,
    gender,
    dateOfBirth,
  });
  useEffect(() => {
    latestFormValuesRef.current = {
      firstName,
      lastName,
      displayName,
      email,
      phone,
      gender,
      dateOfBirth,
    };
  });

  // Status & Validation
  const {
    fieldErrors,
    setFieldError,
    formError: errorMsg,
    setFormError: setErrorMsg,
    clearFieldError,
    clearAllErrors,
    applyValidationErrors,
  } = useFormErrors<CandidateFormField>(
    getCandidateFormFocusConfig("candidate-edit", isLastFirst),
  );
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

  // Pre-fill form on first load and keep untouched fields in sync with refetches
  useEffect(() => {
    if (!candidate) return;
    const nextSnapshot = buildCandidateEditSnapshot(candidate);
    const applySnapshot = (snapshot: CandidateEditSnapshot) => {
      setFirstName(snapshot.firstName);
      setLastName(snapshot.lastName);
      setDisplayName(snapshot.displayName);
      setEmail(snapshot.email);
      setPhone(snapshot.phone);
      setGender(snapshot.gender);
      setDateOfBirth(snapshot.dateOfBirth);
      setInitialSnapshot(snapshot);
    };

    if (!isInitialized) {
      applySnapshot(nextSnapshot);
      setIsInitialized(true);
      return;
    }

    if (
      initialSnapshot &&
      !isCandidateSnapshotDirty(latestFormValuesRef.current, initialSnapshot) &&
      !areCandidateSnapshotsEqual(nextSnapshot, initialSnapshot)
    ) {
      applySnapshot(nextSnapshot);
    }
  }, [candidate, isInitialized, initialSnapshot]);

  const isDirty = Boolean(
    isInitialized &&
    initialSnapshot &&
    isCandidateSnapshotDirty(
      { firstName, lastName, displayName, email, phone, gender, dateOfBirth },
      initialSnapshot,
    ),
  );
  const hasRequiredFields = Boolean(
    firstName.trim() && lastName.trim() && email.trim(),
  );
  useUnsavedChangesWarning(isDirty && !isSubmitting);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!candidate || submittingRef.current || isSubmitting) return;

    setErrorMsg("");

    const errors = validateCandidateFormFields(
      { firstName, lastName, email, phone },
      t,
    );
    if (applyValidationErrors(errors)) {
      return;
    }
    clearAllErrors();
    const parsedPhone = parseCandidatePhone(phone);
    const submittedValues: CandidateEditSnapshot = {
      firstName,
      lastName,
      displayName,
      email,
      phone,
      gender,
      dateOfBirth,
    };

    submittingRef.current = true;
    try {
      setIsSubmitting(true);

      await updateCandidateDetailsMutation.mutateAsync({
        id: candidate.id,
        data: {
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          displayName: displayName.trim() || null,
          gender:
            gender && gender !== "NOT_SPECIFIED"
              ? gender
              : candidate.gender
                ? null
                : undefined,
          dateOfBirth: dateOfBirth
            ? dateOfBirth
            : candidate.dateOfBirth
              ? null
              : undefined,
          email: email.trim(),
          phone: parsedPhone.value ?? (candidate.phone ? "" : undefined),
        },
      });

      // Navigate back to Candidate Detail using UUID
      toast.success(t("candidates.updateSuccessToast"));
      router.push(`/candidates/${candidate.id}`);
    } catch (err: unknown) {
      console.error("Failed to update candidate:", err);
      const apiFieldErrors = mapCandidateApiErrors(err, t);
      const currentValues = latestFormValuesRef.current;
      const matchingFieldErrors: Partial<Record<CandidateFormField, string>> =
        {};
      for (const [key, msg] of Object.entries(apiFieldErrors) as Array<
        [CandidateFormField, string | undefined]
      >) {
        if (msg && currentValues[key] === submittedValues[key]) {
          matchingFieldErrors[key] = msg;
        }
      }
      if (!applyValidationErrors(matchingFieldErrors)) {
        setErrorMsg(getApiErrorMessage(err, t, "candidates.updateFailed"));
      }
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
          actionHref="/candidates"
          actionVariant="outline"
        />
      </div>
    );
  }

  return (
    <CandidateFormLayout
      idPrefix="candidate-edit"
      backHref={candidate ? `/candidates/${candidate.id}` : "/candidates"}
      backLabel={
        candidate
          ? `${t("common.back")}: ${t("candidates.candidateDetail")}`
          : `${t("common.back")}: ${t("candidates.title")}`
      }
      title={t("candidates.editCandidateTitle")}
      subtitle={t("candidates.editCandidateSubtitle")}
      sidebar={
        candidate ? <CandidateEditSummaryCard candidate={candidate} /> : null
      }
      isLastFirst={isLastFirst}
      firstName={firstName}
      onFirstNameChange={(val) => {
        setFirstName(val);
        clearFieldError("firstName");
      }}
      lastName={lastName}
      onLastNameChange={(val) => {
        setLastName(val);
        clearFieldError("lastName");
      }}
      displayName={displayName}
      onDisplayNameChange={(val) => {
        setDisplayName(val);
        clearFieldError("displayName");
      }}
      email={email}
      onEmailChange={(val) => {
        setEmail(val);
        clearFieldError("email");
      }}
      onEmailBlur={() => {
        const err = validateCandidateEmailOnBlur(email, t);
        if (err) setFieldError("email", err);
      }}
      phone={phone}
      onPhoneChange={(val) => {
        setPhone(val);
        clearFieldError("phone");
      }}
      onPhoneBlur={() => {
        const err = validateCandidatePhoneOnBlur(phone, t);
        if (err) setFieldError("phone", err);
      }}
      gender={gender}
      onGenderChange={(val) => {
        setGender(val);
        clearFieldError("gender");
      }}
      dateOfBirth={dateOfBirth}
      onDateOfBirthChange={(val) => {
        setDateOfBirth(val);
        clearFieldError("dateOfBirth");
      }}
      duplicateCheck={duplicateCheck}
      fieldErrors={fieldErrors}
      errorMsg={errorMsg ?? ""}
      onSubmit={handleSubmit}
      onCancel={() =>
        router.push(candidate ? `/candidates/${candidate.id}` : "/candidates")
      }
      isSubmitting={isSubmitting}
      submitDisabled={!isInitialized || !isDirty || !hasRequiredFields}
      isDirty={isDirty}
      showDirtyHint
      submitLabel={isSubmitting ? t("common.saving") : t("common.save")}
    />
  );
}
