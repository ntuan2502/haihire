"use client";

import {
  useState,
  useRef,
  useEffect,
  type DragEvent,
  type ChangeEvent,
  type FormEvent,
} from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/auth-context";
import { usePermissionState } from "@/hooks/use-has-permission";
import { useAiStatusQuery } from "@/hooks/use-ai-setting-queries";
import { useUnsavedChangesWarning } from "@/hooks/use-unsaved-changes-warning";
import {
  useCreateCandidateMutation,
  useDebouncedCandidateDuplicateCheck,
  useParseCandidateCvMutation,
} from "@/hooks/use-queries";
import { DocumentPreviewModal } from "@/components/applications/document-preview-modal";
import { CandidateCvUploadZone } from "@/components/candidates/candidate-cv-upload-zone";
import {
  CandidateFormLayout,
  focusCandidateFormError,
  mapCandidateApiErrors,
  validateCandidateFormFields,
  type CandidateFormField,
} from "@/components/candidates/candidate-form-layout";
import type { Gender } from "@/types";
import { useLocalization } from "@/components/providers/localization-provider";
import { useI18n } from "@/i18n";
import {
  canonicalizeCandidatePhone,
  filterCandidatePhoneInput,
  isValidEmail,
  parseCandidatePhone,
} from "@haihire/shared";
import { getApiErrorMessage } from "@/lib/api-error";
import { toast } from "@/lib/toast";
import { validatePdfFile } from "@/lib/utils";

interface CandidateFormValues {
  firstName: string;
  lastName: string;
  displayName: string;
  email: string;
  phone: string;
  gender: Gender | "NOT_SPECIFIED";
  dateOfBirth: string;
}

