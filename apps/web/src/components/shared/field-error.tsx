"use client";

import { cn } from "cn";

export interface FieldErrorProps {
  id?: string;
  message?: string | null;
  className?: string;
}

/**
 * Inline validation error displayed directly below a form control.
 */
export function FieldError({ id, message, className }: FieldErrorProps) {
  if (!message) return null;
  return (
    <p
      id={id}
      role="alert"
      className={cn(
        "mt-1.5 text-[11px] font-medium leading-snug text-destructive",
        className,
      )}
    >
      {message}
    </p>
  );
}

/**
 * Scrolls to and focuses the first invalid field based on visual field order.
 */
export function focusFirstInvalidField<F extends string>(
  order: readonly F[],
  errors: Partial<Record<F, string>>,
  elementIds: Partial<Record<F, string>>,
): void {
  if (typeof document === "undefined") return;
  for (const field of order) {
    if (!errors[field]) continue;
    const targetId = elementIds[field];
    if (!targetId) continue;
    const el = document.getElementById(targetId);
    if (!el) continue;
    if (typeof el.scrollIntoView === "function") {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
    if (typeof (el as HTMLElement).focus === "function") {
      (el as HTMLElement).focus({ preventScroll: true });
    }
    break;
  }
}
