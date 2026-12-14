"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  BRAND_CONFIG,
  applyInterviewMapHref,
  renderEmailDocument,
} from "@haihire/shared";
import {
  DEFAULT_EMAIL_TEMPLATES,
  buildSampleEmailVariables,
  interpolateTemplate,
  type EmailFlowKey,
  type EmailTemplate,
} from "@/lib/email-templates";
import { useAuth } from "@/context/auth-context";
import { useI18n } from "@/i18n";
import { getApiErrorMessage } from "@/lib/api-error";
import { toast } from "@/lib/toast";
import { isValidUuid } from "@/lib/utils";
import { useHasPermission } from "@/hooks/use-has-permission";
import { useUnsavedChangesWarning } from "@/hooks/use-unsaved-changes-warning";
import {
  useCreateEmailTemplateMutation,
  useDeleteEmailTemplateMutation,
  useDuplicateEmailTemplateMutation,
  useEmailFlows,
  useEmailSettings,
  useEmailTemplates,
  useUpdateEmailFlowMutation,
  useUpdateEmailTemplateMutation,
} from "@/hooks/use-queries";
import { AppButton, LoadingSpinner } from "@/components/shared";
import { SettingsCard } from "@/components/settings/settings-card";
import { SettingsReadOnlyBanner } from "@/components/settings/settings-read-only-banner";
import { EmailFlowsCard } from "@/components/email/email-flows-card";
import { SystemEmailPreviewCard } from "@/components/email/system-email-preview-card";
import { EmailTemplatesModals } from "@/components/email/email-templates-modals";
import type { EmailTemplateCreatePayload } from "@/components/email/email-template-create-modal";
import { EmailTemplateLibrarySidebar } from "@/components/email/email-template-library-sidebar";
import { EmailTemplateEditorPanel } from "@/components/email/email-template-editor-panel";