function AddCandidatePageContent() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { localization } = useLocalization();
  const isLastFirst = localization.nameDisplayOrder === "LAST_FIRST";
  const { t } = useI18n();
  const canCreateCandidateState = usePermissionState("candidate:create");
  const canCreateCandidate = canCreateCandidateState.allowed;
  const permLoading = canCreateCandidateState.isLoading;
  const canManageAiSettings = usePermissionState(
    "settings:manage_integrations",
  ).allowed;

  useEffect(() => {
    if (!authLoading && !permLoading && !canCreateCandidate) {
      router.replace("/candidates");
    }
  }, [authLoading, permLoading, canCreateCandidate, router]);

  const createCandidateMutation = useCreateCandidateMutation();
  const parseCvMutation = useParseCandidateCvMutation();
  const { data: aiStatus } = useAiStatusQuery({
    enabled: !authLoading && !permLoading && canCreateCandidate,
  });
  const isCvParsingAiEnabled = Boolean(
    aiStatus?.features?.CV_PARSING?.enabled ?? aiStatus?.enabled,
  );

  // Form State
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [gender, setGender] = useState<Gender | "NOT_SPECIFIED">(
    "NOT_SPECIFIED",
  );
  const [dateOfBirth, setDateOfBirth] = useState("");

  const formValuesRef = useRef<CandidateFormValues>({
    firstName,
    lastName,
    displayName,
    email,
    phone,
    gender,
    dateOfBirth,
  });
  useEffect(() => {
    formValuesRef.current = {
      firstName,
      lastName,
      displayName,
      email,
      phone,
      gender,
      dateOfBirth,
    };
  });

  // File Upload & AI Parse State
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isPreviewModalOpen, setIsPreviewModalOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const parseRequestIdRef = useRef(0);
  const [previousFormSnapshot, setPreviousFormSnapshot] =
    useState<Partial<CandidateFormValues> | null>(null);
  const [parsedBanner, setParsedBanner] = useState<{ count: number } | null>(
    null,
  );

  // Status & Validation
  const [errorMsg, setErrorMsg] = useState("");
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<CandidateFormField, string>>
  >({});
  const [isFileError, setIsFileError] = useState(false);

  const clearFieldError = (field: CandidateFormField) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
    if (errorMsg) setErrorMsg("");
  };
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isHydrated, setIsHydrated] = useState(false);
  const submittingRef = useRef(false);

  useEffect(() => {
    setIsHydrated(true);
  }, []);

  const hasRequiredFields = Boolean(
    firstName.trim() && lastName.trim() && email.trim(),
  );
  const isDirty = Boolean(
    firstName.trim() ||
    lastName.trim() ||
    displayName.trim() ||
    email.trim() ||
    phone.trim() ||
    gender !== "NOT_SPECIFIED" ||
    dateOfBirth.trim() ||
    selectedFile,
  );
  useUnsavedChangesWarning(isDirty && !isSubmitting);

  const { data: duplicateCheck } = useDebouncedCandidateDuplicateCheck({
    email,
    phone,
    firstName,
    lastName,
    dateOfBirth,
  });

  // Handle Drag & Drop
  const handleDragOver = (e: DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e: DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      processFile(e.dataTransfer.files[0]);
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      processFile(e.target.files[0]);
    }
  };

  const processFile = (file: File) => {
    const fileError = validatePdfFile(file);
    if (fileError) {
      setIsFileError(true);
      setErrorMsg(
        fileError === "tooLarge"
          ? t("candidates.errors.fileTooLarge")
          : t("candidates.errors.fileInvalidType"),
      );
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
      return;
    }

    parseRequestIdRef.current += 1;
    setIsFileError(false);
    setErrorMsg("");
    setParsedBanner(null);
    setPreviousFormSnapshot(null);
    setIsPreviewModalOpen(false);
    setSelectedFile(file);
  };

  const handleRemoveFile = () => {
    if (parseCvMutation.isPending) return;
    parseRequestIdRef.current += 1;
    setSelectedFile(null);
    setIsPreviewModalOpen(false);
    setParsedBanner(null);
    setPreviousFormSnapshot(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleParseCv = async () => {
    if (!selectedFile || parseCvMutation.isPending || !isCvParsingAiEnabled) {
      return;
    }

    const reqId = ++parseRequestIdRef.current;

    setIsFileError(false);
    setErrorMsg("");
    setParsedBanner(null);
    setPreviousFormSnapshot(null);

    try {
      const result = await parseCvMutation.mutateAsync(selectedFile);
      if (reqId !== parseRequestIdRef.current) {
        return;
      }

      const { fields } = result;
      const current = formValuesRef.current;
      const changedBefore: Partial<CandidateFormValues> = {};
      let appliedCount = 0;

      if (fields.firstName !== null) {
        changedBefore.firstName = current.firstName;
        setFirstName(fields.firstName);
        clearFieldError("firstName");
        appliedCount++;
      }
      if (fields.lastName !== null) {
        changedBefore.lastName = current.lastName;
        setLastName(fields.lastName);
        clearFieldError("lastName");
        appliedCount++;
      }
      if (fields.displayName !== null) {
        changedBefore.displayName = current.displayName;
        setDisplayName(fields.displayName);
        clearFieldError("displayName");
        appliedCount++;
      }
      if (fields.email !== null) {
        changedBefore.email = current.email;
        setEmail(fields.email);
        clearFieldError("email");
        appliedCount++;
      }
      if (fields.phone !== null) {
        changedBefore.phone = current.phone;
        setPhone(
          canonicalizeCandidatePhone(fields.phone) ??
            filterCandidatePhoneInput(fields.phone),
        );
        clearFieldError("phone");
        appliedCount++;
      }
      if (fields.gender !== null) {
        changedBefore.gender = current.gender;
        setGender(fields.gender as Gender);
        clearFieldError("gender");
        appliedCount++;
      }
      if (fields.dateOfBirth !== null) {
        changedBefore.dateOfBirth = current.dateOfBirth;
        setDateOfBirth(fields.dateOfBirth);
        clearFieldError("dateOfBirth");
        appliedCount++;
      }

      if (appliedCount === 0) {
        toast.info(t("candidates.aiParse.noFieldsFound"));
        return;
      }

      setPreviousFormSnapshot(changedBefore);
      setParsedBanner({ count: appliedCount });
      toast.success(
        t("candidates.aiParse.successToast", { count: appliedCount }),
      );
    } catch (err: unknown) {
      if (reqId !== parseRequestIdRef.current) {
        return;
      }
      const message = getApiErrorMessage(err, t, "errors.AI_GENERATION_FAILED");
      setErrorMsg(message);
      toast.error(message);
    }
  };

  const handleUndoParse = () => {
    if (!previousFormSnapshot) return;
    if (
      "firstName" in previousFormSnapshot &&
      previousFormSnapshot.firstName !== undefined
    ) {
      setFirstName(previousFormSnapshot.firstName);
    }
    if (
      "lastName" in previousFormSnapshot &&
      previousFormSnapshot.lastName !== undefined
    ) {
      setLastName(previousFormSnapshot.lastName);
    }
    if (
      "displayName" in previousFormSnapshot &&
      previousFormSnapshot.displayName !== undefined
    ) {
      setDisplayName(previousFormSnapshot.displayName);
    }
    if (
      "email" in previousFormSnapshot &&
      previousFormSnapshot.email !== undefined
    ) {
      setEmail(previousFormSnapshot.email);
    }
    if (
      "phone" in previousFormSnapshot &&
      previousFormSnapshot.phone !== undefined
    ) {
      setPhone(previousFormSnapshot.phone);
    }
    if (
      "gender" in previousFormSnapshot &&
      previousFormSnapshot.gender !== undefined
    ) {
      setGender(previousFormSnapshot.gender);
    }
    if (
      "dateOfBirth" in previousFormSnapshot &&
      previousFormSnapshot.dateOfBirth !== undefined
    ) {
      setDateOfBirth(previousFormSnapshot.dateOfBirth);
    }
    setPreviousFormSnapshot(null);
    setParsedBanner(null);
    toast.success(t("candidates.aiParse.undoneToast"));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submittingRef.current || isSubmitting) return;
    setIsFileError(false);
    setErrorMsg("");

    const errors = validateCandidateFormFields(
      { firstName, lastName, email, phone },
      t,
    );
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      focusCandidateFormError("candidate-new", isLastFirst, errors);
      return;
    }
    setFieldErrors({});
    const parsedPhone = parseCandidatePhone(phone);

    submittingRef.current = true;
    try {
      setIsSubmitting(true);
      const formData = new FormData();
      formData.append("firstName", firstName.trim());
      formData.append("lastName", lastName.trim());
      if (displayName.trim()) {
        formData.append("displayName", displayName.trim());
      }
      if (gender && gender !== "NOT_SPECIFIED") {
        formData.append("gender", gender);
      }
      if (dateOfBirth && dateOfBirth.trim() && dateOfBirth !== "—") {
        formData.append("dateOfBirth", dateOfBirth.trim());
      }
      formData.append("email", email.trim());
      if (parsedPhone.value) formData.append("phone", parsedPhone.value);
      if (user?.organizationId)
        formData.append("organizationId", user.organizationId);

      if (selectedFile) {
        formData.append("resume", selectedFile);
      }

      await createCandidateMutation.mutateAsync(formData);
      toast.success(t("candidates.createSuccessToast"));
      router.push("/candidates");
    } catch (err: unknown) {
      const apiFieldErrors = mapCandidateApiErrors(err, t);
      if (Object.keys(apiFieldErrors).length > 0) {
        setFieldErrors(apiFieldErrors);
        focusCandidateFormError("candidate-new", isLastFirst, apiFieldErrors);
      } else {
        setErrorMsg(getApiErrorMessage(err, t, "candidates.createFailed"));
      }
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <CandidateFormLayout
      idPrefix="candidate-new"
      backHref="/candidates"
      backLabel={`${t("common.back")}: ${t("candidates.title")}`}
      title={t("candidates.addCandidateTitle")}
      subtitle={t("candidates.addCandidateSubtitle")}
      isHydrated={isHydrated}
      sidebar={
        <CandidateCvUploadZone
          selectedFile={selectedFile}
          isDragging={isDragging}
          isFileError={isFileError}
          errorMsg={errorMsg}
          fileInputRef={fileInputRef}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onFileChange={handleFileChange}
          onRemoveFile={handleRemoveFile}
          isParsing={parseCvMutation.isPending}
          isAiEnabled={isCvParsingAiEnabled}
          canManageAiSettings={canManageAiSettings}
          parsedBanner={parsedBanner}
          onParseCv={handleParseCv}
          onUndoParse={handleUndoParse}
          onPreviewFile={() => setIsPreviewModalOpen(true)}
        />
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
        const trimmed = email.trim();
        if (trimmed && !isValidEmail(trimmed)) {
          setFieldErrors((prev) => ({
            ...prev,
            email: t("candidates.errors.validEmailRequired"),
          }));
        }
      }}
      phone={phone}
      onPhoneChange={(val) => {
        setPhone(val);
        clearFieldError("phone");
      }}
      onPhoneBlur={() => {
        const trimmed = phone.trim();
        if (trimmed && parseCandidatePhone(trimmed).invalid) {
          setFieldErrors((prev) => ({
            ...prev,
            phone: t("candidates.errors.validPhoneRequired"),
          }));
        }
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
      errorMsg={errorMsg}
      onSubmit={handleSubmit}
      onCancel={() => router.push("/candidates")}
      isSubmitting={isSubmitting}
      submitDisabled={!hasRequiredFields || parseCvMutation.isPending}
      isDirty={isDirty}
      submitLabel={
        isSubmitting ? t("common.saving") : t("candidates.addCandidate")
      }
    >
      <DocumentPreviewModal
        isOpen={isPreviewModalOpen}
        onClose={() => setIsPreviewModalOpen(false)}
        document={null}
        localFile={selectedFile}
      />
    </CandidateFormLayout>
  );
}

export default function AddCandidatePage() {
  return <AddCandidatePageContent />;
}
