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
import { SCREENING_QUESTION_TYPES } from "@haihire/shared";
import { ClipboardPaste, Plus, ShieldCheck, Sparkles } from "lucide-react";
import { useLocalization } from "@/components/providers/localization-provider";
import { Button } from "@/components/ui/button";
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
      isChoiceType={editor.isChoiceType}
      isDraftValid={editor.isDraftValid}
      onCancel={editor.resetEditor}
      onSave={editor.handleSaveEditor}
    />
  );

  return (
    <div className="space-y-6">
      <div>
        <span className="text-[11px] font-semibold text-muted-foreground">
          {t("jobs.wizard.customizeFormTitle")}
        </span>
        <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
          {t("jobs.wizard.customizeFormDesc")}
        </p>
      </div>

      <WizardStepFormStandardFields
        isLastFirst={isLastFirst}
        phoneSetting={phoneSetting}
        setPhoneSetting={setPhoneSetting}
        resumeSetting={resumeSetting}
        setResumeSetting={setResumeSetting}
        coverLetterSetting={coverLetterSetting}
        setCoverLetterSetting={setCoverLetterSetting}
      />

      {/* Section 3: Screening Questions */}
      <div className="space-y-4 bg-card text-card-foreground p-4 sm:p-6 rounded-xl border border-border shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-xs font-semibold text-foreground">
              {t("jobs.wizard.screeningQuestionsTitle")}
            </h3>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              {t("jobs.wizard.screeningQuestionsDesc")}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={editor.handleOpenAiModal}
              className="h-8 text-xs gap-1.5 cursor-pointer"
            >
              <Sparkles
                className="h-3.5 w-3.5 text-primary"
                aria-hidden="true"
              />
              {t("jobs.wizard.aiGenerateBtn")}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => editor.setIsPasteModalOpen(true)}
              className="h-8 text-xs gap-1.5 cursor-pointer"
            >
              <ClipboardPaste className="h-3.5 w-3.5" aria-hidden="true" />
              {t("jobs.wizard.pasteExistingBtn")}
            </Button>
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
          <div className="py-6 border-2 border-dashed border-border rounded-xl flex flex-col items-center justify-center text-center px-4 space-y-2">
            <p className="text-xs text-muted-foreground">
              {t("jobs.wizard.noScreeningQuestions")}
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={editor.openAddEditor}
              className="text-xs font-medium gap-1.5 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              {t("jobs.wizard.addFirstQuestion")}
            </Button>
          </div>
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
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={editor.openAddEditor}
            className="h-8 px-3 text-xs font-medium gap-1.5 w-full sm:w-auto cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            {t("jobs.wizard.addQuestionAction")}
          </Button>
        )}
      </div>

      {/* Bottom Step 2 Actions */}
      <div className="hidden sm:flex flex-wrap items-center justify-between gap-2 pt-2">
        <Button
          type="button"
          variant="ghost"
          onClick={onCancel}
          className="text-xs cursor-pointer"
        >
          {t("common.cancel")}
        </Button>

        <div className="flex items-center gap-2.5">
          <Button
            type="button"
            variant="outline"
            onClick={onBack}
            className="text-xs cursor-pointer"
          >
            {t("common.back")}
          </Button>
          <Button
            type="button"
            onClick={onContinue}
            className="text-xs font-semibold px-6 cursor-pointer"
          >
            {t("jobs.wizard.continueToPublish")}
          </Button>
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
