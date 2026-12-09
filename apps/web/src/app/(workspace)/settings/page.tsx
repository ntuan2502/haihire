"use client";

import { Building2 } from "lucide-react";
import { SettingsCard } from "@/components/settings/settings-card";
import { SettingsReadOnlyBanner } from "@/components/settings/settings-read-only-banner";
import { OrgLogoCard } from "@/components/settings/general/org-logo-card";
import { OrgCareersPortalCard } from "@/components/settings/general/org-careers-portal-card";
import { OrgDangerZoneCard } from "@/components/settings/general/org-danger-zone-card";
import {
  FormActionBar,
  LoadingSpinner,
  OrganizationLogo,
  PageHeader,
  StatusState,
  FieldError,
} from "@/components/shared";
import { cn } from "@/lib/utils";
import { useState, type FormEvent } from "react";
import { useAuth } from "@/context/auth-context";
import { useHasPermission } from "@/hooks/use-has-permission";
import { useClientHost } from "@/hooks/use-client-host";
import { useMyOrg, useUpdateMyOrgMutation } from "@/hooks/use-queries";
import { Input } from "@/components/ui/input";
import {
  ORG_NAME_MAX_LENGTH,
  ORG_NAME_MIN_LENGTH,
  ORG_SLUG_MAX_LENGTH,
  ORG_SLUG_MIN_LENGTH,
  isValidOrganizationSlug,
  sanitizeOrganizationSlugInput,
} from "@haihire/shared";
import { useI18n } from "@/i18n";
import { useFormErrors } from "@/hooks/use-form-errors";
import { toast } from "@/lib/toast";

