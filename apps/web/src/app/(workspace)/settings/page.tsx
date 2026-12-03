"use client";

import {
  Building2,
  AlertTriangle,
  Trash2,
  Globe,
  ExternalLink,
  LogOut,
} from "lucide-react";
import { SettingsButton } from "@/components/settings/settings-button";
import { SettingsCard } from "@/components/settings/settings-card";
import { SettingsReadOnlyBanner } from "@/components/settings/settings-read-only-banner";
import { OrgLogoCard } from "@/components/settings/general/org-logo-card";
import { LeaveOrganizationModal } from "@/components/settings/leave-organization-modal";
import { buttonVariants } from "@/components/ui/button";
import { FormActionBar } from "@/components/shared/form-action-bar";
import { cn } from "@/lib/utils";
import { useContext, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { QueryClientContext } from "@tanstack/react-query";
import { useAuth } from "@/context/auth-context";
import { useHasPermission } from "@/hooks/use-has-permission";
import {
  useMyOrg,
  useUpdateMyOrgMutation,
  useDeleteMyOrgMutation,
} from "@/hooks/use-queries";
import { Input } from "@/components/ui/input";
import {
  ConfirmDestructiveModal,
  LoadingSpinner,
  OrganizationLogo,
  PageHeader,
  StatusState,
} from "@/components/shared";
import { isValidOrganizationSlug } from "@haihire/shared";
import { useI18n } from "@/i18n";
import { getApiErrorMessage, mapApiFieldErrors } from "@/lib/api-error";
import {
  FieldError,
  focusFirstInvalidField,
} from "@/components/shared/field-error";
import { toast } from "@/lib/toast";

export default function GeneralSettingsPage() {
  const router = useRouter();
  const { user, updateUserOrg, refreshUser, isOwner } = useAuth();
  const canView = useHasPermission("org:view");
  const canEdit = useHasPermission("org:update");
  const { t } = useI18n();
  const { data: org, isLoading: isOrgLoading } = useMyOrg({
    enabled: canView,
  });
  const updateOrgMutation = useUpdateMyOrgMutation();
  const deleteOrgMutation = useDeleteMyOrgMutation();

  const savedOrg = org ?? user?.organization;

  // Draft overrides derived from server org data (avoids prop-to-state useEffect mirroring)
  const [orgNameDraft, setOrgName] = useState<string | null>(null);
  const [orgSlugDraft, setOrgSlug] = useState<string | null>(null);
  const orgName = orgNameDraft ?? (savedOrg?.name || "");
  const orgSlug = orgSlugDraft ?? (savedOrg?.slug || "");
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [leaveModalOpen, setLeaveModalOpen] = useState(false);
  const [isFinalizingDelete, setIsFinalizingDelete] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{
    name?: string;
    slug?: string;
  }>({});
  const [appHost] = useState(() =>
    typeof window !== "undefined" ? window.location.host : "",
  );

  const clearFieldError = (field: "name" | "slug") => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const displayHost = appHost || "localhost:3000";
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
    } else if (trimmedName.length < 2) {
      validationErrors.name = t("validation.orgNameMinLength");
    }
    if (!trimmedSlug) {
      validationErrors.slug = t("settings.orgSlugRequiredError");
    } else if (!isValidOrganizationSlug(trimmedSlug)) {
      validationErrors.slug = t("validation.orgSlugInvalid");
    }

    if (Object.keys(validationErrors).length > 0) {
      setFieldErrors(validationErrors);
      focusFirstInvalidField(["name", "slug"], validationErrors, {
        name: "org-name-input",
        slug: "org-slug-input",
      });
      return;
    }

    setFieldErrors({});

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
      const apiFieldErrors = mapApiFieldErrors<"name" | "slug">(err, {
        fieldMap: { name: "name", slug: "slug" },
        codeToField: {
          ORG_SLUG_ALREADY_EXISTS: "slug",
          ORG_NAME_REQUIRED: "name",
        },
        t,
      });
      if (Object.keys(apiFieldErrors).length > 0) {
        setFieldErrors(apiFieldErrors);
        focusFirstInvalidField(["name", "slug"], apiFieldErrors, {
          name: "org-name-input",
          slug: "org-slug-input",
        });
      } else {
        toast.error(getApiErrorMessage(err, t));
      }
    }
  };

  // Handle deleting organization
  const queryClient = useContext(QueryClientContext) ?? null;
  const handleDeleteOrg = async () => {
    setIsFinalizingDelete(true);
    try {
      await deleteOrgMutation.mutateAsync();
      queryClient?.clear();
      await refreshUser();
      toast.success(t("settings.deleteOrgSuccess"));
      setDeleteModalOpen(false);
      router.replace("/auth/onboarding");
    } catch (err) {
      console.error("Failed to delete organization:", err);
      toast.error(getApiErrorMessage(err, t));
    } finally {
      setIsFinalizingDelete(false);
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
    <div className="w-full space-y-6 animate-in fade-in duration-200">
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
            <div>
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
                className="text-xs"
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
                  fieldErrors.slug
                    ? "border-destructive ring-[3px] ring-destructive/20 dark:ring-destructive/40"
                    : "border-input focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50",
                )}
              >
                <span
                  suppressHydrationWarning
                  className="px-3 py-2 sm:py-0 sm:h-9 inline-flex items-center bg-muted text-muted-foreground text-xs font-medium select-none border-b sm:border-b-0 sm:border-r border-input sm:shrink-0 sm:max-w-[55%] truncate"
                >
                  {displayHost}/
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
                  placeholder={t("settings.placeholders.orgSlug")}
                  value={orgSlug}
                  onChange={(e) => {
                    setOrgSlug(
                      e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""),
                    );
                    clearFieldError("slug");
                  }}
                  onBlur={() => {
                    const trimmed = orgSlug.toLowerCase().trim();
                    if (trimmed && !isValidOrganizationSlug(trimmed)) {
                      setFieldErrors((prev) => ({
                        ...prev,
                        slug: t("validation.orgSlugInvalid"),
                      }));
                    }
                  }}
                  className="w-full min-w-0 flex-1 h-9 px-3 text-xs bg-transparent text-foreground placeholder:text-muted-foreground outline-none"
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
                className="pt-2"
              />
            )}
          </form>
        </SettingsCard>

        {/* Right Column: Workspace Careers Portal + Danger zone (Owner only) */}
        <div className="xl:col-span-5 space-y-6">
          <SettingsCard className="space-y-4">
            <div className="flex items-start gap-3 pb-4 border-b border-border">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-muted/60 text-foreground shrink-0">
                <Globe className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-foreground">
                  {t("settings.publicJobBoardLink")}
                </h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {t("settings.workspaceSummaryDesc")}
                </p>
              </div>
            </div>

            <div className="rounded-lg border border-border bg-muted/40 p-3.5 space-y-1.5">
              <p className="text-[11px] font-semibold text-muted-foreground">
                {t("settings.urlSlug")}
              </p>
              <p
                suppressHydrationWarning
                className="text-xs font-mono text-foreground break-all"
              >
                {displayHost}/careers/{orgSlug || "..."}
              </p>
            </div>

            <Link
              href={orgSlug ? `/careers/${orgSlug}` : "/careers"}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(
                buttonVariants({ variant: "outline", size: "sm" }),
                "gap-2 text-xs font-semibold",
              )}
            >
              <span>{t("settings.openPublicCareers")}</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </SettingsCard>

          <div className="rounded-xl border border-destructive/30 bg-card text-card-foreground p-5 sm:p-6 shadow-xs space-y-4">
            {/* Danger Header */}
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-destructive/10 border border-destructive/20 text-destructive shrink-0">
                <AlertTriangle className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-destructive">
                  {t("settings.dangerZone")}
                </h2>
                <p className="text-xs text-destructive/80 mt-0.5">
                  {t("settings.dangerZoneDesc")}
                </p>
              </div>
            </div>

            {isOwner ? (
              <>
                <div className="border-t border-destructive/20 pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h3 className="text-xs font-semibold text-foreground">
                      {t("settings.deleteOrg")}
                    </h3>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      {t("settings.deleteOrgDesc")}
                    </p>
                  </div>

                  <SettingsButton
                    type="button"
                    variant="destructive"
                    icon={Trash2}
                    onClick={() => setDeleteModalOpen(true)}
                  >
                    {t("common.delete")}
                  </SettingsButton>
                </div>

                <div className="border-t border-destructive/15 pt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <p className="text-[11px] text-muted-foreground">
                    {t("settings.ownerLeaveHint")}
                  </p>
                  <Link
                    href="/settings/members"
                    className={cn(
                      buttonVariants({ variant: "outline", size: "sm" }),
                      "text-xs font-medium shrink-0",
                    )}
                  >
                    {t("settings.goToMembersTransfer")}
                  </Link>
                </div>
              </>
            ) : (
              <div className="border-t border-destructive/20 pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h3 className="text-xs font-semibold text-foreground">
                    {t("settings.leaveOrg")}
                  </h3>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    {t("settings.leaveOrgDesc")}
                  </p>
                </div>

                <SettingsButton
                  type="button"
                  variant="destructive"
                  icon={LogOut}
                  onClick={() => setLeaveModalOpen(true)}
                >
                  {t("settings.leaveOrgButton")}
                </SettingsButton>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ================= DELETE ORGANIZATION CONFIRMATION MODAL ================= */}
      <ConfirmDestructiveModal
        isOpen={deleteModalOpen}
        onClose={() => setDeleteModalOpen(false)}
        onConfirm={handleDeleteOrg}
        title={t("settings.deleteOrg")}
        description={t("settings.dangerZoneDesc")}
        notice={t("settings.deleteOrgConfirmPrompt", {
          slug: persistedOrgSlug,
        })}
        confirmMatchText={persistedOrgSlug}
        confirmButtonLabel={t("settings.deleteOrgButton")}
        cancelButtonLabel={t("common.cancel")}
        isLoading={deleteOrgMutation.isPending || isFinalizingDelete}
        variant="danger"
      />

      {/* ================= LEAVE ORGANIZATION CONFIRMATION MODAL ================= */}
      <LeaveOrganizationModal
        isOpen={leaveModalOpen}
        organizationName={savedOrg?.name}
        onClose={() => setLeaveModalOpen(false)}
      />
    </div>
  );
}
