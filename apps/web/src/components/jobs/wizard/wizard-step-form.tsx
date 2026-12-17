"use client";

import { useId } from "react";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import {
  MAX_SCREENING_QUESTIONS,
  SCREENING_QUESTION_TYPES,
} from "@haihire/shared";
import {
  ClipboardPaste,
  HelpCircle,
  Plus,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useLocalization } from "@/components/providers";
import { AppButton, EmptySectionState } from "@/components/shared";
import { useHasPermission } from "@/hooks/use-has-permission";
import { useI18n } from "@/i18n";
import { useWizardQuestionEditor } from "./hooks/use-wizard-question-editor";
import type { ApplicationFormFieldMode, ScreeningQuestion } from "./types";
import {
  WizardAiQuestionsModal,
  WizardPasteQuestionsModal,
} from "./wizard-form-modals";
import { WizardQuestionEditorCard } from "./wizard-form-question-editor";
import {
  QUESTION_TYPE_ICONS,
  SortableScreeningQuestionItem,
} from "./wizard-form-question-item";
import { WizardStepFormStandardFields } from "./wizard-step-form-standard-fields";

interface WizardStepFormProps {
  jobTitle?: string;
  department?: string;
  experienceLevel?: string;
  workplace?: string;
  description?: string;
  phoneSetting: ApplicationFormFieldMode;
  setPhoneSetting: (s: ApplicationFormFieldMode) => void;
  resumeSetting: ApplicationFormFieldMode;
  setResumeSetting: (s: ApplicationFormFieldMode) => void;
  coverLetterSetting: ApplicationFormFieldMode;
  setCoverLetterSetting: (s: ApplicationFormFieldMode) => void;
  screeningQuestions: ScreeningQuestion[];
  onAddQuestion: (q: Omit<ScreeningQuestion, "id">) => void;
  onUpdateQuestion: (id: string, patch: Omit<ScreeningQuestion, "id">) => void;
  onBulkAddQuestions: (items: Array<Omit<ScreeningQuestion, "id">>) => void;
  onReorderQuestions: (activeId: string, overId: string) => void;
  onRemoveQuestion: (id: string) => void;
  onCancel: () => void;
  onBack: () => void;
  onContinue: () => void;
}