export default function GeneralSettingsPage() {
  const { user, updateUserOrg, isOwner } = useAuth();
  const canView = useHasPermission("org:view");
  const canEdit = useHasPermission("org:update");
  const { t } = useI18n();
  const { data: org, isLoading: isOrgLoading } = useMyOrg({
    enabled: canView,
  });
  const updateOrgMutation = useUpdateMyOrgMutation();

  const savedOrg = org ?? user?.organization;

  // Draft overrides derived from server org data (avoids prop-to-state useEffect mirroring)
  const [orgNameDraft, setOrgName] = useState<string | null>(null);
  const [orgSlugDraft, setOrgSlug] = useState<string | null>(null);
  const orgName = orgNameDraft ?? (savedOrg?.name || "");
  const orgSlug = orgSlugDraft ?? (savedOrg?.slug || "");
  const {
    fieldErrors,
    setFieldErrors,
    setFieldError,
    clearFieldError,
    clearAllErrors,
    applyValidationErrors,
    applyApiError,
  } = useFormErrors<"name" | "slug">({
    order: ["name", "slug"],
    idMap: {
      name: "org-name-input",
      slug: "org-slug-input",
    },
  });
  const displayHost = useClientHost("localhost:3000");
  const persistedOrgSlug = savedOrg?.slug || "";

  const hasProfileChanges =
    orgName.trim() !== (savedOrg?.name ?? "") ||
    orgSlug.trim().toLowerCase() !== (savedOrg?.slug ?? "");
  const hasRequiredProfileFields = Boolean(orgName.trim() && orgSlug.trim());
  const canSaveProfile =
    canEdit &&
    !isOrgLoading &&
    !updateOrgMutation.isPending &&
    hasProfileChanges &&
    hasRequiredProfileFields;

  // Handle saving organization profile
  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (!canSaveProfile) return;

    const trimmedName = orgName.trim();
    const trimmedSlug = orgSlug.toLowerCase().trim();
    const validationErrors: { name?: string; slug?: string } = {};

    if (!trimmedName) {
      validationErrors.name = t("settings.orgNameRequiredError");
    } else if (trimmedName.length < ORG_NAME_MIN_LENGTH) {
      validationErrors.name = t("validation.orgNameMinLength", {
        min: ORG_NAME_MIN_LENGTH,
      });
    } else if (trimmedName.length > ORG_NAME_MAX_LENGTH) {
      validationErrors.name = t("validation.maxLength", {
        max: ORG_NAME_MAX_LENGTH,
      });
    }
    if (!trimmedSlug) {
      validationErrors.slug = t("settings.orgSlugRequiredError");
    } else if (!isValidOrganizationSlug(trimmedSlug)) {
      validationErrors.slug = t("validation.orgSlugInvalid", {
        min: ORG_SLUG_MIN_LENGTH,
      });
    }

    if (applyValidationErrors(validationErrors)) {
      return;
    }

    clearAllErrors();

    try {
      const updated = await updateOrgMutation.mutateAsync({
        name: trimmedName,
        slug: trimmedSlug,
      });

      if (updated) {
        updateUserOrg(updated);
      }
      setOrgName(null);
      setOrgSlug(null);

      toast.success(t("settings.orgSavedSuccess"));
    } catch (err: unknown) {
      const { hasFieldErrors, message } = applyApiError(err, {
        fieldMap: { name: "name", slug: "slug" },
        codeToField: {
          ORG_SLUG_ALREADY_EXISTS: "slug",
          ORG_NAME_REQUIRED: "name",
        },
        setFormErrorOnUnmapped: false,
        t,
      });
      if (!hasFieldErrors && message) {
        toast.error(message);
      }
    }
  };

  if (!canView) {
    return (
      <div className="w-full space-y-6 animate-in fade-in duration-200">
        <PageHeader
          title={t("settings.tabs.general")}
          subtitle={t("settings.tabs.generalSub")}
          icon={Building2}
          bordered
        />
        <StatusState
          status="403"
          variant="card"
          actionLabel={t("nav.dashboard")}
          actionHref="/dashboard"
        />
      </div>
    );
  }

  if (isOrgLoading && !savedOrg) {
    return <LoadingSpinner />;
  }

  return (
    <div className="w-full min-w-0 space-y-6 animate-in fade-in duration-200">
      <PageHeader
        title={t("settings.tabs.general")}
        subtitle={t("settings.tabs.generalSub")}
        icon={Building2}
        bordered
      />

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* CARD 1: Organization profile */}
        <SettingsCard className="xl:col-span-7 space-y-5">
          {/* Card Header */}
          <div className="flex items-start gap-3 pb-4 border-b border-border">
            <OrganizationLogo
              name={savedOrg?.name}
              logoUrl={savedOrg?.logoUrl}
              size="lg"
              decorative
            />
            <div className="min-w-0 flex-1">
              <h2 className="text-sm font-semibold text-foreground">
                {t("settings.tabs.generalSub")}
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                {t("settings.generalProfileDesc")}
              </p>
            </div>
          </div>

          {!canEdit && <SettingsReadOnlyBanner />}

          {/* Organization Logo Management */}
          <OrgLogoCard
            savedOrg={savedOrg}
            canEdit={canEdit}
            isOrgLoading={isOrgLoading}
            onOrgUpdated={updateUserOrg}
          />

          {/* Profile Form */}
          <form onSubmit={handleSaveProfile} noValidate className="space-y-4">
            {/* Organization name */}
            <div>
              <label
                htmlFor="org-name-input"
                className="block text-xs font-medium text-foreground mb-1.5"
              >
                {t("settings.workspaceName")}{" "}
                <span className="text-destructive" aria-hidden="true">
                  *
                </span>
              </label>
              <Input
                id="org-name-input"
                type="text"
                maxLength={ORG_NAME_MAX_LENGTH}
                aria-invalid={Boolean(fieldErrors.name) || undefined}
                aria-describedby={
                  fieldErrors.name ? "org-name-input-error" : undefined
                }
                placeholder={t("settings.placeholders.orgName")}
                value={orgName}
                onChange={(e) => {
                  setOrgName(e.target.value);
                  clearFieldError("name");
                }}
                required
                disabled={
                  !canEdit || isOrgLoading || updateOrgMutation.isPending
                }
              />
              <FieldError
                id="org-name-input-error"
                message={fieldErrors.name}
              />
            </div>

            {/* URL slug */}
            <div>
              <label
                htmlFor="org-slug-input"
                className="block text-xs font-medium text-foreground mb-1.5"
              >
                {t("settings.urlSlug")}{" "}
                <span className="text-destructive" aria-hidden="true">
                  *
                </span>
              </label>
              <div
                className={cn(
                  "flex flex-col sm:flex-row sm:items-center rounded-md border bg-transparent dark:bg-input/30 overflow-hidden shadow-xs",
                  (!canEdit || isOrgLoading || updateOrgMutation.isPending) &&
                    "opacity-50 cursor-not-allowed",
                  fieldErrors.slug
                    ? "border-destructive ring-[3px] ring-destructive/20 dark:ring-destructive/40"
                    : "border-input focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50",
                )}
              >
                <span className="h-9 px-3 inline-flex items-center bg-muted text-muted-foreground text-xs font-medium select-none border-b sm:border-b-0 sm:border-r border-input sm:shrink-0 sm:max-w-[55%]">
                  <span className="truncate">{displayHost}/</span>
                </span>
                <input
                  id="org-slug-input"
                  name="orgSlug"
                  aria-label={t("settings.urlSlug")}
                  aria-invalid={Boolean(fieldErrors.slug) || undefined}
                  aria-describedby={
                    fieldErrors.slug ? "org-slug-input-error" : undefined
                  }
                  type="text"
                  maxLength={ORG_SLUG_MAX_LENGTH}
                  placeholder={
                    t("settings.placeholders.orgName")
                      ? t("settings.placeholders.orgSlug")
                      : undefined
                  }
                  value={orgSlug}
                  onChange={(e) => {
                    setOrgSlug(sanitizeOrganizationSlugInput(e.target.value));
                    clearFieldError("slug");
                  }}
                  onBlur={() => {
                    const trimmed = orgSlug.toLowerCase().trim();
                    if (trimmed && !isValidOrganizationSlug(trimmed)) {
                      setFieldError(
                        "slug",
                        t("validation.orgSlugInvalid", {
                          min: ORG_SLUG_MIN_LENGTH,
                        }),
                      );
                    }
                  }}
                  className="w-full min-w-0 sm:flex-1 h-9 px-3 text-base md:text-sm bg-transparent text-foreground placeholder:text-muted-foreground outline-none disabled:cursor-not-allowed"
                  required
                  disabled={
                    !canEdit || isOrgLoading || updateOrgMutation.isPending
                  }
                />
              </div>
              <FieldError
                id="org-slug-input-error"
                message={fieldErrors.slug}
              />
              <p className="text-[11px] text-muted-foreground mt-1.5">
                {t("settings.slugHint")}
              </p>
            </div>

            {/* Save Button */}
            {canEdit && (
              <FormActionBar
                onCancel={() => {
                  setOrgName(null);
                  setOrgSlug(null);
                  setFieldErrors({});
                }}
                cancelDisabled={!hasProfileChanges}
                isSubmitting={updateOrgMutation.isPending}
                submitDisabled={!canSaveProfile}
                isDirty={hasProfileChanges}
                showDirtyHint
                submitLabel={t("common.saveChanges")}
              />
            )}
          </form>
        </SettingsCard>

        {/* Right Column: Workspace Careers Portal + Danger zone (Owner / Member) */}
        <div className="xl:col-span-5 min-w-0 space-y-6">
          <OrgCareersPortalCard
            displayHost={displayHost}
            orgSlug={persistedOrgSlug}
          />

          <OrgDangerZoneCard
            isOwner={isOwner}
            organizationName={savedOrg?.name}
            persistedOrgSlug={persistedOrgSlug}
          />
        </div>
      </div>
    </div>
  );
}