export default function EmailTemplatesSettingsPage() {
  const { t } = useI18n();
  const { user } = useAuth();
  const canViewEmail = useHasPermission("email:view");
  const canManageTemplates = useHasPermission("email:manage_templates");
  const workspaceName = user?.organization?.name || BRAND_CONFIG.name;

  const {
    data: remoteTemplates = [],
    isLoading: templatesLoading,
    isError: templatesError,
    refetch: refetchTemplates,
  } = useEmailTemplates(undefined, { enabled: canViewEmail });
  const {
    data: remoteFlows = [],
    isLoading: flowsLoading,
    isError: flowsError,
    refetch: refetchFlows,
  } = useEmailFlows(undefined, { enabled: canViewEmail });
  const { data: remoteSettings } = useEmailSettings();
  const isInitialLoading = Boolean(templatesLoading || flowsLoading);
  const hasLoadError = Boolean(templatesError || flowsError);

  const createTemplateMutation = useCreateEmailTemplateMutation();
  const updateTemplateMutation = useUpdateEmailTemplateMutation();
  const duplicateTemplateMutation = useDuplicateEmailTemplateMutation();
  const deleteTemplateMutation = useDeleteEmailTemplateMutation();
  const updateFlowMutation = useUpdateEmailFlowMutation();

  const templates: EmailTemplate[] = useMemo(() => {
    if (remoteTemplates.length > 0) return remoteTemplates;
    return Object.values(DEFAULT_EMAIL_TEMPLATES);
  }, [remoteTemplates]);

  const [selectedId, setSelectedId] = useState<string>("");
  const [draft, setDraft] = useState<EmailTemplate | null>(null);
  const lastSyncedRef = useRef<EmailTemplate | null>(null);
  const [pendingSwitchTemplate, setPendingSwitchTemplate] =
    useState<EmailTemplate | null>(null);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isPreviewModalOpen, setIsPreviewModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<EmailTemplate | null>(null);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isResetConfirmOpen, setIsResetConfirmOpen] = useState(false);
  const [isTogglingEnabled, setIsTogglingEnabled] = useState(false);

  const bodyTextareaRef = useRef<HTMLTextAreaElement>(null);
  const focusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (focusTimerRef.current) {
        clearTimeout(focusTimerRef.current);
      }
    };
  }, []);

  const showFeedback = (type: "success" | "error" | "info", text: string) => {
    if (type === "success") {
      toast.success(text);
    } else if (type === "info") {
      toast.info(text);
    } else {
      toast.error(text);
    }
  };

  const templatesChanged = (a: EmailTemplate, b: EmailTemplate) =>
    a.id !== b.id ||
    a.name !== b.name ||
    a.type !== b.type ||
    a.subject !== b.subject ||
    a.body !== b.body ||
    Boolean(a.enabled) !== Boolean(b.enabled);

  const applySelectTemplate = (tpl: EmailTemplate) => {
    setSelectedId(tpl.id);
    setDraft({ ...tpl });
    lastSyncedRef.current = tpl;
  };

  // Select initial template, keep selection valid, and sync clean drafts on refetch
  useEffect(() => {
    if (templates.length === 0) return;
    const current = templates.find((tpl) => tpl.id === selectedId);
    if (!current) {
      const first = templates[0];
      setSelectedId(first.id);
      setDraft({ ...first });
      lastSyncedRef.current = first;
      return;
    }
    if (!draft || draft.id !== current.id) {
      setDraft({ ...current });
      lastSyncedRef.current = current;
      return;
    }
    const lastSynced = lastSyncedRef.current;
    const isDraftCleanSinceSync =
      !lastSynced ||
      (lastSynced.id === draft.id && !templatesChanged(draft, lastSynced));
    if (isDraftCleanSinceSync && templatesChanged(current, draft)) {
      setDraft({ ...current });
      lastSyncedRef.current = current;
    }
  }, [templates, selectedId, draft]);

  const activeTemplate = draft ?? templates[0];
  const savedTemplate = activeTemplate
    ? templates.find((tpl) => tpl.id === activeTemplate.id)
    : undefined;
  const isEditorDirty = Boolean(
    activeTemplate &&
    savedTemplate &&
    (activeTemplate.name.trim() !== savedTemplate.name.trim() ||
      activeTemplate.type !== savedTemplate.type ||
      activeTemplate.subject.trim() !== savedTemplate.subject.trim() ||
      activeTemplate.body !== savedTemplate.body),
  );
  useUnsavedChangesWarning(isEditorDirty && !updateTemplateMutation.isPending);

  const handleSelectTemplate = (tpl: EmailTemplate) => {
    if (tpl.id === activeTemplate?.id) return;
    if (isEditorDirty) {
      setPendingSwitchTemplate(tpl);
      return;
    }
    applySelectTemplate(tpl);
  };

  const flowAssignmentsByTemplateId = useMemo(() => {
    const map = new Map<string, EmailFlowKey[]>();
    for (const flow of remoteFlows) {
      if (!flow.templateId) continue;
      const list = map.get(flow.templateId) ?? [];
      list.push(flow.flowKey);
      map.set(flow.templateId, list);
    }
    return map;
  }, [remoteFlows]);

  const senderName = remoteSettings?.fromName || t("email.defaultSenderName");
  const senderEmail =
    remoteSettings?.fromEmail || `careers@${BRAND_CONFIG.domain}`;

  const sampleVariables = useMemo(
    () =>
      buildSampleEmailVariables({
        workspaceName,
        senderName,
        candidateName: t("email.sampleCandidateName"),
        interviewerName: t("email.sampleInterviewerName"),
      }),
    [senderName, t, workspaceName],
  );

  const previewSubject = useMemo(
    () =>
      activeTemplate
        ? interpolateTemplate(activeTemplate.subject, sampleVariables)
        : "",
    [activeTemplate, sampleVariables],
  );

  const previewBody = useMemo(
    () =>
      activeTemplate
        ? renderEmailDocument({
            bodyHtml: applyInterviewMapHref(
              interpolateTemplate(activeTemplate.body, sampleVariables),
              sampleVariables,
            ),
            brandName: workspaceName,
            organizationName: workspaceName,
            emailKind: "automated",
          })
        : "",
    [activeTemplate, sampleVariables, workspaceName],
  );

  const handleInsertVariable = (varKey: string) => {
    if (!activeTemplate) return;
    const textarea = bodyTextareaRef.current;
    if (!textarea) {
      setDraft((prev) =>
        prev ? { ...prev, body: `${prev.body} ${varKey}` } : prev,
      );
      return;
    }

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const nextBody =
      activeTemplate.body.substring(0, start) +
      varKey +
      activeTemplate.body.substring(end);
    setDraft((prev) => (prev ? { ...prev, body: nextBody } : prev));
    if (focusTimerRef.current) {
      clearTimeout(focusTimerRef.current);
    }
    focusTimerRef.current = setTimeout(() => {
      focusTimerRef.current = null;
      textarea.focus();
      textarea.setSelectionRange(start + varKey.length, start + varKey.length);
    }, 0);
  };

  const handleUpdateFlow = async (
    flowKey: EmailFlowKey,
    data: { templateId?: string | null; enabled?: boolean },
  ) => {
    if (!canManageTemplates) return;
    try {
      await updateFlowMutation.mutateAsync({ flowKey, data });
      showFeedback("success", t("email.flowSavedSuccess"));
    } catch (err: unknown) {
      showFeedback("error", getApiErrorMessage(err, t));
    }
  };

  const handleCreateTemplate = async (payload: EmailTemplateCreatePayload) => {
    if (!canManageTemplates) return;
    const created = await createTemplateMutation.mutateAsync(payload);
    applySelectTemplate(created);
    setIsCreateModalOpen(false);
    showFeedback("success", t("email.createSuccess"));
  };

  const handleSaveTemplate = async () => {
    if (!activeTemplate || !canManageTemplates) return;
    try {
      const updated = await updateTemplateMutation.mutateAsync({
        type: isValidUuid(activeTemplate.id)
          ? activeTemplate.id
          : activeTemplate.type,
        data: {
          name: activeTemplate.name.trim(),
          type: activeTemplate.type,
          subject: activeTemplate.subject.trim(),
          body: activeTemplate.body,
        },
      });
      lastSyncedRef.current = updated;
      setDraft({ ...updated });
      showFeedback("success", t("email.templateSavedSuccess"));
    } catch (err: unknown) {
      showFeedback(
        "error",
        getApiErrorMessage(err, t, "email.templateSaveError"),
      );
    }
  };

  const handleToggleTemplateEnabled = async (checked: boolean) => {
    if (!activeTemplate || !canManageTemplates || isTogglingEnabled) return;
    const targetId = activeTemplate.id;
    const targetType = activeTemplate.type;
    const previousEnabled = Boolean(activeTemplate.enabled);

    setIsTogglingEnabled(true);
    setDraft((prev) =>
      prev && prev.id === targetId ? { ...prev, enabled: checked } : prev,
    );

    try {
      const updated = await updateTemplateMutation.mutateAsync({
        type: isValidUuid(targetId) ? targetId : targetType,
        data: { enabled: checked },
      });
      if (lastSyncedRef.current?.id === updated.id) {
        lastSyncedRef.current = {
          ...lastSyncedRef.current,
          enabled: updated.enabled,
        };
      }
      setDraft((prev) =>
        prev && prev.id === updated.id
          ? { ...prev, enabled: updated.enabled }
          : prev,
      );
      showFeedback("success", t("email.templateSavedSuccess"));
    } catch (err: unknown) {
      setDraft((prev) =>
        prev && prev.id === targetId
          ? { ...prev, enabled: previousEnabled }
          : prev,
      );
      showFeedback(
        "error",
        getApiErrorMessage(err, t, "email.templateSaveError"),
      );
    } finally {
      setIsTogglingEnabled(false);
    }
  };

  const handleDuplicateTemplate = async (tpl: EmailTemplate) => {
    if (!canManageTemplates) return;
    try {
      const created = await duplicateTemplateMutation.mutateAsync({
        id: tpl.id,
        name: `${tpl.name} (${t("email.copySuffix")})`,
      });
      applySelectTemplate(created);
      showFeedback("success", t("email.duplicateSuccess"));
    } catch (err: unknown) {
      showFeedback("error", getApiErrorMessage(err, t));
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteTemplateMutation.mutateAsync(deleteTarget.id);
      const deletedId = deleteTarget.id;
      setIsDeleteModalOpen(false);
      if (selectedId === deletedId) {
        const remaining = templates.filter((tpl) => tpl.id !== deletedId);
        if (remaining[0]) {
          applySelectTemplate(remaining[0]);
        }
      }
      showFeedback("success", t("email.deleteSuccess"));
    } catch (err: unknown) {
      showFeedback("error", getApiErrorMessage(err, t));
    }
  };

  const applyResetDefault = () => {
    if (!activeTemplate || !canManageTemplates) return;
    const def = DEFAULT_EMAIL_TEMPLATES[activeTemplate.type];
    setDraft((prev) =>
      prev
        ? {
            ...prev,
            name: def.name,
            subject: def.subject,
            body: def.body,
          }
        : prev,
    );
    showFeedback("info", t("email.templateResetSuccess"));
  };

  const handleResetDefault = () => {
    if (!activeTemplate || !canManageTemplates) return;
    const def = DEFAULT_EMAIL_TEMPLATES[activeTemplate.type];
    const saved = templates.find((tpl) => tpl.id === activeTemplate.id);
    const isDirty = saved
      ? activeTemplate.name !== saved.name ||
        activeTemplate.subject !== saved.subject ||
        activeTemplate.body !== saved.body
      : false;
    const differsFromDefault =
      activeTemplate.name !== def.name ||
      activeTemplate.subject !== def.subject ||
      activeTemplate.body !== def.body;
    if (isDirty && differsFromDefault) {
      setIsResetConfirmOpen(true);
      return;
    }
    applyResetDefault();
  };

  const deleteTargetFlows = deleteTarget
    ? (flowAssignmentsByTemplateId.get(deleteTarget.id) ?? [])
    : [];

  if (isInitialLoading) {
    return <LoadingSpinner />;
  }

  if (hasLoadError) {
    return (
      <SettingsCard>
        <div
          role="alert"
          className="flex flex-col items-start gap-3 py-2 text-sm text-destructive"
        >
          <p>{t("email.templatesLoadError")}</p>
          <AppButton
            type="button"
            variant="outline"
            onClick={() => {
              void refetchTemplates?.();
              void refetchFlows?.();
            }}
          >
            {t("common.retry")}
          </AppButton>
        </div>
      </SettingsCard>
    );
  }

  return (
    <div className="space-y-4 w-full min-w-0">
      {!canManageTemplates && <SettingsReadOnlyBanner />}

      {/* Section 1: 4 Workflow Auto-Send Bindings */}
      <EmailFlowsCard
        flows={remoteFlows}
        templates={templates}
        canManage={canManageTemplates}
        isUpdating={updateFlowMutation.isPending}
        onUpdateFlow={handleUpdateFlow}
      />

      {/* Section 2: Template Library + Editor */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start min-w-0">
        <EmailTemplateLibrarySidebar
          templates={templates}
          activeTemplate={activeTemplate}
          onSelectTemplate={handleSelectTemplate}
          onOpenCreateModal={() => setIsCreateModalOpen(true)}
          onDuplicateTemplate={handleDuplicateTemplate}
          flowAssignmentsByTemplateId={flowAssignmentsByTemplateId}
          canManageTemplates={canManageTemplates}
        />

        {activeTemplate && (
          <EmailTemplateEditorPanel
            activeTemplate={activeTemplate}
            canManageTemplates={canManageTemplates}
            onDraftChange={setDraft}
            onOpenPreview={() => setIsPreviewModalOpen(true)}
            onResetDefault={handleResetDefault}
            onDelete={() => {
              setDeleteTarget(activeTemplate);
              setIsDeleteModalOpen(true);
            }}
            onDuplicate={() => handleDuplicateTemplate(activeTemplate)}
            onSave={handleSaveTemplate}
            onInsertVariable={handleInsertVariable}
            bodyTextareaRef={bodyTextareaRef}
            isDirty={isEditorDirty}
            onCancelDraft={() => {
              if (savedTemplate) {
                lastSyncedRef.current = savedTemplate;
                setDraft({ ...savedTemplate });
              }
            }}
            isSaving={updateTemplateMutation.isPending}
            isTogglingEnabled={isTogglingEnabled}
            onToggleEnabled={handleToggleTemplateEnabled}
            isDeleting={deleteTemplateMutation.isPending}
            isDuplicating={duplicateTemplateMutation.isPending}
          />
        )}
      </section>

      {/* Section 3: System & Automated Email Previews */}
      <SystemEmailPreviewCard
        organizationName={workspaceName}
        senderName={senderName}
        senderEmail={senderEmail}
        provider={remoteSettings?.provider || "SIMULATED"}
      />

      <EmailTemplatesModals
        activeTemplate={activeTemplate}
        previewSubject={previewSubject}
        previewBody={previewBody}
        senderName={senderName}
        senderEmail={senderEmail}
        isCreateModalOpen={isCreateModalOpen}
        onCloseCreateModal={() => setIsCreateModalOpen(false)}
        onCreateTemplate={handleCreateTemplate}
        isCreating={createTemplateMutation.isPending}
        isPreviewModalOpen={isPreviewModalOpen}
        onClosePreviewModal={() => setIsPreviewModalOpen(false)}
        deleteTarget={deleteTarget}
        deleteTargetFlows={deleteTargetFlows}
        isDeleteModalOpen={isDeleteModalOpen}
        onCloseDeleteModal={() => setIsDeleteModalOpen(false)}
        onConfirmDelete={handleConfirmDelete}
        isDeleting={deleteTemplateMutation.isPending}
        isResetConfirmOpen={isResetConfirmOpen}
        onCloseResetConfirm={() => setIsResetConfirmOpen(false)}
        onConfirmReset={() => {
          applyResetDefault();
          setIsResetConfirmOpen(false);
        }}
        pendingSwitchTemplate={pendingSwitchTemplate}
        onClosePendingSwitch={() => setPendingSwitchTemplate(null)}
        onConfirmPendingSwitch={(tpl) => {
          applySelectTemplate(tpl);
          setPendingSwitchTemplate(null);
        }}
      />
    </div>
  );
}
