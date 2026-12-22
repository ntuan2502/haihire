"use client";

import { useEffect, useState } from "react";
import { MailWarning } from "lucide-react";
import { useAuth } from "@/context/auth-context";
import { usePublicAuthConfig } from "@/hooks/use-public-auth-config";
import { authApi } from "@/lib/api";
import { getApiErrorMessage } from "@/lib/api-error";
import { toast } from "@/lib/toast";
import { useI18n } from "@/i18n";
import { cn } from "@/lib/utils";
import { AppButton } from "./app-button";

const RESEND_COOLDOWN_SECONDS = 60;

export function EmailVerificationBanner({ className }: { className?: string }) {
  const { user, refreshUser } = useAuth();
  const { data: config } = usePublicAuthConfig();
  const { t } = useI18n();
  const [sending, setSending] = useState(false);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownSeconds((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownSeconds]);

  if (
    !config?.emailVerificationRequired ||
    !user ||
    user.emailVerified !== false
  ) {
    return null;
  }

  const handleResend = async () => {
    if (sending || cooldownSeconds > 0) return;
    try {
      setSending(true);
      const res = await authApi.resendVerification();
      if (res.alreadyVerified) {
        toast.success(t("auth.verifyEmailAlreadyVerified"));
        await refreshUser();
        return;
      }
      setCooldownSeconds(RESEND_COOLDOWN_SECONDS);
      toast.success(t("auth.verifyEmailResendSuccess", { email: user.email }));
    } catch (err) {
      toast.error(getApiErrorMessage(err, t));
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "flex flex-col gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-foreground sm:flex-row sm:items-center sm:justify-between",
        className,
      )}
    >
      <div className="flex items-start gap-2.5 min-w-0">
        <MailWarning
          className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400"
          aria-hidden="true"
        />
        <div className="min-w-0">
          <p className="font-semibold text-foreground">
            {t("auth.verifyEmailBannerTitle")}
          </p>
          <p className="text-xs text-muted-foreground">
            {t("auth.verifyEmailBannerDescription", { email: user.email })}
          </p>
        </div>
      </div>
      <AppButton
        type="button"
        variant="outline"
        size="xs"
        disabled={sending || cooldownSeconds > 0}
        onClick={handleResend}
        className="shrink-0"
      >
        {cooldownSeconds > 0
          ? t("auth.verifyEmailResendCooldown", { seconds: cooldownSeconds })
          : sending
            ? t("auth.verifyEmailResending")
            : t("auth.verifyEmailResendButton")}
      </AppButton>
    </div>
  );
}
