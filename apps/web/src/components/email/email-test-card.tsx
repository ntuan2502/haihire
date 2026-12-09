"use client";

import { useState, type FormEvent } from "react";
import { Send } from "lucide-react";
import { EMAIL_MAX_LENGTH } from "@haihire/shared";
import { SettingsCard } from "@/components/settings/settings-card";
import { SettingsReadOnlyBanner } from "@/components/settings/settings-read-only-banner";
import { AppButton } from "@/components/shared";
import { Input } from "@/components/ui/input";
import { useI18n } from "@/i18n";
import { getApiErrorMessage } from "@/lib/api-error";
import { toast } from "@/lib/toast";
import { useSendTestEmailMutation } from "@/hooks/use-queries";

export interface EmailTestCardProps {
  canSendTest: boolean;
}

/**
 * Sticky card for sending a test email using current workspace delivery settings.
 */
export function EmailTestCard({ canSendTest }: EmailTestCardProps) {
  const { t } = useI18n();
  const sendTestMutation = useSendTestEmailMutation();
  const [testEmailAddress, setTestEmailAddress] = useState("");
  const isSendingTest = sendTestMutation.isPending;

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const to = testEmailAddress.trim();
    if (!to || !canSendTest || isSendingTest) return;
    try {
      await sendTestMutation.mutateAsync(to);
      toast.success(t("email.testSentSuccess"));
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, t, "email.testSentError"));
    }
  };

  return (
    <SettingsCard className="xl:col-span-5 space-y-5 xl:sticky xl:top-20 min-w-0">
      <div className="flex items-start gap-3 pb-4 border-b border-border">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-muted/60 text-foreground shrink-0">
          <Send className="h-5 w-5" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-foreground">
            {t("email.testEmailSection")}
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            {t("email.testEmailDesc")}
          </p>
        </div>
      </div>

      {!canSendTest && (
        <SettingsReadOnlyBanner messageKey="email.readOnlySendTest" />
      )}

      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="space-y-1.5">
          <label
            htmlFor="email-test-recipient"
            className="block text-xs font-medium text-foreground"
          >
            {t("email.testEmailRecipientLabel")}
          </label>
          <Input
            id="email-test-recipient"
            type="email"
            maxLength={EMAIL_MAX_LENGTH}
            disabled={!canSendTest || isSendingTest}
            value={testEmailAddress}
            onChange={(e) => setTestEmailAddress(e.target.value)}
            placeholder={t("email.testEmailPlaceholder")}
            className="h-9"
          />
        </div>
        {canSendTest && (
          <div className="flex justify-end">
            <AppButton
              type="submit"
              icon={Send}
              pending={isSendingTest}
              disabled={
                !canSendTest || isSendingTest || !testEmailAddress.trim()
              }
            >
              {isSendingTest ? t("email.sendingBtn") : t("email.sendTestBtn")}
            </AppButton>
          </div>
        )}
      </form>
    </SettingsCard>
  );
}
