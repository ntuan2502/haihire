"use client";

import type { RefObject } from "react";
import { Copy, Eye, Lock, RotateCcw, Save, Trash2 } from "lucide-react";
import {
  EMAIL_BODY_MAX_LENGTH,
  EMAIL_SUBJECT_MAX_LENGTH,
  EMAIL_TEMPLATE_NAME_MAX_LENGTH,
} from "@haihire/shared";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { AppButton, CustomSelect, ToggleSwitch } from "@/components/shared";
import { useI18n } from "@/i18n";
import { EmailVariableChips } from "./email-variable-chips";
import {
  getEmailTemplateTypeOptions,
  type EmailTemplate,
  type EmailTemplateType,
} from "@/lib/email-templates";

interface EmailTemplateEditorPanelProps {
  activeTemplate: EmailTemplate;
  canManageTemplates: boolean;
  onDraftChange: (
    updater: (prev: EmailTemplate | null) => EmailTemplate | null,
  ) => void;
  onOpenPreview: () => void;
  onResetDefault: () => void;
  onDelete: () => void;
  onDuplicate: () => void;
  onSave: () => void;
  onInsertVariable: (varKey: string) => void;
  bodyTextareaRef: RefObject<HTMLTextAreaElement | null>;
  isDirty?: boolean;
  onCancelDraft?: () => void;
  isSaving: boolean;
  isDeleting: boolean;
  isDuplicating: boolean;
}

