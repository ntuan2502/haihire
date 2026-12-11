"use client";

import { cn } from "@/lib/utils";

interface EmailHtmlPreviewProps {
  body: string;
  title: string;
  className?: string;
}

const EMAIL_PREVIEW_CSP_META =
  "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; style-src 'unsafe-inline'; img-src https: data:; font-src https:; base-uri 'none'; form-action 'none'\">";

const EMAIL_RESPONSIVE_STYLE =
  "<style>html,body{overflow-wrap:anywhere}img{max-width:100%;height:auto}table{max-width:100%}</style>";

const EMAIL_FALLBACK_STYLE =
  '<style>html,body{margin:0;padding:16px;background:#ffffff;color:#0f172a;color-scheme:light;font:13px/1.6 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;overflow-wrap:anywhere}a{color:#0284c7}img{max-width:100%;height:auto}table{max-width:100%}</style>';

export function buildSandboxedEmailSrcDoc(body: string): string {
  if (/^\s*(?:<!doctype\s+html|<html\b)/i.test(body)) {
    const injectedHead = `${EMAIL_PREVIEW_CSP_META}${EMAIL_RESPONSIVE_STYLE}`;
    if (/<head\b[^>]*>/i.test(body)) {
      return body.replace(
        /<head\b[^>]*>/i,
        (match) => `${match}${injectedHead}`,
      );
    }
    return body.replace(
      /<html\b[^>]*>/i,
      (match) => `${match}<head>${injectedHead}</head>`,
    );
  }
  return `<!doctype html><html><head>${EMAIL_PREVIEW_CSP_META}${EMAIL_FALLBACK_STYLE}</head><body>${body}</body></html>`;
}

/** Isolate untrusted email markup from application scripts, cookies and storage. */
export function EmailHtmlPreview({
  body,
  title,
  className,
}: EmailHtmlPreviewProps) {
  return (
    <iframe
      title={title}
      sandbox=""
      referrerPolicy="no-referrer"
      className={cn(
        "w-full h-full rounded-lg border border-border bg-white dark:ring-1 dark:ring-white/10",
        className,
      )}
      style={{ width: "100%", minHeight: 480 }}
      srcDoc={buildSandboxedEmailSrcDoc(body)}
    />
  );
}
