"use client";

import { useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { AppButton } from "@/components/shared";
import { useAuth } from "@/context/auth-context";
import { authApi } from "@/lib/api";
import { getApiErrorMessage } from "@/lib/api-error";
import { toast } from "@/lib/toast";
import { useI18n } from "@/i18n";

type VerifyState = "verifying" | "success" | "error";

export default function VerifyEmailPage() {
  const { t } = useI18n();
  const { isAuthenticated, user, refreshUser } = useAuth();
  const params = useParams<{ token?: string | string[] }>();
  const rawToken = Array.isArray(params?.token)
    ? params.token[0]
    : params?.token;
  const token = rawToken ? decodeURIComponent(rawToken) : "";

  const [state, setState] = useState<VerifyState>(
    token && token.length >= 16 ? "verifying" : "error",
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(
    token && token.length >= 16 ? null : t("errors.AUTH_ACTION_TOKEN_INVALID"),
  );
  const [resending, setResending] = useState(false);

  // Share the same in-flight promise across React 19 StrictMode double-effect mounts
  const inFlightRef = useRef<{
    token: string;
    promise: Promise<unknown>;
  } | null>(null);
  const refreshedTokenRef = useRef<string | null>(null);

  useEffect(() => {
    if (!token || token.length < 16) return;
    if (inFlightRef.current?.token !== token) {
      inFlightRef.current = {
        token,
        promise: authApi.verifyEmail({ token }),
      };
    }

    let cancelled = false;
    inFlightRef.current.promise
      .then(async () => {
        if (cancelled) return;
        setState("success");
        if (isAuthenticated && refreshedTokenRef.current !== token) {
          refreshedTokenRef.current = token;
          await refreshUser();
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setState("error");
        setErrorMessage(
          getApiErrorMessage(err, t, "errors.AUTH_ACTION_TOKEN_INVALID"),
        );
      });

    return () => {
      cancelled = true;
    };
  }, [token, isAuthenticated, refreshUser, t]);

  const handleResend = async () => {
    if (resending) return;
    try {
      setResending(true);
      const res = await authApi.resendVerification();
      if (res.alreadyVerified) {
        setState("success");
        await refreshUser();
        return;
      }
      toast.success(
        t("auth.verifyEmailResendSuccess", { email: user?.email ?? "" }),
      );
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, t));
    } finally {
      setResending(false);
    }
  };

  let content;
  if (state === "verifying") {
    content = (
      <div className="flex flex-col items-center justify-center space-y-3 p-6 text-center">
        <Loader2
          className="h-7 w-7 animate-spin text-primary"
          aria-hidden="true"
        />
        <h1 className="text-lg font-bold text-foreground">
          {t("auth.verifyEmailPendingTitle")}
        </h1>
        <p className="text-xs text-muted-foreground">
          {t("auth.verifyEmailPendingDescription")}
        </p>
      </div>
    );
  } else if (state === "success") {
    const nextHref = !isAuthenticated
      ? "/auth/login"
      : user?.organizationId
        ? "/dashboard"
        : "/auth/onboarding";
    const nextLabel = !isAuthenticated
      ? t("auth.signInButton")
      : user?.organizationId
        ? t("auth.verifyEmailGoDashboard")
        : t("auth.verifyEmailGoOnboarding");

    content = (
      <div className="space-y-5">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
          <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
        </div>
        <div className="space-y-1.5">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            {t("auth.verifyEmailSuccessTitle")}
          </h1>
          <p className="text-sm text-muted-foreground">
            {t("auth.verifyEmailSuccessDescription")}
          </p>
        </div>
        <AppButton href={nextHref} className="w-full">
          {nextLabel}
        </AppButton>
      </div>
    );
  } else {
    content = (
      <div className="space-y-5">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-destructive/10 text-destructive">
          <AlertCircle className="h-6 w-6" aria-hidden="true" />
        </div>
        <div className="space-y-1.5">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            {t("auth.verifyEmailInvalidTitle")}
          </h1>
          <p className="text-sm text-muted-foreground">
            {errorMessage || t("errors.AUTH_ACTION_TOKEN_INVALID")}
          </p>
        </div>
        <div className="space-y-2">
          {isAuthenticated && (
            <AppButton
              type="button"
              disabled={resending}
              onClick={handleResend}
              className="w-full"
            >
              {resending
                ? t("auth.verifyEmailResending")
                : t("auth.verifyEmailResendButton")}
            </AppButton>
          )}
          <AppButton
            href={isAuthenticated ? "/auth/onboarding" : "/auth/login"}
            variant={isAuthenticated ? "outline" : "default"}
            className="w-full"
          >
            {isAuthenticated
              ? t("auth.verifyEmailGoOnboarding")
              : t("auth.backToLogin")}
          </AppButton>
        </div>
      </div>
    );
  }

  return (
    <div role="status" aria-live="polite">
      {content}
    </div>
  );
}
