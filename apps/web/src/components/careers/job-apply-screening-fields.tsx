"use client";

import {
  MAX_RESUME_FILE_SIZE_MB,
  SCREENING_ANSWER_TEXT_MAX_LENGTH,
  formatNumberWithSeparators,
  formatNumericInputWithSeparators,
  getLocaleDecimalSeparator,
  type ScreeningAnswerValue,
  type ScreeningQuestion,
} from "@haihire/shared";
import { FileText, UploadCloud, X } from "lucide-react";
import { FieldError } from "@/components/shared";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useI18n } from "@/i18n";
import { formatFileSize } from "@/lib/utils";
import { cn } from "cn";
import type { PublicApplicationFieldErrors } from "./job-apply-helpers";

interface JobApplyScreeningFieldsProps {
  screeningQuestions: ScreeningQuestion[];
  screeningAnswers: Record<string, ScreeningAnswerValue>;
  setScreeningAnswers: (
    updater: (
      prev: Record<string, ScreeningAnswerValue>,
    ) => Record<string, ScreeningAnswerValue>,
  ) => void;
  screeningFiles: Record<string, File | null>;
  screeningFileErrors: Record<string, string | null>;
  fieldErrors?: PublicApplicationFieldErrors;
  onClearFieldError?: (questionId: string) => void;
  onValidateAndSetScreeningFile: (questionId: string, file?: File) => void;
  onClearScreeningFile: (questionId: string) => void;
  onToggleMultiOption: (questionId: string, option: string) => void;
  disabled?: boolean;
  idPrefix?: string;
}

