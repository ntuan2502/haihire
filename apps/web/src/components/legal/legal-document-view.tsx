"use client";

import { ArrowRight, Calendar } from "lucide-react";
import { AppButton, TableOfContents } from "@/components/shared";
import { useI18n } from "@/i18n";
import { DEFAULT_LOCALE } from "@/i18n/config";
import type {
  BilingualLegalDocument,
  LegalDocumentSlug,
  LegalInlineSegment,
} from "@/lib/legal-documents";

export interface LegalDocumentViewProps {
  slug: LegalDocumentSlug;
  documents: BilingualLegalDocument;
}

function renderInlineSegments(
  segments: LegalInlineSegment[],
  keyPrefix: string,
) {
  return segments.map((segment, index) => {
    const key = `${keyPrefix}-${index}`;
    if (segment.type === "strong") {
      return (
        <strong key={key} className="font-semibold text-foreground">
          {segment.text}
        </strong>
      );
    }
    if (segment.type === "code") {
      return (
        <code
          key={key}
          className="rounded bg-muted px-1.5 py-0.5 text-xs font-mono text-foreground"
        >
          {segment.text}
        </code>
      );
    }
    return <span key={key}>{segment.text}</span>;
  });
}

export function LegalDocumentView({ slug, documents }: LegalDocumentViewProps) {
  const { locale, t } = useI18n();
  const doc = documents[locale] ?? documents[DEFAULT_LOCALE];

  const tocItems = doc.sections.map((section) => ({
    id: section.id,
    label: section.heading,
  }));

  const companionHref = slug === "privacy" ? "/terms" : "/privacy";
  const companionLabel =
    slug === "privacy" ? t("landing.footerTerms") : t("landing.footerPrivacy");

  return (
    <div className="flex flex-col">
      {/* Header */}
      <section className="bg-background border-b border-border py-12 sm:py-16 px-4 sm:px-6 lg:px-8">
        <div className="max-w-5xl mx-auto space-y-5">
          <p className="text-xs font-mono text-muted-foreground">
            {t("legal.eyebrow")}
          </p>

          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-medium tracking-tight leading-[1.12] text-foreground text-balance">
            {doc.title}
          </h1>

          <p className="text-sm sm:text-base text-muted-foreground max-w-3xl leading-relaxed">
            {doc.summary}
          </p>

          <div className="pt-1 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1 font-mono">
              {t("legal.versionLabel")}: v{doc.version}
            </span>
            {doc.effectiveDate && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1">
                <Calendar className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {t("legal.effectiveDateLabel")}: {doc.effectiveDate}
                </span>
              </span>
            )}
          </div>
        </div>
      </section>

      {/* Main Content + Sticky Scroll-Spy Table of Contents */}
      <section className="mx-auto w-full max-w-5xl px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
        <div className="grid grid-cols-1 lg:grid-cols-[240px_minmax(0,1fr)] gap-8 lg:gap-12 items-start">
          {/* Table of Contents */}
          <TableOfContents
            items={tocItems}
            title={t("legal.tocTitle")}
            ariaLabel={t("legal.tocAria")}
          />

          {/* Article Body */}
          <article className="space-y-10 min-w-0">
            {doc.sections.map((section) => (
              <section
                key={section.id}
                id={section.id}
                className="scroll-mt-24 space-y-3 border-b border-border/60 pb-8 last:border-b-0 last:pb-0"
              >
                <h2 className="text-xl sm:text-2xl font-medium text-foreground tracking-tight">
                  {section.heading}
                </h2>

                <div className="space-y-3 text-sm sm:text-base text-muted-foreground leading-relaxed">
                  {section.blocks.map((block, blockIdx) => {
                    if (block.type === "paragraph") {
                      return (
                        <p key={`${section.id}-p-${blockIdx}`}>
                          {renderInlineSegments(
                            block.segments,
                            `${section.id}-p-${blockIdx}`,
                          )}
                        </p>
                      );
                    }
                    return (
                      <ul
                        key={`${section.id}-ul-${blockIdx}`}
                        className="list-disc pl-5 space-y-2"
                      >
                        {block.items.map((itemSegments, itemIdx) => (
                          <li key={`${section.id}-li-${blockIdx}-${itemIdx}`}>
                            {renderInlineSegments(
                              itemSegments,
                              `${section.id}-li-${blockIdx}-${itemIdx}`,
                            )}
                          </li>
                        ))}
                      </ul>
                    );
                  })}
                </div>
              </section>
            ))}

            {/* Related Links Footer Box */}
            <div className="rounded-xl border border-border bg-card p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="space-y-1">
                <h2 className="text-base font-medium text-foreground">
                  {t("legal.relatedTitle")}
                </h2>
                <p className="text-xs sm:text-sm text-muted-foreground">
                  {t("legal.relatedDesc")}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <AppButton href={companionHref} size="sm" icon={ArrowRight}>
                  {companionLabel}
                </AppButton>
                <AppButton href="/roadmap" variant="outline" size="sm">
                  {t("legal.viewRoadmap")}
                </AppButton>
              </div>
            </div>
          </article>
        </div>
      </section>
    </div>
  );
}
