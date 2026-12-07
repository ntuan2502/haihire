"use client";

import { useState, type ElementType } from "react";
import {
  getSystemEmailPreview,
  resolveEmailLocale,
  type EmailLocale,
  type SystemEmailKey,
} from "@haihire/shared";
import { Eye, MailCheck, ShieldCheck, UserPlus, Wrench } from "lucide-react";
import { cn } from "cn";
import { useI18n } from "@/i18n";
import { AppButton } from "@/components/shared";
import { EmailPreviewModal } from "./email-preview-modal";

export interface SystemEmailPreviewCardProps {
  organizationName: string;
  senderName: string;
  senderEmail: string;
  provider: string;
}

interface SystemEmailCardMeta {
  key: SystemEmailKey;
  icon: ElementType;
  titleKey: string;
  descKey: string;
  scopeKey: string;
}

const SYSTEM_EMAIL_CARDS: readonly SystemEmailCardMeta[] = [
  {
    key: "WORKSPACE_INVITATION",
    icon: UserPlus,
    titleKey: "email.systemPreviewInviteTitle",
    descKey: "email.systemPreviewInviteDesc",
    scopeKey: "email.systemPreviewWorkspaceScope",
  },
  {
    key: "ORGANIZATION_TEST_EMAIL",
    icon: Wrench,
    titleKey: "email.systemPreviewOrgTestTitle",
    descKey: "email.systemPreviewOrgTestDesc",
    scopeKey: "email.systemPreviewWorkspaceScope",
  },
  {
    key: "SYSTEM_TEST_EMAIL",
    icon: MailCheck,
    titleKey: "email.systemPreviewSystemTestTitle",
    descKey: "email.systemPreviewSystemTestDesc",
    scopeKey: "email.systemPreviewPlatformScope",
  },
];

export function SystemEmailPreviewCard({
  organizationName,
  senderName,
  senderEmail,
  provider,
}: SystemEmailPreviewCardProps) {
  const { t, locale } = useI18n();
  const [previewLocale, setPreviewLocale] = useState<EmailLocale>(() =>
    resolveEmailLocale(locale),
  );
  const [activeKey, setActiveKey] = useState<SystemEmailKey | null>(null);

  const activePreview = activeKey
    ? getSystemEmailPreview(activeKey, {
        locale: previewLocale,
        organizationName,
        fromName: senderName,
        fromEmail: senderEmail,
        provider,
      })
    : null;

  const activeMeta = activeKey
    ? SYSTEM_EMAIL_CARDS.find((card) => card.key === activeKey)
    : undefined;

  return (
    <section
      aria-labelledby="system-email-previews-heading"
      className="rounded-xl border border-border bg-card text-card-foreground p-5 sm:p-6 shadow-xs space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-border">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h2
              id="system-email-previews-heading"
              className="text-base font-semibold text-foreground tracking-tight"
            >
              {t("email.systemPreviewSectionTitle")}
            </h2>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-secondary text-secondary-foreground border border-border">
              <ShieldCheck className="h-3 w-3" aria-hidden="true" />
              <span>{t("email.systemPreviewReadOnlyBadge")}</span>
            </span>
          </div>
          <p className="text-xs text-muted-foreground">
            {t("email.systemPreviewSectionDesc")}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="text-xs text-muted-foreground">
            {t("email.systemPreviewLanguageLabel")}
          </span>
          <div
            role="group"
            aria-label={t("email.systemPreviewLanguageLabel")}
            className="inline-flex items-center rounded-lg border border-border bg-muted/40 p-0.5"
          >
            {(["vi", "en"] as const).map((lang) => {
              const isSelected = previewLocale === lang;
              return (
                <button
                  key={lang}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setPreviewLocale(lang)}
                  className={cn(
                    "px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer",
                    isSelected
                      ? "bg-background text-foreground shadow-2xs border border-border"
                      : "text-muted-foreground hover:text-foreground border border-transparent",
                  )}
                >
                  {lang === "vi"
                    ? t("email.systemPreviewLangVi")
                    : t("email.systemPreviewLangEn")}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {SYSTEM_EMAIL_CARDS.map((card) => {
          const IconComp = card.icon;
          const preview = getSystemEmailPreview(card.key, {
            locale: previewLocale,
            organizationName,
            fromName: senderName,
            fromEmail: senderEmail,
            provider,
          });

          return (
            <div
              key={card.key}
              className="rounded-lg border border-border bg-background p-4 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="p-2 rounded-lg bg-muted text-foreground shrink-0">
                    <IconComp className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-secondary text-secondary-foreground border border-border shrink-0">
                    {t(card.scopeKey)}
                  </span>
                </div>

                <div className="space-y-1">
                  <h3 className="text-sm font-semibold text-foreground leading-snug">
                    {t(card.titleKey)}
                  </h3>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    {t(card.descKey)}
                  </p>
                </div>

                <p className="text-[11px] text-muted-foreground line-clamp-1 font-mono bg-muted/40 px-2 py-1 rounded border border-border/60">
                  {preview.subject}
                </p>
              </div>

              <AppButton
                type="button"
                variant="outline"
                size="sm"
                icon={Eye}
                onClick={() => setActiveKey(card.key)}
                className="w-full"
              >
                {t("email.systemPreviewBtn")}
              </AppButton>
            </div>
          );
        })}
      </div>

      {activePreview && (
        <EmailPreviewModal
          isOpen={Boolean(activePreview)}
          onClose={() => setActiveKey(null)}
          subject={activePreview.subject}
          body={activePreview.html}
          senderName={activePreview.senderName}
          senderEmail={activePreview.senderEmail}
          candidateName={activePreview.recipientName}
          candidateEmail={activePreview.recipientEmail}
          templateName={activeMeta ? t(activeMeta.titleKey) : undefined}
        />
      )}
    </section>
  );
}
