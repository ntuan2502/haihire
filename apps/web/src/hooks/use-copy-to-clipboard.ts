"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useI18n } from "@/i18n";
import { toast } from "@/lib/toast";

interface UseCopyToClipboardOptions {
  /** Duration in milliseconds to keep `copiedKey` active (default 2000ms). */
  resetDelayMs?: number;
  /** Optional custom translation key or callback when copying fails. */
  errorMessage?: string;
}

/**
 * Provides safe async clipboard copying with error feedback and timer cleanup
 * so transient "copied" badges never leak timers after component unmount.
 */
export function useCopyToClipboard(options: UseCopyToClipboardOptions = {}) {
  const { resetDelayMs = 2000, errorMessage } = options;
  const { t } = useI18n();
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  const copy = useCallback(
    async (text: string, key = "default"): Promise<boolean> => {
      try {
        if (
          typeof navigator === "undefined" ||
          !navigator.clipboard?.writeText
        ) {
          throw new Error("Clipboard API unavailable");
        }
        await navigator.clipboard.writeText(text);
        setCopiedKey(key);
        if (timerRef.current) {
          clearTimeout(timerRef.current);
        }
        timerRef.current = setTimeout(() => {
          setCopiedKey(null);
          timerRef.current = null;
        }, resetDelayMs);
        return true;
      } catch {
        toast.error(errorMessage || t("common.copyFailed"));
        return false;
      }
    },
    [errorMessage, resetDelayMs, t],
  );

  return {
    copiedKey,
    copied: copiedKey !== null,
    copy,
  };
}
