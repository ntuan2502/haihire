"use client";

import { useState, type FormEvent, type KeyboardEvent } from "react";
import {
  useAiStatusQuery,
  useGenerateScreeningQuestionsMutation,
} from "@/hooks/use-ai-setting-queries";
import { getApiErrorMessage } from "@/lib/api-error";
import { useI18n } from "@/i18n";
import type { ScreeningQuestion, ScreeningQuestionType } from "../types";
import { MAX_QUESTION_OPTIONS } from "../wizard-form-question-item";

interface UseWizardQuestionEditorParams {
  jobTitle: string;
  department: string;
  experienceLevel: string;
  workplace: string;
  description: string;
  screeningQuestions: ScreeningQuestion[];
  onAddQuestion: (q: Omit<ScreeningQuestion, "id">) => void;
  onUpdateQuestion: (id: string, patch: Omit<ScreeningQuestion, "id">) => void;
  onBulkAddQuestions: (items: Array<Omit<ScreeningQuestion, "id">>) => void;
}

export function useWizardQuestionEditor({
  jobTitle,
  department,
  experienceLevel,
  workplace,
  description,
  screeningQuestions,
  onAddQuestion,
  onUpdateQuestion,
  onBulkAddQuestions,
}: UseWizardQuestionEditorParams) {
  const { t, locale } = useI18n();
  const { data: aiStatus } = useAiStatusQuery();
  const generateAiMutation = useGenerateScreeningQuestionsMutation();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [draftText, setDraftText] = useState("");
  const [draftType, setDraftType] =
    useState<ScreeningQuestionType>("short_text");
  const [draftRequired, setDraftRequired] = useState(true);
  const [draftOptions, setDraftOptions] = useState<string[]>(["", ""]);

  const [isPasteModalOpen, setIsPasteModalOpen] = useState(false);
  const [pasteText, setPasteText] = useState("");

  const [isAiModalOpen, setIsAiModalOpen] = useState(false);
  const [aiSuggestions, setAiSuggestions] = useState<
    Array<Omit<ScreeningQuestion, "id">>
  >([]);
  const [selectedAiIndices, setSelectedAiIndices] = useState<number[]>([]);
  const [aiError, setAiError] = useState<string | null>(null);

  const isChoiceType =
    draftType === "single_choice" || draftType === "multiple_choice";

  const cleanedDraftOptions = Array.from(
    new Set(draftOptions.map((opt) => opt.trim()).filter(Boolean)),
  );

  const isDraftValid =
    draftText.trim().length > 0 &&
    (!isChoiceType || cleanedDraftOptions.length >= 2);

  const resetEditor = () => {
    setIsEditorOpen(false);
    setEditingId(null);
    setDraftText("");
    setDraftType("short_text");
    setDraftRequired(true);
    setDraftOptions(["", ""]);
  };

  const openAddEditor = () => {
    setEditingId(null);
    setDraftText("");
    setDraftType("short_text");
    setDraftRequired(true);
    setDraftOptions(["", ""]);
    setIsEditorOpen(true);
  };

  const openEditEditor = (question: ScreeningQuestion) => {
    setEditingId(question.id);
    setDraftText(question.text);
    setDraftType(question.type);
    setDraftRequired(question.required);
    setDraftOptions(
      question.options && question.options.length >= 2
        ? [...question.options]
        : question.options && question.options.length === 1
          ? [...question.options, ""]
          : ["", ""],
    );
    setIsEditorOpen(true);
  };

  const handleSelectDraftType = (nextType: ScreeningQuestionType) => {
    setDraftType(nextType);
    if (
      (nextType === "single_choice" || nextType === "multiple_choice") &&
      draftOptions.length < 2
    ) {
      setDraftOptions(["", ""]);
    }
  };

  const handleChangeOption = (index: number, value: string) => {
    setDraftOptions((prev) =>
      prev.map((item, idx) => (idx === index ? value : item)),
    );
  };

  const handleAddOptionRow = () => {
    setDraftOptions((prev) =>
      prev.length >= MAX_QUESTION_OPTIONS ? prev : [...prev, ""],
    );
  };

  const handleRemoveOptionRow = (index: number) => {
    setDraftOptions((prev) => {
      if (prev.length <= 2) return prev;
      return prev.filter((_, idx) => idx !== index);
    });
  };

  const handleOptionInputKeyDown = (
    e: KeyboardEvent<HTMLInputElement>,
    index: number,
  ) => {
    if (
      e.key === "Enter" &&
      index === draftOptions.length - 1 &&
      draftOptions.length < MAX_QUESTION_OPTIONS
    ) {
      e.preventDefault();
      handleAddOptionRow();
    }
  };

  const handleSaveEditor = () => {
    if (!isDraftValid) return;
    const payload: Omit<ScreeningQuestion, "id"> = {
      text: draftText.trim(),
      type: draftType,
      required: draftRequired,
      ...(isChoiceType ? { options: cleanedDraftOptions } : {}),
    };
    if (editingId) {
      onUpdateQuestion(editingId, payload);
    } else {
      onAddQuestion(payload);
    }
    resetEditor();
  };

  const parsedPasteLines = pasteText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const handleImportPaste = (e: FormEvent) => {
    e.preventDefault();
    if (parsedPasteLines.length === 0) return;
    onBulkAddQuestions(
      parsedPasteLines.map((line) => ({
        text: line,
        type: "short_text",
        required: true,
      })),
    );
    setPasteText("");
    setIsPasteModalOpen(false);
  };

  const plainDescription = description
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const hasJobDetailsForAi =
    jobTitle.trim().length > 0 && plainDescription.length > 0;

  const runAiGeneration = async () => {
    if (!hasJobDetailsForAi) {
      setAiError(t("jobs.wizard.aiMissingJobDetails"));
      return;
    }
    setAiError(null);
    setAiSuggestions([]);
    setSelectedAiIndices([]);
    try {
      const res = await generateAiMutation.mutateAsync({
        title: jobTitle.trim(),
        description: plainDescription,
        ...(department.trim() ? { department: department.trim() } : {}),
        ...(experienceLevel.trim()
          ? { experienceLevel: experienceLevel.trim() }
          : {}),
        ...(workplace.trim() ? { workplace: workplace.trim() } : {}),
        language: locale === "en" ? "en" : "vi",
        count: 5,
        existingQuestions: screeningQuestions.map((q) => q.text),
      });
      setAiSuggestions(res.questions);
      setSelectedAiIndices(res.questions.map((_, i) => i));
    } catch (err: unknown) {
      setAiError(getApiErrorMessage(err, t, "errors.AI_GENERATION_FAILED"));
    }
  };

  const isQuestionsAiEnabled = Boolean(
    aiStatus?.features?.SCREENING_QUESTIONS?.enabled ?? aiStatus?.enabled,
  );

  const handleOpenAiModal = () => {
    setIsAiModalOpen(true);
    if (isQuestionsAiEnabled) {
      void runAiGeneration();
    }
  };

  const handleToggleAiSuggestion = (index: number) => {
    setSelectedAiIndices((prev) =>
      prev.includes(index) ? prev.filter((i) => i !== index) : [...prev, index],
    );
  };

  const handleConfirmAiSuggestions = (e: FormEvent) => {
    e.preventDefault();
    const chosen = selectedAiIndices
      .map((i) => aiSuggestions[i])
      .filter(Boolean);
    if (chosen.length === 0) return;
    onBulkAddQuestions(chosen);
    setIsAiModalOpen(false);
    setAiSuggestions([]);
    setSelectedAiIndices([]);
    setAiError(null);
  };

  return {
    editingId,
    isEditorOpen,
    draftText,
    setDraftText,
    draftType,
    draftRequired,
    setDraftRequired,
    draftOptions,
    isChoiceType,
    isDraftValid,
    resetEditor,
    openAddEditor,
    openEditEditor,
    handleSelectDraftType,
    handleChangeOption,
    handleAddOptionRow,
    handleRemoveOptionRow,
    handleOptionInputKeyDown,
    handleSaveEditor,
    isPasteModalOpen,
    setIsPasteModalOpen,
    pasteText,
    setPasteText,
    parsedPasteCount: parsedPasteLines.length,
    handleImportPaste,
    isAiModalOpen,
    setIsAiModalOpen,
    aiSuggestions,
    selectedAiIndices,
    aiError,
    isGeneratingAi: generateAiMutation.isPending,
    isQuestionsAiEnabled,
    hasJobDetailsForAi,
    handleOpenAiModal,
    handleToggleAiSuggestion,
    handleConfirmAiSuggestions,
    runAiGeneration,
  };
}
