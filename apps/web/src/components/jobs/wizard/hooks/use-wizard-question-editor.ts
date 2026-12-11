"use client";

import { useState, type FormEvent, type KeyboardEvent } from "react";
import {
  AI_GENERATE_DEFAULT_COUNT,
  AI_GENERATE_DEPARTMENT_MAX_LENGTH,
  AI_GENERATE_DESCRIPTION_MAX_LENGTH,
  AI_GENERATE_TITLE_MAX_LENGTH,
  MAX_SCREENING_FILE_QUESTIONS,
  MAX_SCREENING_QUESTIONS,
  SCREENING_QUESTION_MAX_OPTIONS,
  SCREENING_QUESTION_MIN_OPTIONS,
  SCREENING_QUESTION_OPTION_MAX_LENGTH,
  SCREENING_QUESTION_TEXT_MAX_LENGTH,
  extractPlainTextFromHtml,
} from "@haihire/shared";
import {
  useAiStatusQuery,
  useGenerateScreeningQuestionsMutation,
} from "@/hooks/use-queries";
import { getApiErrorMessage } from "@/lib/api-error";
import { toast } from "@/lib/toast";
import { useI18n } from "@/i18n";
import type { ScreeningQuestion, ScreeningQuestionType } from "../types";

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

  const isAtQuestionCap = screeningQuestions.length >= MAX_SCREENING_QUESTIONS;
  const fileUploadCount = screeningQuestions.filter(
    (q) => q.type === "file_upload",
  ).length;
  const editingIsFileUpload = editingId
    ? screeningQuestions.find((q) => q.id === editingId)?.type === "file_upload"
    : false;
  const canUseFileUploadType =
    editingIsFileUpload || fileUploadCount < MAX_SCREENING_FILE_QUESTIONS;

  const isChoiceType =
    draftType === "single_choice" || draftType === "multiple_choice";

  const cleanedDraftOptions = Array.from(
    new Set(
      draftOptions
        .map((opt) => opt.trim().slice(0, SCREENING_QUESTION_OPTION_MAX_LENGTH))
        .filter(Boolean),
    ),
  );

  const isDraftValid =
    draftText.trim().length > 0 &&
    draftText.trim().length <= SCREENING_QUESTION_TEXT_MAX_LENGTH &&
    (Boolean(editingId) || !isAtQuestionCap) &&
    (draftType !== "file_upload" || canUseFileUploadType) &&
    (!isChoiceType ||
      cleanedDraftOptions.length >= SCREENING_QUESTION_MIN_OPTIONS);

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
    if (nextType === "file_upload" && !canUseFileUploadType) {
      return;
    }
    setDraftType(nextType);
    if (
      (nextType === "single_choice" || nextType === "multiple_choice") &&
      draftOptions.length < SCREENING_QUESTION_MIN_OPTIONS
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
      prev.length >= SCREENING_QUESTION_MAX_OPTIONS ? prev : [...prev, ""],
    );
  };

  const handleRemoveOptionRow = (index: number) => {
    setDraftOptions((prev) => {
      if (prev.length <= SCREENING_QUESTION_MIN_OPTIONS) return prev;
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
      draftOptions.length < SCREENING_QUESTION_MAX_OPTIONS
    ) {
      e.preventDefault();
      handleAddOptionRow();
    }
  };

  const handleSaveEditor = () => {
    if (!isDraftValid || (!editingId && isAtQuestionCap)) return;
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
    .map((line) => line.trim().slice(0, SCREENING_QUESTION_TEXT_MAX_LENGTH))
    .filter(Boolean);

  const remainingQuestionSlots = Math.max(
    0,
    MAX_SCREENING_QUESTIONS - screeningQuestions.length,
  );

  const handleImportPaste = (e: FormEvent) => {
    e.preventDefault();
    if (parsedPasteLines.length === 0 || remainingQuestionSlots === 0) return;
    const toImport = parsedPasteLines.slice(0, remainingQuestionSlots);
    if (parsedPasteLines.length > toImport.length) {
      toast.warning(
        t("jobs.wizard.questionCapTruncated", {
          added: toImport.length,
          total: parsedPasteLines.length,
          max: MAX_SCREENING_QUESTIONS,
        }),
      );
    }
    onBulkAddQuestions(
      toImport.map((line) => ({
        text: line,
        type: "short_text",
        required: true,
      })),
    );
    setPasteText("");
    setIsPasteModalOpen(false);
  };

  const plainDescription = extractPlainTextFromHtml(description);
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
      const trimmedDept = department.trim();
      const res = await generateAiMutation.mutateAsync({
        title: jobTitle.trim().slice(0, AI_GENERATE_TITLE_MAX_LENGTH),
        description: plainDescription.slice(
          0,
          AI_GENERATE_DESCRIPTION_MAX_LENGTH,
        ),
        ...(trimmedDept
          ? {
              department: trimmedDept.slice(
                0,
                AI_GENERATE_DEPARTMENT_MAX_LENGTH,
              ),
            }
          : {}),
        ...(experienceLevel.trim()
          ? { experienceLevel: experienceLevel.trim() }
          : {}),
        ...(workplace.trim() ? { workplace: workplace.trim() } : {}),
        language: locale === "en" ? "en" : "vi",
        count: AI_GENERATE_DEFAULT_COUNT,
        existingQuestions: screeningQuestions
          .slice(0, MAX_SCREENING_QUESTIONS)
          .map((q) =>
            q.text.trim().slice(0, SCREENING_QUESTION_TEXT_MAX_LENGTH),
          )
          .filter(Boolean),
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
    const accepted = chosen.slice(0, remainingQuestionSlots);
    if (chosen.length > accepted.length) {
      toast.warning(
        t("jobs.wizard.questionCapTruncated", {
          added: accepted.length,
          total: chosen.length,
          max: MAX_SCREENING_QUESTIONS,
        }),
      );
    }
    onBulkAddQuestions(accepted);
    setIsAiModalOpen(false);
    setAiSuggestions([]);
    setSelectedAiIndices([]);
    setAiError(null);
  };

  return {
    editingId,
    isEditorOpen,
    isAtQuestionCap,
    canUseFileUploadType,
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
