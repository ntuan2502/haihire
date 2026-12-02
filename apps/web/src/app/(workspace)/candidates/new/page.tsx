"use client";

import {
  useState,
  useRef,
  useEffect,
  type DragEvent,
  type ChangeEvent,
  type FormEvent,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/auth-context";
import { usePermissionState } from "@/hooks/use-has-permission";
import { useAiStatusQuery } from "@/hooks/use-ai-setting-queries";
import {
  useCreateCandidateMutation,
  useDebouncedCandidateDuplicateCheck,
  useParseCandidateCvMutation,
} from "@/hooks/use-queries";
import { CandidateCvPreviewPanel } from "@/components/candidates/candidate-cv-preview-panel";
import { CandidateCvUploadZone } from "@/components/candidates/candidate-cv-upload-zone";
import { CandidateDuplicateAlert } from "@/components/candidates/candidate-duplicate-alert";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { CustomSelect } from "@/components/shared/custom-select";
import type { Gender } from "@/types";
import { ArrowLeft } from "lucide-react";
import { useLocalization } from "@/components/providers/localization-provider";
import { useI18n } from "@/i18n";
import { createCandidateSchema } from "@haihire/shared";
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
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [isPreviewModalOpen, setIsPreviewModalOpen] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const parseRequestIdRef = useRef(0);
  const [previousFormSnapshot, setPreviousFormSnapshot] =
    useState<Partial<CandidateFormValues> | null>(null);
  const [parsedBanner, setParsedBanner] = useState<{ count: number } | null>(
    null,
  );

  useEffect(() => {
    if (
      !selectedFile ||
      typeof window === "undefined" ||
      typeof window.URL?.createObjectURL !== "function"
    ) {
      setPreviewUrl(null);
      return;
    }

    const objectUrl = window.URL.createObjectURL(selectedFile);
    setPreviewUrl(objectUrl);

    return () => {
      if (typeof window.URL?.revokeObjectURL === "function") {
        window.URL.revokeObjectURL(objectUrl);
      }
    };
  }, [selectedFile]);

  // Status & Validation
  const [errorMsg, setErrorMsg] = useState("");
  const [isFileError, setIsFileError] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isHydrated, setIsHydrated] = useState(false);
  const submittingRef = useRef(false);

  useEffect(() => {
    setIsHydrated(true);
  }, []);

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
    setIsPreviewOpen(true);
    setIsPreviewModalOpen(false);
    setSelectedFile(file);
  };

  const handleRemoveFile = () => {
    if (parseCvMutation.isPending) return;
    parseRequestIdRef.current += 1;
    setSelectedFile(null);
    setIsPreviewOpen(false);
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
        appliedCount++;
      }
      if (fields.lastName !== null) {
        changedBefore.lastName = current.lastName;
        setLastName(fields.lastName);
        appliedCount++;
      }
      if (fields.displayName !== null) {
        changedBefore.displayName = current.displayName;
        setDisplayName(fields.displayName);
        appliedCount++;
      }
      if (fields.email !== null) {
        changedBefore.email = current.email;
        setEmail(fields.email);
        appliedCount++;
      }
      if (fields.phone !== null) {
        changedBefore.phone = current.phone;
        setPhone(fields.phone);
        appliedCount++;
      }
      if (fields.gender !== null) {
        changedBefore.gender = current.gender;
        setGender(fields.gender as Gender);
        appliedCount++;
      }
      if (fields.dateOfBirth !== null) {
        changedBefore.dateOfBirth = current.dateOfBirth;
        setDateOfBirth(fields.dateOfBirth);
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

    const validation = createCandidateSchema.safeParse({
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      email: email.trim(),
      phone: phone.trim() || undefined,
    });

    if (!validation.success) {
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
      const firstIssuePath = validation.error.issues[0]?.path;
      if (firstIssuePath?.includes("email")) {
        setErrorMsg(t("candidates.errors.validEmailRequired"));
      } else {
        setErrorMsg(t("candidates.errors.validEmailRequired"));
      }
      return;
    }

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
      if (phone.trim()) formData.append("phone", phone.trim());
      if (user?.organizationId)
        formData.append("organizationId", user.organizationId);

      if (selectedFile) {
        formData.append("resume", selectedFile);
      }

      await createCandidateMutation.mutateAsync(formData);
      toast.success(t("candidates.createSuccessToast"));
      router.push("/candidates");
    } catch (err: unknown) {
      setErrorMsg(getApiErrorMessage(err, t, "candidates.createFailed"));
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex-1 w-full p-4 sm:p-6 space-y-6">
      {/* Back Link */}
      <div>
        <Link
          href="/candidates"
          className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>
            {t("common.back")}: {t("candidates.title")}
          </span>
        </Link>
      </div>

      {/* Page Title */}
      <div>
        <h1 className="text-xl font-semibold text-foreground">
          {t("candidates.addCandidateTitle")}
        </h1>
        <p className="text-xs text-muted-foreground mt-1">
          {t("candidates.addCandidateSubtitle")}
        </p>
      </div>

      {/* Form + Optional Live CV Preview */}
      <div
        className={
          selectedFile && isPreviewOpen
            ? "grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
            : undefined
        }
      >
        <form
          onSubmit={handleSubmit}
          data-hydrated={isHydrated ? "true" : undefined}
          className={
            selectedFile && isPreviewOpen
              ? "space-y-6 lg:col-span-7"
              : "space-y-6"
          }
        >
          {/* CV Upload Dropzone + AI CV Parse */}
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
            isPreviewOpen={isPreviewOpen}
            onTogglePreview={() => setIsPreviewOpen((prev) => !prev)}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {(isLastFirst
              ? [
                  {
                    key: "lastName",
                    label: t("candidates.lastName"),
                    placeholder: t("candidates.placeholders.lastName"),
                    value: lastName,
                    onChange: setLastName,
                  },
                  {
                    key: "firstName",
                    label: t("candidates.firstName"),
                    placeholder: t("candidates.placeholders.firstName"),
                    value: firstName,
                    onChange: setFirstName,
                  },
                ]
              : [
                  {
                    key: "firstName",
                    label: t("candidates.firstName"),
                    placeholder: t("candidates.placeholders.firstName"),
                    value: firstName,
                    onChange: setFirstName,
                  },
                  {
                    key: "lastName",
                    label: t("candidates.lastName"),
                    placeholder: t("candidates.placeholders.lastName"),
                    value: lastName,
                    onChange: setLastName,
                  },
                ]
            ).map((field) => (
              <div key={field.key} className="space-y-1.5">
                <label
                  htmlFor={`candidate-new-${field.key}`}
                  className="text-xs font-medium text-foreground"
                >
                  {field.label} <span className="text-destructive">*</span>
                </label>
                <Input
                  id={`candidate-new-${field.key}`}
                  required
                  placeholder={field.placeholder}
                  value={field.value}
                  onChange={(e) => field.onChange(e.target.value)}
                  className="h-10 text-xs"
                />
              </div>
            ))}
          </div>

          {/* Display Name */}
          <div className="space-y-1.5">
            <label
              htmlFor="candidate-new-displayName"
              className="text-xs font-medium text-foreground"
            >
              {t("candidates.displayName")}{" "}
              <span className="text-[11px] font-normal text-muted-foreground">
                {t("candidates.displayNameHint")}
              </span>
            </label>
            <Input
              id="candidate-new-displayName"
              placeholder={t("candidates.placeholders.displayName")}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="h-10 text-xs"
            />
          </div>

          {/* Email */}
          <div className="space-y-1.5">
            <label
              htmlFor="candidate-new-email"
              className="text-xs font-medium text-foreground"
            >
              {t("candidates.email")}{" "}
              <span className="text-destructive">*</span>
            </label>
            <Input
              id="candidate-new-email"
              type="email"
              required
              placeholder={t("candidates.placeholders.email")}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="h-10 text-xs"
            />
          </div>

          {/* Phone */}
          <div className="space-y-1.5">
            <label
              htmlFor="candidate-new-phone"
              className="text-xs font-medium text-foreground"
            >
              {t("candidates.phone")}
            </label>
            <Input
              id="candidate-new-phone"
              type="tel"
              placeholder={t("candidates.placeholders.phone")}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="h-10 text-xs"
            />
          </div>

          {/* 2 Columns: Gender & Date of Birth */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Gender */}
            <div className="space-y-1.5">
              <label
                htmlFor="candidate-new-gender-trigger"
                className="text-xs font-medium text-foreground"
              >
                {t("candidates.gender")}
              </label>
              <CustomSelect
                id="candidate-new-gender"
                aria-label={t("candidates.gender")}
                value={gender}
                onChange={(val) => setGender(val as Gender | "NOT_SPECIFIED")}
                options={[
                  {
                    value: "NOT_SPECIFIED",
                    label: t("candidates.notSpecified"),
                  },
                  { value: "MALE", label: t("candidates.male") },
                  { value: "FEMALE", label: t("candidates.female") },
                  { value: "OTHER", label: t("candidates.otherGender") },
                ]}
                className="w-full"
                triggerClassName="h-10 text-xs font-normal"
              />
            </div>

            {/* Date of Birth */}
            <div className="space-y-1.5">
              <label
                htmlFor="candidate-new-dob"
                className="text-xs font-medium text-foreground"
              >
                {t("candidates.dateOfBirth")}
              </label>
              <Input
                id="candidate-new-dob"
                type="date"
                placeholder={t("candidates.placeholders.dob")}
                value={dateOfBirth}
                onChange={(e) => setDateOfBirth(e.target.value)}
                className="h-10 text-xs"
              />
            </div>
          </div>

          <CandidateDuplicateAlert result={duplicateCheck} mode="form" />

          {/* Error Message Display */}
          {errorMsg && (
            <div
              id="candidate-new-error"
              role="alert"
              aria-live="assertive"
              className="p-3 rounded-lg bg-destructive/10 border border-destructive/30 text-destructive text-xs font-medium"
            >
              {errorMsg}
            </div>
          )}

          {/* Form Actions */}
          <div className="flex items-center gap-3 pt-2">
            <Button
              type="submit"
              disabled={
                isSubmitting ||
                parseCvMutation.isPending ||
                Boolean(duplicateCheck?.hasBlockingDuplicate)
              }
              className="h-9 px-4 text-xs font-semibold cursor-pointer"
            >
              {isSubmitting ? t("common.saving") : t("candidates.addCandidate")}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => router.push("/candidates")}
              className="h-9 px-4 text-xs font-medium cursor-pointer"
            >
              {t("common.cancel")}
            </Button>
          </div>
        </form>

        {selectedFile && isPreviewOpen && (
          <div className="lg:col-span-5 lg:sticky lg:top-6">
            <CandidateCvPreviewPanel
              file={selectedFile}
              previewUrl={previewUrl}
              isExpanded={isPreviewModalOpen}
              onExpandChange={setIsPreviewModalOpen}
              onHide={() => {
                setIsPreviewModalOpen(false);
                setIsPreviewOpen(false);
              }}
              className="h-[520px] lg:h-[calc(100dvh-9rem)] min-h-[420px]"
            />
          </div>
        )}
      </div>
    </div>
  );
}

export default function AddCandidatePage() {
  return <AddCandidatePageContent />;
}
