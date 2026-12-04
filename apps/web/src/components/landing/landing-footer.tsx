"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import { useI18n } from "@/i18n";
import { BrandLogo, DetailModal } from "@/components/shared";

export const LandingFooter: React.FC = () => {
  const { t } = useI18n();
  const [activeLegalDoc, setActiveLegalDoc] = useState<
    "privacy" | "terms" | null
  >(null);
  const legalTriggerRef = useRef<HTMLButtonElement | null>(null);

  return (
    <>
      <footer className="relative z-20 border-t border-border bg-card pt-16 pb-12 text-muted-foreground">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 md:grid-cols-5 gap-10 pb-12 border-b border-border">
            {/* Logo & Tagline (2 cols) */}
            <div className="md:col-span-2 space-y-4">
              <BrandLogo size="md" />
              <p className="text-xs sm:text-sm text-muted-foreground max-w-sm leading-relaxed">
                {t("landing.footerTagline")}
              </p>
            </div>

            {/* Product Links */}
            <div className="space-y-3">
              <h2 className="text-xs font-medium text-foreground">
                {t("landing.footerColProduct")}
              </h2>
              <ul className="space-y-2 text-xs">
                <li>
                  <Link
                    href="/#features"
                    className="text-muted-foreground hover:text-primary transition-colors"
                  >
                    {t("landing.footerPipeline")}
                  </Link>
                </li>
                <li>
                  <Link
                    href="/#features"
                    className="text-muted-foreground hover:text-primary transition-colors"
                  >
                    {t("landing.footerAiScreening")}
                  </Link>
                </li>
                <li>
                  <Link
                    href="/#features"
                    className="text-muted-foreground hover:text-primary transition-colors"
                  >
                    {t("landing.footerScorecards")}
                  </Link>
                </li>
                <li>
                  <Link
                    href="/careers"
                    className="text-muted-foreground hover:text-primary transition-colors"
                  >
                    {t("landing.footerCareerPortals")}
                  </Link>
                </li>
              </ul>
            </div>

            {/* Resources */}
            <div className="space-y-3">
              <h2 className="text-xs font-medium text-foreground">
                {t("landing.footerColResources")}
              </h2>
              <ul className="space-y-2 text-xs">
                <li>
                  <Link
                    href="/roadmap"
                    className="text-muted-foreground hover:text-primary transition-colors"
                  >
                    {t("landing.footerRoadmap")}
                  </Link>
                </li>
                <li>
                  <Link
                    href="/careers"
                    className="text-muted-foreground hover:text-primary transition-colors"
                  >
                    {t("landing.footerApiDocs")}
                  </Link>
                </li>
                <li>
                  <Link
                    href="/#features"
                    className="text-muted-foreground hover:text-primary transition-colors"
                  >
                    {t("landing.footerSecurity")}
                  </Link>
                </li>
              </ul>
            </div>

            {/* Company */}
            <div className="space-y-3">
              <h2 className="text-xs font-medium text-foreground">
                {t("landing.footerColCompany")}
              </h2>
              <ul className="space-y-2 text-xs">
                <li>
                  <button
                    type="button"
                    onClick={(e) => {
                      legalTriggerRef.current = e.currentTarget;
                      setActiveLegalDoc("privacy");
                    }}
                    className="text-muted-foreground hover:text-primary transition-colors cursor-pointer rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {t("landing.footerPrivacy")}
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={(e) => {
                      legalTriggerRef.current = e.currentTarget;
                      setActiveLegalDoc("terms");
                    }}
                    className="text-muted-foreground hover:text-primary transition-colors cursor-pointer rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {t("landing.footerTerms")}
                  </button>
                </li>
              </ul>
            </div>
          </div>

          {/* Bottom Bar */}
          <div className="pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
            {/* System Status Indicator */}
            <div className="inline-flex items-center gap-2 text-xs text-muted-foreground">
              <span
                className="h-1.5 w-1.5 rounded-full bg-emerald-600 dark:bg-emerald-500 animate-pulse"
                aria-hidden="true"
              />
              <span>{t("landing.footerSystemsNormal")}</span>
            </div>

            <p className="text-muted-foreground text-center sm:text-right">
              {t("landing.footerRights", { brand: "HaiHire" })}
            </p>
          </div>
        </div>
      </footer>

      <DetailModal
        isOpen={activeLegalDoc !== null}
        onClose={() => setActiveLegalDoc(null)}
        onCloseAutoFocus={(event) => {
          const trigger = legalTriggerRef.current;
          if (trigger && trigger.isConnected) {
            event.preventDefault();
            trigger.focus();
          }
        }}
        size="md"
        title={
          activeLegalDoc === "privacy"
            ? t("landing.footerPrivacy")
            : activeLegalDoc === "terms"
              ? t("landing.footerTerms")
              : ""
        }
      >
        <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
          {activeLegalDoc === "privacy"
            ? t("landing.privacySummaryBody")
            : activeLegalDoc === "terms"
              ? t("landing.termsSummaryBody")
              : ""}
        </p>
      </DetailModal>
    </>
  );
};
