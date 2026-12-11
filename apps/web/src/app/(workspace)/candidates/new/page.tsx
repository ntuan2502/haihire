"use client";

import { UserPlus } from "lucide-react";
import { DocumentPreviewModal } from "@/components/applications/document-preview-modal";
import { CandidateCvUploadZone } from "@/components/candidates/candidate-cv-upload-zone";
import { CandidateFormLayout } from "@/components/candidates/candidate-form-layout";
import { useCreateCandidateForm } from "./use-create-candidate-form";

export default function AddCandidatePage() {
  const form = useCreateCandidateForm();
  const { t } = form;

  return (
    <CandidateFormLayout
      idPrefix="candidate-new"
      backHref="/candidates"
      backLabel={`${t("common.back")}: ${t("candidates.title")}`}
      title={t("candidates.addCandidateTitle")}
      subtitle={t("candidates.addCandidateSubtitle")}
      isHydrated={form.isHydrated}
      sidebar={
        <CandidateCvUploadZone
          selectedFile={form.selectedFile}
          isDragging={form.isDragging}
          isFileError={form.isFileError}
          errorMsg={form.errorMsg ?? ""}
          fileInputRef={form.fileInputRef}
          onDragOver={form.handleDragOver}
          onDragLeave={form.handleDragLeave}
          onDrop={form.handleDrop}
          onFileChange={form.handleFileChange}
          onRemoveFile={form.handleRemoveFile}
          isParsing={form.isParsing}
          isAiEnabled={form.isCvParsingAiEnabled}
          canManageAiSettings={form.canManageAiSettings}
          parsedBanner={form.parsedBanner}
          onParseCv={form.handleParseCv}
          onUndoParse={form.handleUndoParse}
          onPreviewFile={() => form.setIsPreviewModalOpen(true)}
        />
      }
      isLastFirst={form.isLastFirst}
      firstName={form.firstName}
      onFirstNameChange={form.onFirstNameChange}
      lastName={form.lastName}
      onLastNameChange={form.onLastNameChange}
      displayName={form.displayName}
      onDisplayNameChange={form.onDisplayNameChange}
      email={form.email}
      onEmailChange={form.onEmailChange}
      onEmailBlur={form.onEmailBlur}
      phone={form.phone}
      onPhoneChange={form.onPhoneChange}
      onPhoneBlur={form.onPhoneBlur}
      gender={form.gender}
      onGenderChange={form.onGenderChange}
      dateOfBirth={form.dateOfBirth}
      onDateOfBirthChange={form.onDateOfBirthChange}
      duplicateCheck={form.duplicateCheck}
      fieldErrors={form.fieldErrors}
      errorMsg={form.isFileError ? "" : (form.errorMsg ?? "")}
      onSubmit={form.handleSubmit}
      onCancel={() => form.router.push("/candidates")}
      isSubmitting={form.isSubmitting}
      submitDisabled={!form.hasRequiredFields || form.isParsing}
      isDirty={form.isDirty}
      submitIcon={<UserPlus className="h-3.5 w-3.5" aria-hidden="true" />}
      submitLabel={
        form.isSubmitting ? t("common.saving") : t("candidates.addCandidate")
      }
    >
      <DocumentPreviewModal
        isOpen={form.isPreviewModalOpen}
        onClose={() => form.setIsPreviewModalOpen(false)}
        document={null}
        localFile={form.selectedFile}
      />
    </CandidateFormLayout>
  );
}
