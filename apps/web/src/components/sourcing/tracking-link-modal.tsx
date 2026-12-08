"use client";

import { useState, useEffect, useRef, type FormEvent } from "react";
import { useI18n } from "@/i18n";
import {
  SourcingChannel,
  TRACKING_LINK_FIELD_MAX_LENGTH,
  createTrackingLinkSchema,
  updateTrackingLinkSchema,
  type TrackingLinkItem,
} from "@haihire/shared";
import {
  useCreateTrackingLinkMutation,
  useUpdateTrackingLinkMutation,
} from "@/hooks/use-queries";
import { Input } from "@/components/ui/input";
import { FormModal, CustomSelect, FieldError } from "@/components/shared";
import { useFormErrors } from "@/hooks/use-form-errors";
import { toast } from "@/lib/toast";
import { Lock } from "lucide-react";
import { cn } from "cn";
import { getChannelLabel } from "./sourcing-utils";
import { TrackingLinkUtmFields } from "./tracking-link-utm-fields";

export interface JobOption {
  id: string;
  title: string;
}

export interface TrackingLinkModalProps {
  isOpen: boolean;
  onClose: () => void;
  mode: "create" | "edit";
  link?: TrackingLinkItem;
  jobs: JobOption[];
  defaultJobId?: string;
  lockJob?: boolean;
}

const CHANNEL_OPTIONS: SourcingChannel[] = [
  SourcingChannel.LINKEDIN,
  SourcingChannel.INDEED,
  SourcingChannel.GOOGLE_JOBS,
  SourcingChannel.CAREER_SITE,
  SourcingChannel.HANDSHAKE,
  SourcingChannel.EMAIL,
  SourcingChannel.REFERRAL,
  SourcingChannel.WE_WORK_REMOTELY,
  SourcingChannel.STACK_OVERFLOW,
  SourcingChannel.TWITTER_X,
  SourcingChannel.REDDIT,
  SourcingChannel.GLASSDOOR,
  SourcingChannel.FACEBOOK,
  SourcingChannel.AGENCY,
  SourcingChannel.OTHER,
];

function getDefaultMedium(channel: SourcingChannel): string {
  switch (channel) {
    case SourcingChannel.LINKEDIN:
    case SourcingChannel.TWITTER_X:
    case SourcingChannel.REDDIT:
    case SourcingChannel.FACEBOOK:
      return "social";
    case SourcingChannel.EMAIL:
      return "email";
    case SourcingChannel.REFERRAL:
      return "referral";
    case SourcingChannel.INDEED:
    case SourcingChannel.GOOGLE_JOBS:
    case SourcingChannel.CAREER_SITE:
    case SourcingChannel.WE_WORK_REMOTELY:
    case SourcingChannel.STACK_OVERFLOW:
    case SourcingChannel.GLASSDOOR:
    case SourcingChannel.HANDSHAKE:
    case SourcingChannel.AGENCY:
    default:
      return "job-board";
  }
}

