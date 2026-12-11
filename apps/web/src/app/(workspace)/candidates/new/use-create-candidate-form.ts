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
import {
  useAiStatusQuery,
  useCreateCandidateMutation,
  useDebouncedCandidateDuplicateCheck,
  useParseCandidateCvMutation,
} from "@/hooks/use-queries";
import { useUnsavedChangesWarning } from "@/hooks/use-unsaved-changes-warning";
import { useFormErrors } from "@/hooks/use-form-errors";
import {
  getCandidateFormFocusConfig,
  mapCandidateApiErrors,
  validateCandidateEmailOnBlur,
  validateCandidateFormFields,
  validateCandidatePhoneOnBlur,
  type CandidateFormField,
} from "@/components/candidates/candidate-form-layout";
import type { Gender } from "@/types";
import { useLocalization } from "@/components/providers";
import { useI18n } from "@/i18n";
import {
  MAX_RESUME_FILE_SIZE_MB,
  canonicalizeCandidatePhone,
  filterCandidatePhoneInput,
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

export function useCreateCandidateForm() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { localization } = useLocalization();
  const isLastFirst = localization.nameDisplayOrder === "LAST_FIRST";
  const { t } = useI18n();
  const canCreateCandidateState = usePermissionState("candidate:create");
  const canCreateCandidate = canCreateCandidateState.allowed;
  const permLoading = canCreateCandidateState.isLoading;
  const canViewCandidates = usePermissionState("candidate:view").allowed;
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

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isPreviewModalOpen, setIsPreviewModalOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const parseRequestIdRef = useRef(0);
  const [previousFormSnapshot, setPreviousFormSnapshot] =
    useState<Partial<CandidateFormValues> | null>(null);
  const [appliedParsedSnapshot, setAppliedParsedSnapshot] =
    useState<Partial<CandidateFormValues> | null>(null);
  const [parsedBanner, setParsedBanner] = useState<{ count: number } | null>(
    null,
  );

  const {
    fieldErrors,
    setFieldError,
    formError: errorMsg,
    setFormError: setErrorMsg,
    clearFieldError,
    clearAllErrors,
    applyValidationErrors,
  } = useFormErrors<CandidateFormField>(
    getCandidateFormFocusConfig("candidate-new", isLastFirst),
  );
  const [isFileError, setIsFileError] = useState(false);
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

  const processFile = (file: File) => {
    const fileError = validatePdfFile(file);
    if (fileError) {
      setIsFileError(true);
      setErrorMsg(
        fileError === "tooLarge"
          ? t("candidates.errors.fileTooLarge", {
              size: MAX_RESUME_FILE_SIZE_MB,
            })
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
    setAppliedParsedSnapshot(null);
    setIsPreviewModalOpen(false);
    setSelectedFile(file);
  };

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

  const handleRemoveFile = () => {
    if (parseCvMutation.isPending) return;
    parseRequestIdRef.current += 1;
    setSelectedFile(null);
    setIsPreviewModalOpen(false);
    setParsedBanner(null);
    setPreviousFormSnapshot(null);
    setAppliedParsedSnapshot(null);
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
    setAppliedParsedSnapshot(null);

    try {
      const result = await parseCvMutation.mutateAsync(selectedFile);
      if (reqId !== parseRequestIdRef.current) {
        return;
      }

      const { fields } = result;
      const current = formValuesRef.current;
      const changedBefore: Partial<CandidateFormValues> = {};
      const appliedAfter: Partial<CandidateFormValues> = {};
      let appliedCount = 0;

      if (fields.firstName !== null) {
        changedBefore.firstName = current.firstName;
        appliedAfter.firstName = fields.firstName;
        setFirstName(fields.firstName);
        clearFieldError("firstName");
        appliedCount++;
      }
      if (fields.lastName !== null) {
        changedBefore.lastName = current.lastName;
        appliedAfter.lastName = fields.lastName;
        setLastName(fields.lastName);
        clearFieldError("lastName");
        appliedCount++;
      }
      if (fields.displayName !== null) {
        changedBefore.displayName = current.displayName;
        appliedAfter.displayName = fields.displayName;
        setDisplayName(fields.displayName);
        clearFieldError("displayName");
        appliedCount++;
      }
      if (fields.email !== null) {
        changedBefore.email = current.email;
        appliedAfter.email = fields.email;
        setEmail(fields.email);
        clearFieldError("email");
        appliedCount++;
      }
      if (fields.phone !== null) {
        const normalizedPhone =
          canonicalizeCandidatePhone(fields.phone) ??
          filterCandidatePhoneInput(fields.phone);
        changedBefore.phone = current.phone;
        appliedAfter.phone = normalizedPhone;
        setPhone(normalizedPhone);
        clearFieldError("phone");
        appliedCount++;
      }
      if (fields.gender !== null) {
        changedBefore.gender = current.gender;
        appliedAfter.gender = fields.gender as Gender;
        setGender(fields.gender as Gender);
        clearFieldError("gender");
        appliedCount++;
      }
      if (fields.dateOfBirth !== null) {
        changedBefore.dateOfBirth = current.dateOfBirth;
        appliedAfter.dateOfBirth = fields.dateOfBirth;
        setDateOfBirth(fields.dateOfBirth);
        clearFieldError("dateOfBirth");
        appliedCount++;
      }

      if (appliedCount === 0) {
        toast.info(t("candidates.aiParse.noFieldsFound"));
        return;
      }

      setPreviousFormSnapshot(changedBefore);
      setAppliedParsedSnapshot(appliedAfter);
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
    const setters: {
      [K in keyof CandidateFormValues]: (val: CandidateFormValues[K]) => void;
    } = {
      firstName: setFirstName,
      lastName: setLastName,
      displayName: setDisplayName,
      email: setEmail,
      phone: setPhone,
      gender: setGender,
      dateOfBirth: setDateOfBirth,
    };
    const currentValues: CandidateFormValues = {
      firstName,
      lastName,
      displayName,
      email,
      phone,
      gender,
      dateOfBirth,
    };
    (Object.keys(setters) as Array<keyof CandidateFormValues>).forEach(
      (key) => {
        if (
          previousFormSnapshot[key] !== undefined &&
          currentValues[key] === appliedParsedSnapshot?.[key]
        ) {
          (setters[key] as (val: unknown) => void)(previousFormSnapshot[key]);
        }
      },
    );
    setPreviousFormSnapshot(null);
    setAppliedParsedSnapshot(null);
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
    if (applyValidationErrors(errors)) {
      return;
    }
    clearAllErrors();
    const parsedPhone = parseCandidatePhone(phone);
    const submittedValues: CandidateFormValues = { ...formValuesRef.current };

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
      router.push(canViewCandidates ? "/candidates" : "/dashboard");
    } catch (err: unknown) {
      const apiFieldErrors = mapCandidateApiErrors(err, t);
      const currentValues = formValuesRef.current;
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
        setErrorMsg(getApiErrorMessage(err, t, "candidates.createFailed"));
      }
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  return {
    t,
    router,
    isLastFirst,
    isHydrated,
    canManageAiSettings,
    isCvParsingAiEnabled,
    isParsing: parseCvMutation.isPending,
    firstName,
    onFirstNameChange: (val: string) => {
      setFirstName(val);
      clearFieldError("firstName");
    },
    lastName,
    onLastNameChange: (val: string) => {
      setLastName(val);
      clearFieldError("lastName");
    },
    displayName,
    onDisplayNameChange: (val: string) => {
      setDisplayName(val);
      clearFieldError("displayName");
    },
    email,
    onEmailChange: (val: string) => {
      setEmail(val);
      clearFieldError("email");
    },
    onEmailBlur: () => {
      const err = validateCandidateEmailOnBlur(email, t);
      if (err) setFieldError("email", err);
    },
    phone,
    onPhoneChange: (val: string) => {
      setPhone(val);
      clearFieldError("phone");
    },
    onPhoneBlur: () => {
      const err = validateCandidatePhoneOnBlur(phone, t);
      if (err) setFieldError("phone", err);
    },
    gender,
    onGenderChange: (val: Gender | "NOT_SPECIFIED") => {
      setGender(val);
      clearFieldError("gender");
    },
    dateOfBirth,
    onDateOfBirthChange: (val: string) => {
      setDateOfBirth(val);
      clearFieldError("dateOfBirth");
    },
    selectedFile,
    isDragging,
    isPreviewModalOpen,
    setIsPreviewModalOpen,
    fileInputRef,
    parsedBanner,
    duplicateCheck,
    fieldErrors,
    errorMsg,
    isFileError,
    isSubmitting,
    hasRequiredFields,
    isDirty,
    handleDragOver,
    handleDragLeave,
    handleDrop,
    handleFileChange,
    handleRemoveFile,
    handleParseCv,
    handleUndoParse,
    handleSubmit,
  };
}
