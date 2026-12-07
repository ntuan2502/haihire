"use client";

import {
  useState,
  useEffect,
  useMemo,
  useRef,
  useCallback,
  type FormEvent,
  type RefObject,
} from "react";
import {
  type EmailFlowKey,
  type EmailTemplateType,
  type EmailLog,
  DEFAULT_EMAIL_TEMPLATES,
  getEmailTemplateTypeLabel,
  interpolateTemplate,
} from "@/lib/email-templates";
import {
  formatInterviewFormatLabel,
  findUnresolvedTemplateVariables,
  resolveEmailLocale,
} from "@haihire/shared";
import { useI18n } from "@/i18n";
import { useAuth } from "@/context/auth-context";
import { toast } from "@/lib/toast";
import { useFormErrors } from "@/hooks/use-form-errors";
import {
  formatDate,
  formatTime,
  getCandidateDisplayName,
  normalizeEmailAddress,
} from "@/lib/utils";
import { useHasPermission } from "@/hooks/use-has-permission";
import {
  useEmailFlows,
  useEmailTemplates,
  useSendEmailMutation,
} from "@/hooks/use-queries";

export const ADHOC_TEMPLATE_VALUE = "__ADHOC__";
export const STATIC_TEMPLATE_PREFIX = "__STATIC__";

export interface SendEmailCandidateInfo {
  id?: string;
  name?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  displayName?: string | null;
  email: string;
  phone?: string | null;
}

export interface SendEmailInterviewDetails {
  scheduledAt?: string;
  format?: string;
  linkOrLocation?: string;
  locationMapUrl?: string;
  interviewer?: string;
}

interface UseSendEmailModalParams {
  isOpen: boolean;
  onClose: () => void;
  candidate?: SendEmailCandidateInfo | null;
  applicationId?: string;
  jobTitle?: string;
  organizationName?: string;
  defaultTemplateType: EmailTemplateType;
  defaultFlowKey?: EmailFlowKey;
  interviewDetails?: SendEmailInterviewDetails;
  onSendSuccess?: (log: EmailLog) => void;
  subjectInputId: string;
  bodyInputId: string;
  bodyInputRef: RefObject<HTMLTextAreaElement | null>;
}