export function EmailTemplateEditorPanel({
  activeTemplate,
  canManageTemplates,
  onDraftChange,
  onOpenPreview,
  onResetDefault,
  onDelete,
  onDuplicate,
  onSave,
  onInsertVariable,
  bodyTextareaRef,
  isDirty = true,
  onCancelDraft,
  isSaving,
  isDeleting,
  isDuplicating,
}: EmailTemplateEditorPanelProps) {
  const { t } = useI18n();
  const hasRequiredFields = Boolean(
    activeTemplate.name.trim() &&
    activeTemplate.subject.trim() &&
    activeTemplate.body.trim(),
  );

  return (
    <div className="xl:col-span-8 w-full rounded-xl border border-border bg-card text-card-foreground p-5 sm:p-6 shadow-xs space-y-5 min-w-0">
      {activeTemplate.isSystem && (
        <div className="flex items-center gap-2 rounded-lg bg-muted/60 border border-border px-3.5 py-2.5 text-xs text-muted-foreground">
          <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{t("email.systemProtectedHint")}</span>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-border gap-3">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <ToggleSwitch
            id="enableTemplateCheckbox"
            checked={Boolean(activeTemplate.enabled)}
            disabled={!canManageTemplates}
            onCheckedChange={(checked) =>
              onDraftChange((prev) =>
                prev ? { ...prev, enabled: checked } : prev,
              )
            }
          />
          <div className="min-w-0">
            <label
              htmlFor="enableTemplateCheckbox"
              className="text-xs font-semibold text-foreground cursor-pointer"
            >
              {t("email.templateEnabledLabel")}
            </label>
            <p className="text-[11px] text-muted-foreground">
              {t("email.templateEnabledDesc")}
            </p>
          </div>
        </div>

        <AppButton
          variant="outline"
          type="button"
          icon={Eye}
          onClick={onOpenPreview}
          className="self-end sm:self-auto shrink-0"
        >
          {t("email.livePreview")}
        </AppButton>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label
            htmlFor="template-name-input"
            className="block text-xs font-medium text-foreground mb-1.5"
          >
            {t("email.templateTitleLabel")}{" "}
            <span className="text-destructive" aria-hidden="true">
              *
            </span>
          </label>
          <Input
            id="template-name-input"
            maxLength={EMAIL_TEMPLATE_NAME_MAX_LENGTH}
            value={activeTemplate.name}
            disabled={!canManageTemplates}
            onChange={(e) =>
              onDraftChange((prev) =>
                prev ? { ...prev, name: e.target.value } : prev,
              )
            }
            placeholder={t("email.templateTitlePlaceholder")}
            className="h-9"
          />
        </div>

        <div>
          <label
            htmlFor="template-category-select-trigger"
            className="block text-xs font-medium text-foreground mb-1.5"
          >
            {t("email.templateCategoryLabel")}
          </label>
          <CustomSelect
            id="template-category-select"
            value={activeTemplate.type}
            disabled={!canManageTemplates || activeTemplate.isSystem}
            onChange={(val) =>
              onDraftChange((prev) =>
                prev ? { ...prev, type: val as EmailTemplateType } : prev,
              )
            }
            options={getEmailTemplateTypeOptions(t)}
            className="w-full"
          />
        </div>
      </div>

      <div>
        <label
          htmlFor="template-subject-input"
          className="block text-xs font-medium text-foreground mb-1.5"
        >
          {t("email.subject")}{" "}
          <span className="text-destructive" aria-hidden="true">
            *
          </span>
        </label>
        <Input
          id="template-subject-input"
          maxLength={EMAIL_SUBJECT_MAX_LENGTH}
          value={activeTemplate.subject}
          disabled={!canManageTemplates}
          onChange={(e) =>
            onDraftChange((prev) =>
              prev ? { ...prev, subject: e.target.value } : prev,
            )
          }
          placeholder={t("email.subjectPlaceholder")}
          className="h-9"
        />
      </div>

      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label
            htmlFor="template-body-input"
            className="block text-xs font-medium text-foreground"
          >
            {t("email.body")}{" "}
            <span className="text-destructive" aria-hidden="true">
              *
            </span>
          </label>
          <span className="text-[10px] text-muted-foreground font-mono">
            {t("email.htmlAndVariables")}
          </span>
        </div>
        <Textarea
          id="template-body-input"
          ref={bodyTextareaRef}
          maxLength={EMAIL_BODY_MAX_LENGTH}
          value={activeTemplate.body}
          disabled={!canManageTemplates}
          onChange={(e) =>
            onDraftChange((prev) =>
              prev ? { ...prev, body: e.target.value } : prev,
            )
          }
          rows={13}
          placeholder={t("email.bodyPlaceholder")}
          className="w-full p-3 rounded-lg font-mono leading-relaxed shadow-xs"
        />
      </div>

      <div className="p-4 rounded-lg bg-muted/40 border border-border space-y-2">
        <div className="text-[11px] font-medium text-foreground">
          {t("email.insertVariableHint")}
        </div>
        <EmailVariableChips
          disabled={!canManageTemplates}
          onInsert={onInsertVariable}
        />
      </div>

      {canManageTemplates && (
        <div className="pt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border">
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {activeTemplate.isSystem && (
              <AppButton
                type="button"
                variant="outline"
                icon={RotateCcw}
                responsiveIconOnly
                onClick={onResetDefault}
                disabled={isSaving}
              >
                {t("email.resetDefault")}
              </AppButton>
            )}

            {!activeTemplate.isSystem && (
              <AppButton
                type="button"
                variant="destructive"
                icon={Trash2}
                responsiveIconOnly
                onClick={onDelete}
                disabled={isDeleting}
              >
                {t("email.deleteBtn")}
              </AppButton>
            )}

            {!activeTemplate.id.startsWith("tpl-") && (
              <AppButton
                type="button"
                variant="outline"
                icon={Copy}
                responsiveIconOnly
                onClick={onDuplicate}
                disabled={isDuplicating}
              >
                {t("email.duplicateBtn")}
              </AppButton>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 ml-auto shrink-0">
            {onCancelDraft && (
              <AppButton
                type="button"
                variant="outline"
                onClick={onCancelDraft}
                disabled={!isDirty || isSaving}
              >
                {t("common.cancel")}
              </AppButton>
            )}

            <AppButton
              type="button"
              icon={Save}
              pending={isSaving}
              onClick={onSave}
              disabled={isSaving || !isDirty || !hasRequiredFields}
              mobileLabel={isSaving ? t("common.saving") : t("common.save")}
            >
              {isSaving ? t("common.saving") : t("email.saveTemplate")}
            </AppButton>
          </div>
        </div>
      )}
    </div>
  );
}
