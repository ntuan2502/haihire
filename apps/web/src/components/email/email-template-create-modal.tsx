"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { MailPlus } from "lucide-react";
import {
  CustomSelect,
  FieldError,
  FormModal,
  focusFirstInvalidField,
} from "@/components/shared";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useI18n, type TranslationKey } from "@/i18n";
import { getApiErrorMessage, mapApiFieldErrors } from "@/lib/api-error";
import {
  DEFAULT_EMAIL_TEMPLATES,
  TEMPLATE_VARIABLES,
  getEmailTemplateTypeOptions,
  type EmailTemplateType,
} from "@/lib/email-templates";

export interface EmailTemplateCreatePayload {
  name: string;
  type: EmailTemplateType;
  subject: string;
  body: string;
  enabled: boolean;
}

export interface EmailTemplateCreateModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (payload: EmailTemplateCreatePayload) => Promise<void>;
  isSubmitting?: boolean;
}

export function EmailTemplateCreateModal({
  isOpen,
  onClose,
  onSubmit,
  isSubmitting = false,
}: EmailTemplateCreateModalProps) {
  const { t } = useI18n();
  const enabledId = useId();
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const focusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [name, setName] = useState("");
  const [type, setType] = useState<EmailTemplateType>("CUSTOM");
  const [subject, setSubject] = useState(
    DEFAULT_EMAIL_TEMPLATES.CUSTOM.subject,
  );
  const [body, setBody] = useState(DEFAULT_EMAIL_TEMPLATES.CUSTOM.body);
  const [enabled, setEnabled] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    name?: string;
    subject?: string;
    body?: string;
  }>({});

  const clearFieldError = (field: "name" | "subject" | "body") => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
    if (formError) setFormError(null);
  };

  useEffect(() => {
    if (isOpen) {
      setName("");
      setType("CUSTOM");
      setSubject(DEFAULT_EMAIL_TEMPLATES.CUSTOM.subject);
      setBody(DEFAULT_EMAIL_TEMPLATES.CUSTOM.body);
      setEnabled(true);
      setFormError(null);
      setFieldErrors({});
    }
  }, [isOpen]);

  useEffect(() => {
    return () => {
      if (focusTimerRef.current) {
        clearTimeout(focusTimerRef.current);
      }
    };
  }, []);

  const handleInsertVariable = (varKey: string) => {
    if (isSubmitting) return;
    const textarea = bodyRef.current;
    if (!textarea) {
      setBody((prev) => `${prev} ${varKey}`);
      return;
    }
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    setBody(body.substring(0, start) + varKey + body.substring(end));
    clearFieldError("body");
    if (focusTimerRef.current) {
      clearTimeout(focusTimerRef.current);
    }
    focusTimerRef.current = setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(start + varKey.length, start + varKey.length);
    }, 0);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setFormError(null);

    const validationErrors: { name?: string; subject?: string; body?: string } =
      {};
    if (!name.trim()) {
      validationErrors.name = t("validation.templateNameRequired");
    }
    if (!subject.trim()) {
      validationErrors.subject = t("validation.emailSubjectRequired");
    }
    if (!body.trim()) {
      validationErrors.body = t("validation.emailBodyRequired");
    }
    if (Object.keys(validationErrors).length > 0) {
      setFieldErrors(validationErrors);
      focusFirstInvalidField(["name", "subject", "body"], validationErrors, {
        name: "new-template-name",
        subject: "new-template-subject",
        body: "new-template-body",
      });
      return;
    }
    setFieldErrors({});

    try {
      await onSubmit({
        name: name.trim(),
        type,
        subject: subject.trim(),
        body,
        enabled,
      });
    } catch (err: unknown) {
      const apiFieldErrors = mapApiFieldErrors<"name" | "subject" | "body">(
        err,
        {
          fieldMap: { name: "name", subject: "subject", body: "body" },
          t,
        },
      );
      if (Object.keys(apiFieldErrors).length > 0) {
        setFieldErrors(apiFieldErrors);
        focusFirstInvalidField(["name", "subject", "body"], apiFieldErrors, {
          name: "new-template-name",
          subject: "new-template-subject",
          body: "new-template-body",
        });
      } else {
        setFormError(getApiErrorMessage(err, t));
      }
    }
  };

  return (
    <FormModal
      isOpen={isOpen}
      onClose={onClose}
      onSubmit={handleSubmit}
      title={t("email.createModalTitle")}
      icon={
        <MailPlus
          className="h-4 w-4 text-foreground shrink-0"
          aria-hidden="true"
        />
      }
      size="md"
      noValidate={true}
      error={formError}
      isSubmitting={isSubmitting}
      submitDisabled={!name.trim() || !subject.trim() || !body.trim()}
      submitLabel={t("email.newTemplateBtn")}
      cancelLabel={t("common.cancel")}
      bodyClassName="space-y-4"
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div className="space-y-1.5">
          <label
            htmlFor="new-template-name"
            className="block text-xs font-medium text-foreground"
          >
            {t("email.templateTitleLabel")}{" "}
            <span className="text-destructive" aria-hidden="true">
              *
            </span>
          </label>
          <Input
            id="new-template-name"
            aria-invalid={Boolean(fieldErrors.name) || undefined}
            aria-describedby={
              fieldErrors.name ? "new-template-name-error" : undefined
            }
            value={name}
            disabled={isSubmitting}
            onChange={(e) => {
              setName(e.target.value);
              clearFieldError("name");
            }}
            placeholder={t("email.templateTitlePlaceholder")}
            className="h-9 text-xs"
            required
          />
          <FieldError id="new-template-name-error" message={fieldErrors.name} />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="new-template-category-trigger"
            className="block text-xs font-medium text-foreground"
          >
            {t("email.templateCategoryLabel")}
          </label>
          <CustomSelect
            id="new-template-category"
            size="sm"
            value={type}
            disabled={isSubmitting}
            onChange={(val) => setType(val as EmailTemplateType)}
            options={getEmailTemplateTypeOptions(t)}
            className="w-full"
            triggerClassName="h-9 text-xs"
          />
        </div>
      </div>

      <label
        htmlFor={enabledId}
        className="flex items-center gap-2.5 cursor-pointer select-none"
      >
        <input
          id={enabledId}
          type="checkbox"
          checked={enabled}
          disabled={isSubmitting}
          onChange={(e) => setEnabled(e.target.checked)}
          className="h-4 w-4 rounded border-input accent-primary focus-visible:ring-ring cursor-pointer disabled:opacity-50"
        />
        <span className="text-xs font-medium text-foreground">
          {t("email.templateEnabledLabel")}
        </span>
      </label>

      <div className="space-y-1.5">
        <label
          htmlFor="new-template-subject"
          className="block text-xs font-medium text-foreground"
        >
          {t("email.subject")}{" "}
          <span className="text-destructive" aria-hidden="true">
            *
          </span>
        </label>
        <Input
          id="new-template-subject"
          aria-invalid={Boolean(fieldErrors.subject) || undefined}
          aria-describedby={
            fieldErrors.subject ? "new-template-subject-error" : undefined
          }
          value={subject}
          disabled={isSubmitting}
          onChange={(e) => {
            setSubject(e.target.value);
            clearFieldError("subject");
          }}
          placeholder={t("email.subjectPlaceholder")}
          className="h-9 text-xs"
          required
        />
        <FieldError
          id="new-template-subject-error"
          message={fieldErrors.subject}
        />
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="new-template-body"
          className="block text-xs font-medium text-foreground"
        >
          {t("email.body")}{" "}
          <span className="text-destructive" aria-hidden="true">
            *
          </span>
        </label>
        <Textarea
          id="new-template-body"
          ref={bodyRef}
          aria-invalid={Boolean(fieldErrors.body) || undefined}
          aria-describedby={
            fieldErrors.body ? "new-template-body-error" : undefined
          }
          value={body}
          disabled={isSubmitting}
          onChange={(e) => {
            setBody(e.target.value);
            clearFieldError("body");
          }}
          rows={8}
          placeholder={t("email.bodyPlaceholder")}
          className="p-3 text-xs font-mono leading-relaxed"
        />
        <FieldError id="new-template-body-error" message={fieldErrors.body} />
      </div>

      <div className="p-3 rounded-lg bg-muted/40 border border-border space-y-2">
        <div className="text-[11px] font-medium text-foreground">
          {t("email.insertVariableHint")}
        </div>
        <div className="flex items-center gap-1.5 flex-wrap">
          {TEMPLATE_VARIABLES.map((v) => (
            <button
              key={v.key}
              type="button"
              disabled={isSubmitting}
              onClick={() => handleInsertVariable(v.key)}
              className="px-2 py-1 rounded-md bg-background border border-border text-[11px] font-medium text-foreground hover:bg-accent hover:text-accent-foreground transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              title={t(v.labelKey as TranslationKey) || v.label}
            >
              {v.key}
            </button>
          ))}
        </div>
      </div>
    </FormModal>
  );
}