export function useSendEmailModal({
  isOpen,
  onClose,
  candidate,
  applicationId,
  jobTitle,
  organizationName,
  defaultTemplateType,
  defaultFlowKey,
  interviewDetails,
  onSendSuccess,
  subjectInputId,
  bodyInputId,
  bodyInputRef,
}: UseSendEmailModalParams) {
  const { t, locale } = useI18n();
  const { user } = useAuth();
  const canViewEmail = useHasPermission("email:view");
  const emailLocale = resolveEmailLocale(locale);

  const candidateDisplayName = candidate
    ? getCandidateDisplayName(candidate)
    : "";
  const normalizedEmail = normalizeEmailAddress(candidate?.email);
  const hasEmail = normalizedEmail.length > 0;
  const effectiveJobTitle = jobTitle || t("email.defaultJobTitle");
  const effectiveOrgName =
    organizationName || user?.organization?.name || t("email.defaultOrgName");
  const effectiveSenderName = user?.name || t("email.defaultSenderName");

  const interviewScheduledAt = interviewDetails?.scheduledAt;
  const interviewFormat = interviewDetails?.format;
  const interviewLinkOrLocation = interviewDetails?.linkOrLocation;
  const interviewLocationMapUrl = interviewDetails?.locationMapUrl;
  const interviewInterviewer = interviewDetails?.interviewer;

  const { data: remoteTemplates } = useEmailTemplates(undefined, {
    enabled: isOpen,
  });
  const { data: remoteFlows } = useEmailFlows(undefined, {
    enabled: isOpen && canViewEmail && Boolean(defaultFlowKey),
  });
  const sendEmailMutation = useSendEmailMutation();

  const activeTemplates = useMemo(
    () => (remoteTemplates ?? []).filter((tpl) => Boolean(tpl.enabled)),
    [remoteTemplates],
  );

  const templateOptions = useMemo(() => {
    if (activeTemplates.length > 0) {
      return [
        ...activeTemplates.map((tpl) => ({
          value: tpl.id,
          label: `${tpl.name} (${getEmailTemplateTypeLabel(tpl.type, t)})`,
        })),
        {
          value: ADHOC_TEMPLATE_VALUE,
          label: t("email.customAdHocOption"),
        },
      ];
    }

    const staticTypes: EmailTemplateType[] = [
      "APPLICATION_CONFIRMATION",
      "INTERVIEW_INVITATION",
      "REJECTION",
      "OFFER",
    ];
    return [
      ...staticTypes.map((typeKey) => ({
        value: `${STATIC_TEMPLATE_PREFIX}${typeKey}`,
        label: getEmailTemplateTypeLabel(typeKey, t),
      })),
      {
        value: ADHOC_TEMPLATE_VALUE,
        label: t("email.customAdHocOption"),
      },
    ];
  }, [activeTemplates, t]);

  const resolvedDefaultValue = useMemo(() => {
    if (defaultFlowKey && remoteFlows) {
      const matchedFlow = remoteFlows.find(
        (flow) => flow.flowKey === defaultFlowKey,
      );
      if (
        matchedFlow?.templateId &&
        activeTemplates.some((tpl) => tpl.id === matchedFlow.templateId)
      ) {
        return matchedFlow.templateId;
      }
    }
    if (activeTemplates.length > 0) {
      const byType = activeTemplates.find(
        (tpl) => tpl.type === defaultTemplateType,
      );
      return byType ? byType.id : activeTemplates[0].id;
    }
    if (defaultTemplateType === "CUSTOM") {
      return ADHOC_TEMPLATE_VALUE;
    }
    return `${STATIC_TEMPLATE_PREFIX}${defaultTemplateType}`;
  }, [defaultFlowKey, remoteFlows, activeTemplates, defaultTemplateType]);

  const [selectedValue, setSelectedValue] =
    useState<string>(resolvedDefaultValue);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [isPreviewMode, setIsPreviewMode] = useState(false);
  const {
    fieldErrors,
    formError,
    setFormError,
    clearFieldError,
    clearAllErrors,
    applyValidationErrors,
    applyApiError,
  } = useFormErrors<"subject" | "body">({
    order: ["subject", "body"],
    idMap: { subject: subjectInputId, body: bodyInputId },
  });

  const focusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wasOpenRef = useRef(false);
  const hasManualEditRef = useRef(false);
  const appliedDefaultRef = useRef<string | null>(null);

  // Variables map with primitive dependencies so parent object literals never re-trigger composer resets
  const candidatePhone = candidate?.phone;
  const hasInterviewContext = Boolean(
    interviewScheduledAt ||
    interviewFormat ||
    interviewLinkOrLocation ||
    interviewLocationMapUrl ||
    interviewInterviewer,
  );
  const variablesMap = useMemo(() => {
    const rawMapUrl = interviewLocationMapUrl?.trim() || "";
    const rawLocation = interviewLinkOrLocation?.trim() || "";
    const resolvedLinkHref = /^https?:\/\//i.test(rawMapUrl)
      ? rawMapUrl
      : /^https?:\/\//i.test(rawLocation)
        ? rawLocation
        : "";
    return {
      candidate_name: candidateDisplayName || t("email.defaultCandidateName"),
      candidate_email: normalizedEmail || undefined,
      candidate_phone: candidatePhone || undefined,
      job_title: effectiveJobTitle,
      company_name: effectiveOrgName,
      interview_date: interviewScheduledAt
        ? formatDate(interviewScheduledAt)
        : undefined,
      interview_time: interviewScheduledAt
        ? formatTime(interviewScheduledAt)
        : undefined,
      interview_format: interviewFormat
        ? formatInterviewFormatLabel(interviewFormat, emailLocale)
        : undefined,
      interview_link: interviewLinkOrLocation || undefined,
      interview_link_href: hasInterviewContext ? resolvedLinkHref : undefined,
      interviewer_name: interviewInterviewer || undefined,
      sender_name: effectiveSenderName,
    };
  }, [
    candidateDisplayName,
    normalizedEmail,
    candidatePhone,
    effectiveJobTitle,
    effectiveOrgName,
    effectiveSenderName,
    emailLocale,
    hasInterviewContext,
    interviewScheduledAt,
    interviewFormat,
    interviewLinkOrLocation,
    interviewLocationMapUrl,
    interviewInterviewer,
    t,
  ]);

  const unresolvedVariables = useMemo(() => {
    const interpolatedSubject = interpolateTemplate(subject, variablesMap);
    const interpolatedBody = interpolateTemplate(body, variablesMap);
    return findUnresolvedTemplateVariables(
      `${interpolatedSubject}\n${interpolatedBody}`,
    );
  }, [subject, body, variablesMap]);

  const applyTemplateByValue = useCallback(
    (value: string) => {
      if (value === ADHOC_TEMPLATE_VALUE) {
        const template = DEFAULT_EMAIL_TEMPLATES.CUSTOM;
        setSubject(interpolateTemplate(template.subject, variablesMap));
        setBody(interpolateTemplate(template.body, variablesMap));
        return;
      }
      if (value.startsWith(STATIC_TEMPLATE_PREFIX)) {
        const typeKey = value.slice(
          STATIC_TEMPLATE_PREFIX.length,
        ) as EmailTemplateType;
        const template =
          DEFAULT_EMAIL_TEMPLATES[typeKey] || DEFAULT_EMAIL_TEMPLATES.CUSTOM;
        setSubject(interpolateTemplate(template.subject, variablesMap));
        setBody(interpolateTemplate(template.body, variablesMap));
        return;
      }
      const matched = activeTemplates.find((tpl) => tpl.id === value);
      if (matched) {
        setSubject(interpolateTemplate(matched.subject, variablesMap));
        setBody(interpolateTemplate(matched.body, variablesMap));
      }
    },
    [activeTemplates, variablesMap],
  );

  // Sync default template when modal opens or async default resolves, preserving manual edits
  useEffect(() => {
    if (!isOpen) {
      wasOpenRef.current = false;
      hasManualEditRef.current = false;
      appliedDefaultRef.current = null;
      return;
    }
    if (!wasOpenRef.current) {
      wasOpenRef.current = true;
      setIsPreviewMode(false);
      clearAllErrors();
    }
    if (
      !hasManualEditRef.current &&
      appliedDefaultRef.current !== resolvedDefaultValue
    ) {
      appliedDefaultRef.current = resolvedDefaultValue;
      setSelectedValue(resolvedDefaultValue);
      applyTemplateByValue(resolvedDefaultValue);
    }
  }, [isOpen, resolvedDefaultValue, applyTemplateByValue, clearAllErrors]);

  useEffect(() => {
    return () => {
      if (focusTimerRef.current) {
        clearTimeout(focusTimerRef.current);
      }
    };
  }, []);

  const isSending = sendEmailMutation.isPending;

  const handleSelectTemplate = (nextValue: string) => {
    hasManualEditRef.current = true;
    setSelectedValue(nextValue);
    clearAllErrors();
    applyTemplateByValue(nextValue);
  };

  const handleSubjectChange = (nextSubject: string) => {
    hasManualEditRef.current = true;
    setSubject(nextSubject);
    clearFieldError("subject");
  };

  const handleBodyChange = (nextBody: string) => {
    hasManualEditRef.current = true;
    setBody(nextBody);
    clearFieldError("body");
  };

  const handleInsertVariable = (varKey: string) => {
    if (isSending) return;
    hasManualEditRef.current = true;
    clearFieldError("body");
    if (!bodyInputRef.current) {
      setBody((prev) => prev + " " + varKey);
      return;
    }
    const textarea = bodyInputRef.current;
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const nextBody = body.substring(0, start) + varKey + body.substring(end);
    setBody(nextBody);
    if (focusTimerRef.current) {
      clearTimeout(focusTimerRef.current);
    }
    focusTimerRef.current = setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(start + varKey.length, start + varKey.length);
    }, 0);
  };

  const handleSend = async (e: FormEvent) => {
    e.preventDefault();
    if (!candidate || isSending || !hasEmail) return;
    setFormError(null);

    const validationErrors: { subject?: string; body?: string } = {};
    if (!subject.trim()) {
      validationErrors.subject = t("validation.emailSubjectRequired");
    }
    if (!body.trim()) {
      validationErrors.body = t("validation.emailBodyRequired");
    }
    if (Object.keys(validationErrors).length > 0) {
      if (validationErrors.body && isPreviewMode) {
        setIsPreviewMode(false);
      }
      applyValidationErrors(validationErrors);
      return;
    }
    clearAllErrors();

    try {
      const selectedTemplate = activeTemplates.find(
        (tpl) => tpl.id === selectedValue,
      );
      const templateType: EmailTemplateType = selectedTemplate
        ? selectedTemplate.type
        : selectedValue.startsWith(STATIC_TEMPLATE_PREFIX)
          ? (selectedValue.slice(
              STATIC_TEMPLATE_PREFIX.length,
            ) as EmailTemplateType)
          : "CUSTOM";
      const templateId = selectedTemplate ? selectedTemplate.id : undefined;
      const templateName = selectedTemplate
        ? selectedTemplate.name
        : selectedValue === ADHOC_TEMPLATE_VALUE
          ? t("email.customAdHocOption")
          : undefined;

      const definedVariables: Record<string, string> = {};
      for (const [key, val] of Object.entries(variablesMap)) {
        if (val !== undefined) {
          definedVariables[key] = val;
        }
      }

      const log = await sendEmailMutation.mutateAsync({
        to: normalizedEmail,
        recipientName: candidateDisplayName,
        subject: interpolateTemplate(subject, variablesMap),
        body: interpolateTemplate(body, variablesMap),
        ...(Object.keys(definedVariables).length > 0
          ? { variables: definedVariables }
          : {}),
        ...(templateId ? { templateId } : {}),
        ...(templateName ? { templateName } : {}),
        templateType,
        candidateId: candidate.id,
        ...(applicationId ? { applicationId } : {}),
      });

      toast.success(t("email.sendSuccessToast"));
      onSendSuccess?.(log);
      onClose();
    } catch (err) {
      console.error("Failed to send email:", err);
      const { hasFieldErrors, message } = applyApiError(err, {
        fieldMap: { subject: "subject", body: "body" },
        t,
      });
      if (hasFieldErrors) {
        if (isPreviewMode) {
          setIsPreviewMode(false);
        }
      } else if (message) {
        toast.error(message);
      }
    }
  };

  return {
    t,
    candidateDisplayName,
    normalizedEmail,
    hasEmail,
    effectiveJobTitle,
    effectiveOrgName,
    emailLocale,
    unresolvedVariables,
    templateOptions,
    selectedValue,
    subject,
    body,
    isPreviewMode,
    setIsPreviewMode,
    fieldErrors,
    formError,
    variablesMap,
    isSending,
    handleSelectTemplate,
    handleSubjectChange,
    handleBodyChange,
    handleInsertVariable,
    handleSend,
  };
}
