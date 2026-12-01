"use client";

import { cn } from "@/lib/utils";

interface EmailHtmlPreviewProps {
  body: string;
  title: string;
  className?: string;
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
        "w-full rounded-lg border border-border bg-white",
        className,
      )}
      style={{ width: "100%", minHeight: 480 }}
      srcDoc={`<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src https: data:; font-src https:; base-uri 'none'; form-action 'none'"><style>html,body{margin:0;padding:16px;background:#ffffff;color:#0f172a;color-scheme:light;font:13px/1.6 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;overflow-wrap:anywhere}a{color:#0284c7}img{max-width:100%;height:auto}</style></head><body>${body}</body></html>`}
    />
  );
}
