"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Building2, RotateCcw } from "lucide-react";
import {
  APP_ERROR_CODES,
  ORG_SLUG_MAX_LENGTH,
  SOFT_DELETE_RECOVERY_DAYS,
  TRASH_EXPIRING_SOON_DAYS,
  isValidOrganizationSlug,
  sanitizeOrganizationSlugInput,
  type DeletedOrganizationItem,
} from "@haihire/shared";
import { AppButton, OrganizationLogo } from "@/components/shared";
import { SettingsCard } from "@/components/settings/settings-card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { useDeletedOrgs, useRestoreOrgMutation } from "@/hooks/use-queries";
import { useI18n } from "@/i18n";
import { getApiErrorMessage } from "@/lib/api-error";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";

function buildRestoredSlugSuggestion(slug: string): string {
  const suffix = "-restored";
  const maxBaseLength = ORG_SLUG_MAX_LENGTH - suffix.length;
  const trimmedBase = slug.slice(0, maxBaseLength).replace(/-+$/, "");
  return trimmedBase ? `${trimmedBase}${suffix}` : "org-restored";
}

function extractErrorCode(error: unknown): string | null {
  if (!error || typeof error !== "object") return null;
  if ("response" in error) {
    const data = (error as { response?: { data?: { code?: unknown } } })
      .response?.data;
    if (data && typeof data.code === "string") {
      return data.code;
    }
  }
  if (
    "code" in error &&
    typeof (error as { code?: unknown }).code === "string"
  ) {
    return (error as { code: string }).code;
  }
  return null;
}

export interface DeletedOrganizationsCardProps {
  redirectToDashboard?: boolean;
  className?: string;
}

export function DeletedOrganizationsCard({
  redirectToDashboard = false,
  className,
}: DeletedOrganizationsCardProps) {
  const { t } = useI18n();
  const router = useRouter();
  const { data: deletedOrgs, isLoading } = useDeletedOrgs();
  const restoreOrgMutation = useRestoreOrgMutation();

  const [conflictOrgId, setConflictOrgId] = useState<string | null>(null);
  const [slugDrafts, setSlugDrafts] = useState<Record<string, string>>({});
  const [restoringId, setRestoringId] = useState<string | null>(null);

  if (isLoading || !deletedOrgs || deletedOrgs.length === 0) {
    return null;
  }

  const handleRestore = async (
    org: DeletedOrganizationItem,
    explicitNewSlug?: string,
  ) => {
    setRestoringId(org.id);
    try {
      const normalizedSlug = explicitNewSlug?.trim().toLowerCase() || undefined;
      await restoreOrgMutation.mutateAsync({
        id: org.id,
        newSlug: normalizedSlug,
      });
      setConflictOrgId((prev) => (prev === org.id ? null : prev));
      toast.success(
        t("settings.deletedOrgs.restoreSuccess", { name: org.name }),
      );
      if (redirectToDashboard) {
        router.push("/dashboard");
      }
    } catch (err: unknown) {
      if (extractErrorCode(err) === APP_ERROR_CODES.RESTORE_CONFLICT_SLUG) {
        setConflictOrgId(org.id);
        setSlugDrafts((prev) => ({
          ...prev,
          [org.id]: prev[org.id] ?? buildRestoredSlugSuggestion(org.slug),
        }));
      }
      toast.error(
        getApiErrorMessage(err, t, "settings.deletedOrgs.restoreError"),
      );
    } finally {
      setRestoringId((prev) => (prev === org.id ? null : prev));
    }
  };

  return (
    <SettingsCard
      data-testid="deleted-orgs-card"
      className={cn("space-y-4", className)}
    >
      <div className="flex items-start gap-3 border-b border-border pb-4">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-border bg-muted/60 text-foreground">
          <Building2 className="h-5 w-5" aria-hidden="true" />
        </div>
        <div>
          <h2 className="text-sm font-semibold text-foreground">
            {t("settings.deletedOrgs.title")}
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {t("settings.deletedOrgs.description", {
              days: SOFT_DELETE_RECOVERY_DAYS,
            })}
          </p>
        </div>
      </div>

      <div className="space-y-3">
        {deletedOrgs.map((org) => {
          const isRestoring = restoringId === org.id;
          const needsSlugInput = !org.slugAvailable || conflictOrgId === org.id;
          const draftSlug =
            slugDrafts[org.id] ?? buildRestoredSlugSuggestion(org.slug);

          return (
            <div
              key={org.id}
              data-testid={`deleted-org-${org.id}`}
              className="rounded-lg border border-border bg-background/60 p-4 space-y-3"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3 min-w-0">
                  <OrganizationLogo
                    name={org.name}
                    logoUrl={org.logoUrl}
                    size="md"
                    decorative
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-semibold text-foreground">
                        {org.name}
                      </p>
                      <Badge
                        variant={
                          org.daysRemaining <= TRASH_EXPIRING_SOON_DAYS
                            ? "destructive"
                            : "secondary"
                        }
                        className="text-xs"
                      >
                        {t("settings.trash.daysRemaining", {
                          days: org.daysRemaining,
                        })}
                      </Badge>
                    </div>
                    <p className="truncate text-xs text-muted-foreground">
                      {`/${org.slug}`}
                    </p>
                  </div>
                </div>

                {!needsSlugInput && (
                  <AppButton
                    type="button"
                    variant="outline"
                    icon={RotateCcw}
                    pending={isRestoring}
                    disabled={restoreOrgMutation.isPending}
                    onClick={() => void handleRestore(org)}
                    className="self-end sm:self-auto shrink-0"
                  >
                    {t("settings.deletedOrgs.restoreButton")}
                  </AppButton>
                )}
              </div>

              {needsSlugInput && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleRestore(org, draftSlug);
                  }}
                  className="space-y-2 border-t border-border pt-3"
                >
                  <div className="flex items-start gap-2 text-xs text-amber-700 dark:text-amber-300">
                    <AlertTriangle
                      className="mt-0.5 h-3.5 w-3.5 shrink-0"
                      aria-hidden="true"
                    />
                    <span>{t("settings.deletedOrgs.slugTakenNotice")}</span>
                  </div>
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <Input
                      type="text"
                      maxLength={ORG_SLUG_MAX_LENGTH}
                      value={draftSlug}
                      aria-label={t("settings.deletedOrgs.newSlugPlaceholder")}
                      placeholder={t("settings.deletedOrgs.newSlugPlaceholder")}
                      onChange={(e) =>
                        setSlugDrafts((prev) => ({
                          ...prev,
                          [org.id]: sanitizeOrganizationSlugInput(
                            e.target.value,
                          ),
                        }))
                      }
                      className="h-9"
                    />
                    <AppButton
                      type="submit"
                      variant="default"
                      icon={RotateCcw}
                      pending={isRestoring}
                      disabled={
                        restoreOrgMutation.isPending ||
                        !isValidOrganizationSlug(draftSlug.trim())
                      }
                      className="self-end sm:self-auto shrink-0"
                    >
                      {t("settings.deletedOrgs.confirmRestoreSlug")}
                    </AppButton>
                  </div>
                </form>
              )}
            </div>
          );
        })}
      </div>
    </SettingsCard>
  );
}