export function TrackingLinkModal({
  isOpen,
  onClose,
  mode,
  link,
  jobs,
  defaultJobId,
  lockJob = false,
}: TrackingLinkModalProps) {
  const { t } = useI18n();
  const createMutation = useCreateTrackingLinkMutation();
  const updateMutation = useUpdateTrackingLinkMutation();

  const isEdit = mode === "edit" && Boolean(link);

  const [name, setName] = useState("");
  const [source, setSource] = useState<SourcingChannel>(
    SourcingChannel.LINKEDIN,
  );
  const [customSource, setCustomSource] = useState("");
  const [jobId, setJobId] = useState("ALL");

  // 5 UTM Parameters
  const [utmSource, setUtmSource] = useState("linkedin");
  const [utmMedium, setUtmMedium] = useState("social");
  const [utmCampaign, setUtmCampaign] = useState("");
  const [utmTerm, setUtmTerm] = useState("");
  const [utmContent, setUtmContent] = useState("");

  const effectiveJobId = lockJob && defaultJobId ? defaultJobId : jobId;
  const isDirty =
    !isEdit || !link
      ? true
      : name.trim() !== link.name.trim() ||
        source !== link.source ||
        customSource.trim() !== (link.customSource || "").trim() ||
        effectiveJobId !==
          (lockJob && defaultJobId ? defaultJobId : link.jobId || "ALL") ||
        utmSource.trim() !==
          (link.utmSource || link.source.toLowerCase()).trim() ||
        utmMedium.trim() !==
          (
            link.utmMedium ||
            link.medium ||
            getDefaultMedium(link.source)
          ).trim() ||
        utmCampaign.trim() !==
          (link.utmCampaign || link.campaign || "").trim() ||
        utmTerm.trim() !== (link.utmTerm || "").trim() ||
        utmContent.trim() !== (link.utmContent || "").trim();

  const {
    fieldErrors,
    formError,
    setFormError,
    clearFieldError,
    clearAllErrors,
    applyValidationErrors,
    applyApiError,
  } = useFormErrors<string>({
    order: [
      "name",
      "customSource",
      "utmSource",
      "utmMedium",
      "utmCampaign",
      "utmTerm",
      "utmContent",
    ],
    idMap: {
      name: "tracking-link-name-input",
      customSource: "tracking-link-custom-source-input",
      utmSource: "tracking-link-utm-source-input",
      utmMedium: "tracking-link-utm-medium-input",
      utmCampaign: "tracking-link-utm-campaign-input",
      utmTerm: "tracking-link-utm-term-input",
      utmContent: "tracking-link-utm-content-input",
    },
  });

  const wasOpenRef = useRef(false);
  const syncedKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      wasOpenRef.current = false;
      syncedKeyRef.current = null;
      return;
    }

    const nextKey =
      isEdit && link ? `edit:${link.id}` : `create:${defaultJobId ?? ""}`;
    if (wasOpenRef.current && syncedKeyRef.current === nextKey) {
      return;
    }

    wasOpenRef.current = true;
    syncedKeyRef.current = nextKey;

    if (isEdit && link) {
      setName(link.name);
      setSource(link.source);
      setCustomSource(link.customSource || "");
      setJobId(lockJob && defaultJobId ? defaultJobId : link.jobId || "ALL");
      setUtmSource(link.utmSource || link.source.toLowerCase());
      setUtmMedium(
        link.utmMedium || link.medium || getDefaultMedium(link.source),
      );
      setUtmCampaign(link.utmCampaign || link.campaign || "");
      setUtmTerm(link.utmTerm || "");
      setUtmContent(link.utmContent || "");
    } else {
      setName("");
      setSource(SourcingChannel.LINKEDIN);
      setCustomSource("");
      setJobId(defaultJobId || "ALL");
      setUtmSource("linkedin");
      setUtmMedium("social");
      setUtmCampaign("");
      setUtmTerm("");
      setUtmContent("");
    }
    clearAllErrors();
  }, [isOpen, isEdit, link, defaultJobId, lockJob, clearAllErrors]);

  const handleChannelChange = (val: string) => {
    const ch = val as SourcingChannel;
    setSource(ch);
    // Auto-update utm_source and utm_medium only if user hasn't customized them
    if (!utmSource || utmSource === source.toLowerCase()) {
      setUtmSource(ch.toLowerCase());
    }
    if (!utmMedium || utmMedium === getDefaultMedium(source)) {
      setUtmMedium(getDefaultMedium(ch));
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const effectiveJobId = lockJob && defaultJobId ? defaultJobId : jobId;

    const createPayload = {
      name: name.trim(),
      source,
      customSource:
        source === SourcingChannel.OTHER
          ? customSource.trim() || undefined
          : undefined,
      jobId: effectiveJobId === "ALL" ? undefined : effectiveJobId,
      utmSource: utmSource.trim() || undefined,
      utmMedium: utmMedium.trim() || undefined,
      utmCampaign: utmCampaign.trim() || undefined,
      utmTerm: utmTerm.trim() || undefined,
      utmContent: utmContent.trim() || undefined,
    };
    const updatePayload = {
      name: name.trim(),
      source,
      customSource:
        source === SourcingChannel.OTHER ? customSource.trim() || null : null,
      jobId: effectiveJobId === "ALL" ? null : effectiveJobId,
      utmSource: utmSource.trim() || null,
      utmMedium: utmMedium.trim() || null,
      utmCampaign: utmCampaign.trim() || null,
      utmTerm: utmTerm.trim() || null,
      utmContent: utmContent.trim() || null,
    };

    const parsed = isEdit
      ? updateTrackingLinkSchema.safeParse(updatePayload)
      : createTrackingLinkSchema.safeParse(createPayload);
    if (!parsed.success) {
      const validationErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const field = String(issue.path[0] ?? "");
        if (field && !validationErrors[field]) {
          validationErrors[field] =
            issue.code === "too_big"
              ? t("validation.maxLength", {
                  max: TRACKING_LINK_FIELD_MAX_LENGTH,
                })
              : field === "name"
                ? t("sourcing.modal.nameRequired")
                : issue.message;
        }
      }
      if (Object.keys(validationErrors).length > 0) {
        applyValidationErrors(validationErrors);
        return;
      }
    }
    clearAllErrors();

    try {
      if (isEdit && link) {
        await updateMutation.mutateAsync({
          id: link.id,
          data: updatePayload,
        });
        toast.success(t("sourcing.details.editSuccess"));
      } else {
        await createMutation.mutateAsync(createPayload);
        toast.success(t("sourcing.modal.successToast"));
      }
      onClose();
    } catch (err: unknown) {
      const { hasFieldErrors, message } = applyApiError(err, {
        fieldMap: {
          name: "name",
          customSource: "customSource",
          utmSource: "utmSource",
          utmMedium: "utmMedium",
          utmCampaign: "utmCampaign",
          utmTerm: "utmTerm",
          utmContent: "utmContent",
        },
        t,
      });
      if (!hasFieldErrors && message) {
        toast.error(message);
      }
    }
  };

  const channelSelectOptions = CHANNEL_OPTIONS.map((ch) => ({
    value: ch,
    label: getChannelLabel(t, ch),
  }));

  const fallbackJobOption: JobOption | null = (() => {
    if (lockJob && defaultJobId && !jobs.some((j) => j.id === defaultJobId)) {
      return { id: defaultJobId, title: defaultJobId };
    }
    if (isEdit && link?.jobId && !jobs.some((j) => j.id === link.jobId)) {
      return { id: link.jobId, title: link.jobTitle || link.jobId };
    }
    return null;
  })();

  const normalizedJobs = fallbackJobOption
    ? [fallbackJobOption, ...jobs]
    : jobs;

  const jobSelectOptions = [
    ...(lockJob
      ? []
      : [{ value: "ALL", label: t("sourcing.modal.allJobsOption") }]),
    ...normalizedJobs.map((j) => ({ value: j.id, label: j.title })),
  ];

  const isPending = createMutation.isPending || updateMutation.isPending;

  return (
    <FormModal
      isOpen={isOpen}
      onClose={onClose}
      onSubmit={handleSubmit}
      title={
        isEdit
          ? t("sourcing.details.editTitle")
          : t("sourcing.modal.createTitle")
      }
      description={
        isEdit && link
          ? `${link.name} (${link.token})`
          : t("sourcing.modal.createDesc")
      }
      size="md"
      noValidate={true}
      isSubmitting={isPending}
      submitDisabled={!name.trim() || (isEdit && !isDirty)}
      submitLabel={
        isEdit ? t("common.saveChanges") : t("sourcing.modal.createBtn")
      }
      savingLabel={
        isEdit ? t("common.saving") : t("sourcing.modal.creatingBtn")
      }
      cancelLabel={t("common.cancel")}
      error={formError}
      bodyClassName="space-y-4"
    >
      {/* Link Name */}
      <div className="space-y-1.5">
        <label
          htmlFor="tracking-link-name-input"
          className="text-xs font-bold text-foreground block"
        >
          {t("sourcing.modal.linkNameLabel")}
          <span className="text-destructive ml-1" aria-hidden="true">
            *
          </span>
        </label>
        <Input
          id="tracking-link-name-input"
          name="name"
          maxLength={TRACKING_LINK_FIELD_MAX_LENGTH}
          aria-label={t("sourcing.modal.linkNameLabel")}
          aria-invalid={Boolean(fieldErrors.name) || undefined}
          aria-describedby={
            fieldErrors.name ? "tracking-link-name-input-error" : undefined
          }
          type="text"
          value={name}
          disabled={isPending}
          placeholder={t("sourcing.modal.linkNamePlaceholder")}
          onChange={(e) => {
            setName(e.target.value);
            clearFieldError("name");
          }}
          className="h-9 text-xs"
        />
        <FieldError
          id="tracking-link-name-input-error"
          message={fieldErrors.name}
        />
      </div>

      {/* Source Channel */}
      <div className="space-y-1.5">
        <label
          htmlFor="tracking-link-source-trigger"
          className="text-xs font-bold text-foreground block"
        >
          {t("sourcing.modal.sourceLabel")}
        </label>
        <CustomSelect
          id="tracking-link-source"
          aria-label={t("sourcing.modal.sourceLabel")}
          value={source}
          options={channelSelectOptions}
          onChange={handleChannelChange}
          disabled={isPending}
          className="w-full"
          triggerClassName="w-full text-xs h-9 bg-background border-input rounded-md"
        />
      </div>

      {/* Custom Source Input when OTHER */}
      {source === SourcingChannel.OTHER && (
        <div className="space-y-1.5">
          <label
            htmlFor="tracking-link-custom-source-input"
            className="text-xs font-bold text-foreground block"
          >
            {t("sourcing.modal.customSourceLabel")}
          </label>
          <Input
            id="tracking-link-custom-source-input"
            name="customSource"
            maxLength={TRACKING_LINK_FIELD_MAX_LENGTH}
            aria-label={t("sourcing.modal.customSourceLabel")}
            aria-invalid={Boolean(fieldErrors.customSource) || undefined}
            aria-describedby={
              fieldErrors.customSource
                ? "tracking-link-custom-source-input-error"
                : undefined
            }
            type="text"
            value={customSource}
            disabled={isPending}
            placeholder={t("sourcing.modal.customSourcePlaceholder")}
            onChange={(e) => {
              setCustomSource(e.target.value);
              clearFieldError("customSource");
            }}
            className="h-9 text-xs"
          />
          <FieldError
            id="tracking-link-custom-source-input-error"
            message={fieldErrors.customSource}
          />
        </div>
      )}

      {/* Job Scope */}
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label
            htmlFor="tracking-link-job-trigger"
            className="text-xs font-bold text-foreground"
          >
            {t("sourcing.modal.jobLabel")}
          </label>
          {lockJob && (
            <span className="text-[11px] font-medium text-muted-foreground flex items-center gap-1">
              <Lock className="h-3 w-3" aria-hidden="true" />
              {t("sourcing.modal.jobLocked")}
            </span>
          )}
        </div>
        <CustomSelect
          id="tracking-link-job"
          aria-label={t("sourcing.modal.jobLabel")}
          value={lockJob && defaultJobId ? defaultJobId : jobId}
          options={jobSelectOptions}
          onChange={setJobId}
          disabled={isPending || lockJob}
          icon={lockJob ? Lock : undefined}
          className="w-full"
          triggerClassName={cn(
            "w-full text-xs h-9 bg-background border-input rounded-md",
            lockJob && "bg-muted/50 opacity-80 cursor-not-allowed",
          )}
        />
      </div>

      {/* UTM Parameters Section */}
      <TrackingLinkUtmFields
        utmSource={utmSource}
        utmMedium={utmMedium}
        utmCampaign={utmCampaign}
        utmTerm={utmTerm}
        utmContent={utmContent}
        onChangeUtmSource={setUtmSource}
        onChangeUtmMedium={setUtmMedium}
        onChangeUtmCampaign={setUtmCampaign}
        onChangeUtmTerm={setUtmTerm}
        onChangeUtmContent={setUtmContent}
        isPending={isPending}
        fieldErrors={fieldErrors}
        clearFieldError={clearFieldError}
      />
    </FormModal>
  );
}