export function WizardStepForm({
  jobTitle = "",
  department = "",
  experienceLevel = "",
  workplace = "",
  description = "",
  phoneSetting,
  setPhoneSetting,
  resumeSetting,
  setResumeSetting,
  coverLetterSetting,
  setCoverLetterSetting,
  screeningQuestions,
  onAddQuestion,
  onUpdateQuestion,
  onBulkAddQuestions,
  onReorderQuestions,
  onRemoveQuestion,
  onCancel,
  onBack,
  onContinue,
}: WizardStepFormProps) {
  const { t } = useI18n();
  const { localization } = useLocalization();
  const isLastFirst = localization.nameDisplayOrder === "LAST_FIRST";
  const dndContextId = useId();
  const questionInputId = useId();
  const canManageIntegrations = useHasPermission(
    "settings:manage_integrations",
  );

  const editor = useWizardQuestionEditor({
    jobTitle,
    department,
    experienceLevel,
    workplace,
    description,
    screeningQuestions,
    onAddQuestion,
    onUpdateQuestion,
    onBulkAddQuestions,
  });

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 5 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    onReorderQuestions(String(active.id), String(over.id));
  };

  const questionTypeOptions = SCREENING_QUESTION_TYPES.map((typeKey) => ({
    value: typeKey,
    label: t(`jobs.wizard.questionTypes.${typeKey}`),
    icon: QUESTION_TYPE_ICONS[typeKey],
    disabled: typeKey === "file_upload" && !editor.canUseFileUploadType,
  }));

  const renderQuestionEditor = () => (
    <WizardQuestionEditorCard
      questionInputId={questionInputId}
      editingId={editor.editingId}
      draftText={editor.draftText}
      setDraftText={editor.setDraftText}
      draftType={editor.draftType}
      onSelectDraftType={editor.handleSelectDraftType}
      draftRequired={editor.draftRequired}
      setDraftRequired={editor.setDraftRequired}
      draftOptions={editor.draftOptions}
      onChangeOption={editor.handleChangeOption}
      onRemoveOptionRow={editor.handleRemoveOptionRow}
      onAddOptionRow={editor.handleAddOptionRow}
      onOptionInputKeyDown={editor.handleOptionInputKeyDown}
      questionTypeOptions={questionTypeOptions}
      canUseFileUploadType={editor.canUseFileUploadType}
      isChoiceType={editor.isChoiceType}
      isDraftValid={editor.isDraftValid}
      onCancel={editor.resetEditor}
      onSave={editor.handleSaveEditor}
    />
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-foreground">
          {t("jobs.wizard.customizeFormTitle")}
        </h1>
        <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
          {t("jobs.wizard.customizeFormDesc")}
        </p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-5 space-y-5 xl:sticky xl:top-6">
          <WizardStepFormStandardFields
            isLastFirst={isLastFirst}
            phoneSetting={phoneSetting}
            setPhoneSetting={setPhoneSetting}
            resumeSetting={resumeSetting}
            setResumeSetting={setResumeSetting}
            coverLetterSetting={coverLetterSetting}
            setCoverLetterSetting={setCoverLetterSetting}
          />
        </div>

        {/* Section 3: Screening Questions */}
        <div className="xl:col-span-7 space-y-4 bg-card text-card-foreground p-4 sm:p-6 rounded-xl border border-border shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-xs font-semibold text-foreground">
                {t("jobs.wizard.screeningQuestionsTitle")}
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                {t("jobs.wizard.screeningQuestionsDesc")}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <AppButton
                type="button"
                variant="outline"
                icon={Sparkles}
                disabled={editor.isAtQuestionCap || editor.isEditorOpen}
                onClick={editor.handleOpenAiModal}
              >
                {t("jobs.wizard.aiGenerateBtn")}
              </AppButton>
              <AppButton
                type="button"
                variant="outline"
                icon={ClipboardPaste}
                disabled={editor.isAtQuestionCap || editor.isEditorOpen}
                onClick={() => editor.setIsPasteModalOpen(true)}
              >
                {t("jobs.wizard.pasteExistingBtn")}
              </AppButton>
            </div>
          </div>

          <div className="flex items-start gap-2.5 rounded-lg border border-border/80 bg-muted/35 px-3.5 py-2.5 text-xs text-muted-foreground">
            <ShieldCheck
              className="h-4 w-4 text-primary shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <p className="leading-relaxed">{t("jobs.wizard.aiSafetyBanner")}</p>
          </div>

          {screeningQuestions.length === 0 && !editor.isEditorOpen ? (
            <EmptySectionState
              icon={HelpCircle}
              title={t("jobs.wizard.noScreeningQuestions")}
              action={
                <AppButton
                  type="button"
                  variant="outline"
                  icon={Plus}
                  onClick={editor.openAddEditor}
                >
                  {t("jobs.wizard.addFirstQuestion")}
                </AppButton>
              }
            />
          ) : (
            screeningQuestions.length > 0 && (
              <DndContext
                id={dndContextId}
                sensors={sensors}
                collisionDetection={closestCenter}
                onDragEnd={handleDragEnd}
              >
                <SortableContext
                  items={screeningQuestions.map((q) => q.id)}
                  strategy={verticalListSortingStrategy}
                >
                  <div className="space-y-2.5">
                    {screeningQuestions.map((q, idx) => (
                      <SortableScreeningQuestionItem
                        key={q.id}
                        question={q}
                        index={idx}
                        isEditing={
                          editor.isEditorOpen && editor.editingId === q.id
                        }
                        typeLabel={t(`jobs.wizard.questionTypes.${q.type}`)}
                        mandatoryLabel={t("jobs.wizard.mandatoryBadge")}
                        optionalLabel={t("jobs.wizard.optionalBadge")}
                        dragLabel={t("jobs.wizard.dragToReorder")}
                        editLabel={t("jobs.wizard.editQuestion")}
                        deleteLabel={t("jobs.wizard.deleteQuestion")}
                        editorContent={
                          editor.isEditorOpen && editor.editingId === q.id
                            ? renderQuestionEditor()
                            : null
                        }
                        onEdit={() => editor.openEditEditor(q)}
                        onDelete={() => {
                          if (editor.editingId === q.id) editor.resetEditor();
                          onRemoveQuestion(q.id);
                        }}
                      />
                    ))}
                  </div>
                </SortableContext>
              </DndContext>
            )
          )}

          {editor.isEditorOpen &&
            editor.editingId === null &&
            renderQuestionEditor()}

          {!editor.isEditorOpen && screeningQuestions.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <AppButton
                type="button"
                variant="outline"
                icon={Plus}
                disabled={editor.isAtQuestionCap}
                onClick={editor.openAddEditor}
                className="w-full sm:w-auto"
              >
                {t("jobs.wizard.addQuestionAction")}
              </AppButton>
              {editor.isAtQuestionCap && (
                <span className="text-xs text-amber-600 dark:text-amber-400">
                  {t("validation.screeningMaxQuestions", {
                    max: MAX_SCREENING_QUESTIONS,
                  })}
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Step 2 Actions */}
      <div className="hidden sm:flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-border">
        <AppButton
          type="button"
          variant="ghost"
          onClick={onCancel}
          className="text-muted-foreground hover:text-foreground"
        >
          {t("common.cancel")}
        </AppButton>
        <div className="flex flex-wrap items-center gap-2.5">
          <AppButton type="button" variant="outline" onClick={onBack}>
            {t("common.back")}
          </AppButton>
          <AppButton type="button" onClick={onContinue}>
            {t("common.next")}
          </AppButton>
        </div>
      </div>

      <WizardPasteQuestionsModal
        isOpen={editor.isPasteModalOpen}
        onClose={() => editor.setIsPasteModalOpen(false)}
        pasteText={editor.pasteText}
        setPasteText={editor.setPasteText}
        parsedCount={editor.parsedPasteCount}
        onSubmit={editor.handleImportPaste}
      />

      <WizardAiQuestionsModal
        isOpen={editor.isAiModalOpen}
        onClose={() => editor.setIsAiModalOpen(false)}
        onSubmit={editor.handleConfirmAiSuggestions}
        isQuestionsAiEnabled={editor.isQuestionsAiEnabled}
        canManageIntegrations={canManageIntegrations}
        isGenerating={editor.isGeneratingAi}
        aiError={editor.aiError}
        hasJobDetailsForAi={editor.hasJobDetailsForAi}
        aiSuggestions={editor.aiSuggestions}
        selectedAiIndices={editor.selectedAiIndices}
        onToggleSuggestion={editor.handleToggleAiSuggestion}
        onRegenerate={() => void editor.runAiGeneration()}
      />
    </div>
  );
}