export function JobApplyScreeningFields({
  screeningQuestions,
  screeningAnswers,
  setScreeningAnswers,
  screeningFiles,
  screeningFileErrors,
  fieldErrors = {},
  onClearFieldError,
  onValidateAndSetScreeningFile,
  onClearScreeningFile,
  onToggleMultiOption,
  disabled = false,
  idPrefix = "career",
}: JobApplyScreeningFieldsProps) {
  const { t, locale } = useI18n();
  const decimalSeparator = getLocaleDecimalSeparator(locale);

  if (screeningQuestions.length === 0) return null;

  return (
    <div className="space-y-4 pt-6 border-t border-border/70">
      <h3 className="text-sm font-semibold text-foreground">
        {t("careers.screeningSectionTitle")}
      </h3>

      <div className="space-y-4">
        {screeningQuestions.map((q, index) => {
          const val = screeningAnswers[q.id];
          const fieldId = `${idPrefix}-q-${q.id}`;
          const questionError = fieldErrors[`screening:${q.id}`];
          const errorId = `${fieldId}-error`;
          const isGroupField =
            q.type === "yes_no" ||
            q.type === "single_choice" ||
            q.type === "multiple_choice";

          const questionLabelContent = (
            <>
              <span className="text-xs font-mono text-muted-foreground tabular-nums shrink-0">
                {String(index + 1).padStart(2, "0")}.
              </span>
              <span>
                {q.text}{" "}
                {q.required ? (
                  <span className="text-destructive" aria-hidden="true">
                    *
                  </span>
                ) : (
                  <span className="text-muted-foreground font-normal">
                    ({t("jobs.wizard.optionalOption")})
                  </span>
                )}
              </span>
            </>
          );

          const renderControl = () => {
            if (q.type === "yes_no") {
              return (
                <div className="grid grid-cols-2 @sm:inline-grid @sm:grid-cols-2 gap-2.5 max-w-xs">
                  {[
                    { optionValue: true, label: t("common.yes") },
                    { optionValue: false, label: t("common.no") },
                  ].map((item) => {
                    const selected = val === item.optionValue;
                    return (
                      <label
                        key={String(item.optionValue)}
                        className={cn(
                          "inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors",
                          disabled
                            ? "cursor-not-allowed opacity-80"
                            : "cursor-pointer",
                          selected
                            ? "border-primary bg-primary/5 text-foreground"
                            : "border-border bg-background text-muted-foreground hover:border-border/80 hover:text-foreground",
                        )}
                      >
                        <input
                          type="radio"
                          name={fieldId}
                          required={Boolean(q.required)}
                          disabled={disabled}
                          checked={selected}
                          onChange={() => {
                            onClearFieldError?.(q.id);
                            setScreeningAnswers((prev) => ({
                              ...prev,
                              [q.id]: item.optionValue,
                            }));
                          }}
                          className="h-3.5 w-3.5 accent-primary shrink-0"
                        />
                        <span>{item.label}</span>
                      </label>
                    );
                  })}
                </div>
              );
            }

            if (q.type === "single_choice") {
              return (
                <div className="space-y-2">
                  {(q.options ?? []).map((opt) => {
                    const selected = val === opt;
                    return (
                      <label
                        key={opt}
                        className={cn(
                          "flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 text-xs transition-colors",
                          disabled
                            ? "cursor-not-allowed opacity-80"
                            : "cursor-pointer",
                          selected
                            ? "border-primary bg-primary/5 text-foreground font-medium"
                            : "border-border bg-background text-foreground hover:border-border/80",
                        )}
                      >
                        <input
                          type="radio"
                          name={fieldId}
                          required={Boolean(q.required)}
                          disabled={disabled}
                          checked={selected}
                          onChange={() => {
                            onClearFieldError?.(q.id);
                            setScreeningAnswers((prev) => ({
                              ...prev,
                              [q.id]: opt,
                            }));
                          }}
                          className="h-4 w-4 shrink-0 mt-0.5 accent-primary"
                        />
                        <span>{opt}</span>
                      </label>
                    );
                  })}
                </div>
              );
            }

            if (q.type === "multiple_choice") {
              return (
                <div className="space-y-2">
                  {(q.options ?? []).map((opt) => {
                    const selectedList = Array.isArray(val) ? val : [];
                    const selected = selectedList.includes(opt);
                    return (
                      <label
                        key={opt}
                        className={cn(
                          "flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 text-xs transition-colors",
                          disabled
                            ? "cursor-not-allowed opacity-80"
                            : "cursor-pointer",
                          selected
                            ? "border-primary bg-primary/5 text-foreground font-medium"
                            : "border-border bg-background text-foreground hover:border-border/80",
                        )}
                      >
                        <input
                          type="checkbox"
                          disabled={disabled}
                          checked={selected}
                          onChange={() => {
                            onClearFieldError?.(q.id);
                            onToggleMultiOption(q.id, opt);
                          }}
                          className="h-4 w-4 shrink-0 mt-0.5 accent-primary"
                        />
                        <span>{opt}</span>
                      </label>
                    );
                  })}
                </div>
              );
            }

            return null;
          };

          if (isGroupField) {
            return (
              <fieldset
                key={q.id}
                aria-required={q.required || undefined}
                aria-invalid={Boolean(questionError) || undefined}
                aria-describedby={questionError ? errorId : undefined}
                className={cn(
                  "rounded-xl border bg-muted/20 p-4 space-y-3",
                  questionError ? "border-destructive" : "border-border/70",
                )}
              >
                <legend
                  id={fieldId}
                  className="flex items-baseline gap-2 text-sm font-medium text-foreground leading-snug float-left w-full mb-3"
                >
                  {questionLabelContent}
                </legend>
                <div className="clear-both">{renderControl()}</div>
                <FieldError id={errorId} message={questionError} />
              </fieldset>
            );
          }

          const effectiveFileError =
            screeningFileErrors[q.id] || questionError || null;

          return (
            <div
              key={q.id}
              className={cn(
                "rounded-xl border bg-muted/20 p-4 space-y-3",
                questionError ? "border-destructive" : "border-border/70",
              )}
            >
              {/* Direct-child <label htmlFor="career-q-..."> preserved for E2E & a11y */}
              <label
                htmlFor={fieldId}
                className="flex items-baseline gap-2 text-sm font-medium text-foreground leading-snug"
              >
                {questionLabelContent}
              </label>

              {q.type === "long_text" ? (
                <div className="space-y-1">
                  <Textarea
                    id={fieldId}
                    rows={3}
                    maxLength={SCREENING_ANSWER_TEXT_MAX_LENGTH}
                    required={Boolean(q.required)}
                    aria-required={q.required || undefined}
                    disabled={disabled}
                    aria-invalid={Boolean(questionError) || undefined}
                    aria-describedby={questionError ? errorId : undefined}
                    placeholder={t("jobs.wizard.answerPlaceholder")}
                    value={typeof val === "string" ? val : ""}
                    onChange={(e) => {
                      onClearFieldError?.(q.id);
                      setScreeningAnswers((prev) => ({
                        ...prev,
                        [q.id]: e.target.value,
                      }));
                    }}
                    className="w-full p-3 text-xs rounded-md bg-background resize-y disabled:cursor-not-allowed disabled:opacity-80"
                  />
                  <div className="flex justify-end">
                    <span className="text-[10px] text-muted-foreground tabular-nums">
                      {t("careers.screeningAnswerCharsCount", {
                        count: formatNumberWithSeparators(
                          typeof val === "string" ? val.length : 0,
                          { locale },
                        ),
                        max: formatNumberWithSeparators(
                          SCREENING_ANSWER_TEXT_MAX_LENGTH,
                          { locale },
                        ),
                      })}
                    </span>
                  </div>
                </div>
              ) : q.type === "number" ? (
                <Input
                  id={fieldId}
                  type="text"
                  inputMode="decimal"
                  data-field-type="number"
                  required={Boolean(q.required)}
                  aria-required={q.required || undefined}
                  disabled={disabled}
                  aria-invalid={Boolean(questionError) || undefined}
                  aria-describedby={questionError ? errorId : undefined}
                  placeholder={t("careers.numberAnswerPlaceholder")}
                  value={
                    typeof val === "string"
                      ? val
                      : typeof val === "number"
                        ? formatNumberWithSeparators(val, { decimalSeparator })
                        : ""
                  }
                  onChange={(e) => {
                    onClearFieldError?.(q.id);
                    const formatted = formatNumericInputWithSeparators(
                      e.target.value,
                      {
                        allowDecimal: true,
                        allowNegative: true,
                        allowExponent: true,
                        decimalSeparator,
                      },
                    );
                    setScreeningAnswers((prev) => ({
                      ...prev,
                      [q.id]: formatted,
                    }));
                  }}
                  className="h-10 @sm:max-w-xs text-xs rounded-md bg-background font-mono tabular-nums disabled:cursor-not-allowed disabled:opacity-80"
                />
              ) : q.type === "date" ? (
                <Input
                  id={fieldId}
                  type="date"
                  required={Boolean(q.required)}
                  aria-required={q.required || undefined}
                  disabled={disabled}
                  aria-invalid={Boolean(questionError) || undefined}
                  aria-describedby={questionError ? errorId : undefined}
                  value={typeof val === "string" ? val : ""}
                  onChange={(e) => {
                    onClearFieldError?.(q.id);
                    setScreeningAnswers((prev) => ({
                      ...prev,
                      [q.id]: e.target.value,
                    }));
                  }}
                  className="h-10 @sm:max-w-xs text-xs rounded-md bg-background disabled:cursor-not-allowed disabled:opacity-80"
                />
              ) : q.type === "url" ? (
                <Input
                  id={fieldId}
                  type="url"
                  maxLength={SCREENING_ANSWER_TEXT_MAX_LENGTH}
                  required={Boolean(q.required)}
                  aria-required={q.required || undefined}
                  disabled={disabled}
                  aria-invalid={Boolean(questionError) || undefined}
                  aria-describedby={questionError ? errorId : undefined}
                  placeholder={t("careers.urlAnswerPlaceholder")}
                  value={typeof val === "string" ? val : ""}
                  onChange={(e) => {
                    onClearFieldError?.(q.id);
                    setScreeningAnswers((prev) => ({
                      ...prev,
                      [q.id]: e.target.value,
                    }));
                  }}
                  className="h-10 text-xs rounded-md bg-background disabled:cursor-not-allowed disabled:opacity-80"
                />
              ) : q.type === "file_upload" ? (
                <div className="space-y-1.5">
                  <input
                    id={fieldId}
                    type="file"
                    accept=".pdf"
                    required={Boolean(q.required)}
                    aria-required={q.required || undefined}
                    aria-invalid={Boolean(effectiveFileError) || undefined}
                    aria-describedby={effectiveFileError ? errorId : undefined}
                    disabled={disabled}
                    onChange={(e) => {
                      onClearFieldError?.(q.id);
                      onValidateAndSetScreeningFile(q.id, e.target.files?.[0]);
                    }}
                    className="sr-only peer"
                    aria-label={q.text}
                  />
                  {screeningFiles[q.id] ? (
                    <div className="p-3 rounded-lg border border-primary/25 bg-primary/10 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <FileText
                          className="h-4 w-4 text-primary shrink-0"
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-foreground truncate">
                            {screeningFiles[q.id]?.name}
                          </p>
                          <p className="text-[10px] text-muted-foreground">
                            {formatFileSize(screeningFiles[q.id]?.size)}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => onClearScreeningFile(q.id)}
                        aria-label={t("common.delete")}
                        className="h-7 w-7 rounded-md hover:bg-accent text-muted-foreground hover:text-foreground flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  ) : (
                    <label
                      htmlFor={fieldId}
                      className={cn(
                        "border border-dashed rounded-lg p-3.5 text-center transition-colors bg-background flex items-center justify-center gap-2 text-xs text-muted-foreground peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:border-primary",
                        disabled
                          ? "cursor-not-allowed opacity-80 pointer-events-none"
                          : "cursor-pointer hover:border-primary hover:text-foreground",
                        effectiveFileError
                          ? "border-destructive"
                          : "border-border",
                      )}
                    >
                      <UploadCloud
                        className="h-4 w-4 shrink-0"
                        aria-hidden="true"
                      />
                      <span>
                        {t("careers.uploadScreeningPdf", {
                          size: MAX_RESUME_FILE_SIZE_MB,
                        })}
                      </span>
                    </label>
                  )}
                  <FieldError id={errorId} message={effectiveFileError} />
                </div>
              ) : (
                <Input
                  id={fieldId}
                  type="text"
                  maxLength={SCREENING_ANSWER_TEXT_MAX_LENGTH}
                  required={Boolean(q.required)}
                  aria-required={q.required || undefined}
                  disabled={disabled}
                  aria-invalid={Boolean(questionError) || undefined}
                  aria-describedby={questionError ? errorId : undefined}
                  placeholder={t("jobs.wizard.answerPlaceholder")}
                  value={typeof val === "string" ? val : ""}
                  onChange={(e) => {
                    onClearFieldError?.(q.id);
                    setScreeningAnswers((prev) => ({
                      ...prev,
                      [q.id]: e.target.value,
                    }));
                  }}
                  className="h-10 text-xs rounded-md bg-background disabled:cursor-not-allowed disabled:opacity-80"
                />
              )}
              {q.type !== "file_upload" && (
                <FieldError id={errorId} message={questionError} />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
