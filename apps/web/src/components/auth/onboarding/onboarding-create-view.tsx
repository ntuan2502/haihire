"use client";

import { type ChangeEvent, type FormEvent } from "react";
import { ArrowLeft } from "lucide-react";
import { ORG_NAME_MAX_LENGTH, ORG_SLUG_MAX_LENGTH } from "@haihire/shared";
import { FieldError, AppButton } from "@/components/shared";
import { Input } from "@/components/ui/input";
import { useI18n } from "@/i18n";
import { cn } from "cn";

interface OnboardingCreateViewProps {
  hasExistingOrgs: boolean;
  onSwitchMode: (mode: "select" | "create" | "join") => void;
  onSubmit: (e: FormEvent) => void;
  orgName: string;
  onNameChange: (e: ChangeEvent<HTMLInputElement>) => void;
  slug: string;
  onSlugChange: (e: ChangeEvent<HTMLInputElement>) => void;
  onSlugBlur?: () => void;
  fieldErrors?: { name?: string; slug?: string };
  displayHost: string;
  submitting: boolean;
}

export function OnboardingCreateView({
  hasExistingOrgs,
  onSwitchMode,
  onSubmit,
  orgName,
  onNameChange,
  slug,
  onSlugChange,
  onSlugBlur,
  fieldErrors = {},
  displayHost,
  submitting,
}: OnboardingCreateViewProps) {
  const { t } = useI18n();

  return (
    <div>
      {hasExistingOrgs && (
        <button
          type="button"
          onClick={() => onSwitchMode("select")}
          className="mb-4 inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          {t("onboarding.backToSelect")}
        </button>
      )}

      {/* Header */}
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          {t("onboarding.createOrgTitle")}
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          {t("onboarding.createOrgSubtitle")}
        </p>
      </div>

      {/* Form */}
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        <div>
          <label
            htmlFor="onboarding-org-name"
            className="block text-xs font-semibold text-foreground mb-1.5"
          >
            {t("onboarding.orgNameLabel")}{" "}
            <span className="text-destructive" aria-hidden="true">
              *
            </span>
          </label>
          <Input
            id="onboarding-org-name"
            type="text"
            maxLength={ORG_NAME_MAX_LENGTH}
            required
            aria-invalid={Boolean(fieldErrors.name) || undefined}
            aria-describedby={
              fieldErrors.name ? "onboarding-org-name-error" : undefined
            }
            placeholder={t("onboarding.orgNamePlaceholder")}
            value={orgName}
            onChange={onNameChange}
            className="h-10 rounded-md border-input bg-background text-sm"
          />
          <FieldError
            id="onboarding-org-name-error"
            message={fieldErrors.name}
          />
        </div>

        <div>
          <label
            htmlFor="onboarding-org-slug"
            className="block text-xs font-semibold text-foreground mb-1.5"
          >
            {t("onboarding.slugLabel")}{" "}
            <span className="text-destructive" aria-hidden="true">
              *
            </span>
          </label>
          <div
            className={cn(
              "flex flex-col sm:flex-row sm:items-center rounded-md border bg-muted/50 overflow-hidden",
              fieldErrors.slug
                ? "border-destructive ring-[3px] ring-destructive/20 dark:ring-destructive/40"
                : "border-input focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50",
            )}
          >
            <span className="px-3 py-2 sm:py-0 text-xs text-muted-foreground font-mono select-none border-b sm:border-b-0 sm:border-r border-input sm:shrink-0 sm:max-w-[45%] truncate">
              {displayHost ? `${displayHost}/` : "workspace/"}
            </span>
            <input
              id="onboarding-org-slug"
              type="text"
              maxLength={ORG_SLUG_MAX_LENGTH}
              required
              aria-invalid={Boolean(fieldErrors.slug) || undefined}
              aria-describedby={
                fieldErrors.slug ? "onboarding-org-slug-error" : undefined
              }
              placeholder={t("onboarding.slugPlaceholder")}
              value={slug}
              onChange={onSlugChange}
              onBlur={onSlugBlur}
              className="h-10 w-full min-w-0 flex-1 bg-background px-3 text-sm font-mono outline-hidden"
            />
          </div>
          <FieldError
            id="onboarding-org-slug-error"
            message={fieldErrors.slug}
          />
          <p className="text-[11px] text-muted-foreground mt-1">
            {t("onboarding.slugHint")}
          </p>
        </div>

        <AppButton
          type="submit"
          size="lg"
          pending={submitting}
          disabled={!orgName.trim() || !slug.trim()}
          className="w-full mt-2"
        >
          {submitting
            ? t("onboarding.creatingOrg")
            : t("onboarding.createOrgButton")}
        </AppButton>
      </form>

      {/* Footer switch link */}
      <div className="mt-6 text-center">
        <button
          type="button"
          onClick={() => onSwitchMode("join")}
          className="text-sm font-medium text-primary hover:text-primary/80 transition-colors cursor-pointer"
        >
          {t("onboarding.joinOrgInstead")}
        </button>
      </div>
    </div>
  );
}
