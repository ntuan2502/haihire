"use client";

import {
  useState,
  useEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
  Suspense,
  type ChangeEvent,
  type FormEvent,
} from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/context/auth-context";
import { api } from "@/lib/api";
import { useMyOrgs, useSwitchOrgMutation } from "@/hooks/use-queries";
import { queryKeys } from "@/hooks/query-keys";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Link2, AlertCircle, ArrowLeft, Loader2 } from "lucide-react";
import type { Organization } from "@/types";
import { isValidOrganizationSlug } from "@haihire/shared";
import { useI18n } from "@/i18n";
import {
  getApiErrorMessage,
  mapApiFieldErrors,
  type AppErrorSource,
} from "@/lib/api-error";
import {
  FieldError,
  focusFirstInvalidField,
} from "@/components/shared/field-error";
import { toast } from "@/lib/toast";
import { OnboardingSelectView } from "@/components/auth/onboarding/onboarding-select-view";
import { OnboardingCreateView } from "@/components/auth/onboarding/onboarding-create-view";
import { DeletedOrganizationsCard } from "@/components/settings/account/deleted-organizations-card";

const subscribeNoop = () => () => {};

function getClientHost(): string {
  return typeof window !== "undefined" ? window.location.host : "";
}

type OnboardingMode = "select" | "create" | "join";

function OnboardingContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const {
    user,
    isAuthenticated,
    updateUserOrg,
    loading: authLoading,
  } = useAuth();
  const { t } = useI18n();
  const { data: myOrgs = [], isLoading: orgsLoading } = useMyOrgs({
    enabled: isAuthenticated,
  });
  const switchOrgMutation = useSwitchOrgMutation();
  const displayHost = useSyncExternalStore(
    subscribeNoop,
    getClientHost,
    () => "",
  );

  // Derive initial mode: "select" | "create" | "join" without setState in useEffect
  const urlMode = searchParams.get("mode");
  const normalizedUrlMode: OnboardingMode | null =
    urlMode === "create" || urlMode === "join" || urlMode === "select"
      ? urlMode
      : null;
  const [manualModeSelection, setManualModeSelection] = useState<{
    mode: OnboardingMode;
    urlKey: string | null;
  } | null>(null);

  const defaultDerivedMode: OnboardingMode =
    !authLoading && !orgsLoading && !user?.organizationId && myOrgs.length === 0
      ? "create"
      : "select";

  const mode: OnboardingMode =
    normalizedUrlMode === "create" || normalizedUrlMode === "join"
      ? normalizedUrlMode
      : manualModeSelection && manualModeSelection.urlKey === urlMode
        ? manualModeSelection.mode
        : defaultDerivedMode;

  const submittingRef = useRef(false);
  const redirectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (redirectTimerRef.current) {
        clearTimeout(redirectTimerRef.current);
        redirectTimerRef.current = null;
      }
    };
  }, []);

  // Handle switching view mode and updating URL query string
  const handleSwitchMode = (newMode: OnboardingMode) => {
    const targetUrlKey = newMode === "select" ? null : newMode;
    setManualModeSelection({ mode: newMode, urlKey: targetUrlKey });
    setErrorSource(null);
    setFieldErrors({});

    const params = new URLSearchParams(searchParams.toString());
    if (newMode === "select") {
      params.delete("mode");
    } else {
      params.set("mode", newMode);
    }
    const query = params.toString();
    const newPath = query ? `/auth/onboarding?${query}` : "/auth/onboarding";
    router.push(newPath, { scroll: false });
  };

  // Create form state
  const [orgName, setOrgName] = useState("");
  const [slug, setSlug] = useState("");
  const [isSlugManuallyEdited, setIsSlugManuallyEdited] = useState(false);

  // Join form state (only invite link or code)
  const [inviteCodeOrSlug, setInviteCodeOrSlug] = useState("");

  // Status & error state
  const [submitting, setSubmitting] = useState(false);
  const [errorSource, setErrorSource] = useState<AppErrorSource | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    name?: string;
    slug?: string;
    inviteCodeOrSlug?: string;
  }>({});

  const clearFieldError = (field: "name" | "slug" | "inviteCodeOrSlug") => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
    if (errorSource) setErrorSource(null);
  };

  // Derived reactive error message: re-evaluates automatically whenever `t` (language) changes!
  const error = useMemo(() => {
    if (!errorSource) return null;
    return getApiErrorMessage(errorSource, t);
  }, [errorSource, t]);

  const slugify = (text: string) => {
    return text
      .toString()
      .toLowerCase()
      .trim()
      .replace(/\s+/g, "-") // Replace spaces with -
      .replace(/[^\w-]+/g, "") // Remove all non-word chars
      .replace(/--+/g, "-"); // Replace multiple - with single -
  };

  const handleNameChange = (e: ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setOrgName(val);
    clearFieldError("name");
    if (!isSlugManuallyEdited) {
      setSlug(slugify(val));
      clearFieldError("slug");
    }
  };

  const handleSlugChange = (e: ChangeEvent<HTMLInputElement>) => {
    setIsSlugManuallyEdited(true);
    setSlug(slugify(e.target.value));
    clearFieldError("slug");
  };

  const handleSelectOrg = async (org: Organization) => {
    if (org.id === user?.organizationId) {
      router.push("/dashboard");
      return;
    }

    try {
      await switchOrgMutation.mutateAsync(org.id);
      router.push("/dashboard");
    } catch (err: unknown) {
      console.error(err);
      setErrorSource(err);
    }
  };

  const handleCreateOrg = async (e: FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;

    const trimmedName = orgName.trim();
    const trimmedSlug = slug.trim();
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
        name: "onboarding-org-name",
        slug: "onboarding-org-slug",
      });
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    setErrorSource(null);
    setFieldErrors({});

    try {
      const res = await api.post<{ organization: Organization }>(
        "/organizations",
        {
          name: trimmedName,
          slug: trimmedSlug,
        },
      );

      const newOrg = res.data.organization;
      updateUserOrg(newOrg, "ADMIN");
      void queryClient.invalidateQueries({ queryKey: queryKeys.myOrgs() });
      toast.success(t("onboarding.orgCreatedToast", { name: newOrg.name }));

      if (redirectTimerRef.current) {
        clearTimeout(redirectTimerRef.current);
      }
      redirectTimerRef.current = setTimeout(() => {
        redirectTimerRef.current = null;
        router.push("/dashboard");
      }, 700);
    } catch (err: unknown) {
      console.error(err);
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
          name: "onboarding-org-name",
          slug: "onboarding-org-slug",
        });
      } else {
        setErrorSource(err);
      }
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const handleJoinOrg = async () => {
    if (submittingRef.current) return;
    const target = inviteCodeOrSlug.trim();
    if (!target) {
      const nextErr = { inviteCodeOrSlug: t("validation.inviteCodeRequired") };
      setFieldErrors(nextErr);
      focusFirstInvalidField(["inviteCodeOrSlug"], nextErr, {
        inviteCodeOrSlug: "onboarding-invite-code",
      });
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    setErrorSource(null);
    setFieldErrors({});

    try {
      const res = await api.post<{
        organization: Organization;
        role?: string;
        message: string;
      }>("/organizations/join", {
        inviteCodeOrSlug: target,
      });

      const joinedOrg = res.data.organization;
      updateUserOrg(joinedOrg, res.data.role);
      void queryClient.invalidateQueries({ queryKey: queryKeys.myOrgs() });
      toast.success(t("onboarding.orgJoinedToast", { name: joinedOrg.name }));

      if (redirectTimerRef.current) {
        clearTimeout(redirectTimerRef.current);
      }
      redirectTimerRef.current = setTimeout(() => {
        redirectTimerRef.current = null;
        router.push("/dashboard");
      }, 700);
    } catch (err: unknown) {
      console.error(err);
      const apiFieldErrors = mapApiFieldErrors<"inviteCodeOrSlug">(err, {
        fieldMap: { inviteCodeOrSlug: "inviteCodeOrSlug" },
        codeToField: {
          ORG_INVITE_INVALID: "inviteCodeOrSlug",
          ORG_INVITE_EXPIRED: "inviteCodeOrSlug",
          ORG_INVITE_REVOKED: "inviteCodeOrSlug",
          ORG_INVITE_MAX_USES_REACHED: "inviteCodeOrSlug",
          ORG_INVITE_EMAIL_MISMATCH: "inviteCodeOrSlug",
        },
        t,
      });
      if (Object.keys(apiFieldErrors).length > 0) {
        setFieldErrors(apiFieldErrors);
        focusFirstInvalidField(["inviteCodeOrSlug"], apiFieldErrors, {
          inviteCodeOrSlug: "onboarding-invite-code",
        });
      } else {
        setErrorSource(err);
      }
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  // Compute the list of organizations the user can choose from
  const displayOrgs: Organization[] =
    myOrgs.length > 0 ? myOrgs : user?.organization ? [user.organization] : [];

  const hasExistingOrgs = displayOrgs.length > 0;

  return (
    <div className="w-full">
      {/* Alerts */}
      {error && (
        <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/50 dark:text-rose-300 flex items-start gap-2.5 shadow-xs">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* VIEW 1: SELECT AN ORGANIZATION */}
      {mode === "select" ? (
        <OnboardingSelectView
          orgsLoading={orgsLoading}
          displayOrgs={displayOrgs}
          activeOrgId={user?.organizationId}
          onSelectOrg={handleSelectOrg}
          onSwitchMode={handleSwitchMode}
        />
      ) : mode === "create" ? (
        /* VIEW 2: CREATE A NEW ORGANIZATION */
        <OnboardingCreateView
          hasExistingOrgs={hasExistingOrgs}
          onSwitchMode={handleSwitchMode}
          onSubmit={handleCreateOrg}
          orgName={orgName}
          onNameChange={handleNameChange}
          slug={slug}
          onSlugChange={handleSlugChange}
          onSlugBlur={() => {
            const trimmed = slug.trim();
            if (trimmed && !isValidOrganizationSlug(trimmed)) {
              setFieldErrors((prev) => ({
                ...prev,
                slug: t("validation.orgSlugInvalid"),
              }));
            }
          }}
          fieldErrors={fieldErrors}
          displayHost={displayHost}
          submitting={submitting}
        />
      ) : (
        /* VIEW 3: JOIN AN EXISTING ORGANIZATION */
        <div>
          {hasExistingOrgs && (
            <button
              type="button"
              onClick={() => handleSwitchMode("select")}
              className="mb-4 inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {t("onboarding.backToSelect")}
            </button>
          )}

          {/* Header */}
          <div className="mb-6">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              {t("onboarding.joinOrgTitle")}
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              {t("onboarding.joinOrgSubtitle")}
            </p>
          </div>

          <div className="space-y-4">
            {/* Box: Have an invite link? */}
            <div className="rounded-xl border border-border bg-card text-card-foreground p-5 shadow-xs">
              <div className="flex items-center gap-2 mb-3.5">
                <Link2 className="h-4 w-4 text-primary" />
                <span className="text-sm font-semibold text-foreground">
                  {t("onboarding.inviteLinkBoxTitle")}
                </span>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleJoinOrg();
                }}
                noValidate
                className="flex flex-col sm:flex-row sm:items-start gap-2.5"
              >
                <div className="flex-1 min-w-0">
                  <Input
                    id="onboarding-invite-code"
                    type="text"
                    aria-label={t("onboarding.inviteLinkBoxTitle")}
                    aria-invalid={
                      Boolean(fieldErrors.inviteCodeOrSlug) || undefined
                    }
                    aria-describedby={
                      fieldErrors.inviteCodeOrSlug
                        ? "onboarding-invite-code-error"
                        : undefined
                    }
                    placeholder={t("onboarding.inviteLinkPlaceholder")}
                    value={inviteCodeOrSlug}
                    onChange={(e) => {
                      setInviteCodeOrSlug(e.target.value);
                      clearFieldError("inviteCodeOrSlug");
                    }}
                    className="h-10 rounded-md border-input bg-background text-sm"
                  />
                  <FieldError
                    id="onboarding-invite-code-error"
                    message={fieldErrors.inviteCodeOrSlug}
                  />
                </div>
                <Button
                  type="submit"
                  disabled={submitting || !inviteCodeOrSlug.trim()}
                  className="w-full sm:w-auto h-10 px-5 bg-primary hover:bg-primary/90 text-primary-foreground font-medium text-sm rounded-md shadow-xs cursor-pointer shrink-0"
                >
                  {submitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    t("onboarding.joinButton")
                  )}
                </Button>
              </form>
              <p className="text-[11px] text-muted-foreground mt-2">
                {t("onboarding.inviteLinkHint")}
              </p>
            </div>
          </div>

          {/* Footer switch link */}
          <div className="mt-6 text-center">
            <button
              type="button"
              onClick={() => handleSwitchMode("create")}
              className="text-sm font-medium text-primary hover:text-primary/80 transition-colors cursor-pointer"
            >
              {t("onboarding.createOrgInstead")}
            </button>
          </div>
        </div>
      )}

      <DeletedOrganizationsCard redirectToDashboard className="mt-6" />
    </div>
  );
}

export default function OnboardingPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center p-12">
          <Loader2 className="h-7 w-7 animate-spin text-primary" />
        </div>
      }
    >
      <OnboardingContent />
    </Suspense>
  );
}
