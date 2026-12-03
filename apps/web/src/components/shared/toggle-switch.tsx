"use client";

import { cn } from "@/lib/utils";

export interface ToggleSwitchProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  ariaLabel?: string;
  ariaLabelledBy?: string;
  size?: "sm" | "md";
  id?: string;
  className?: string;
  "data-testid"?: string;
}

export function ToggleSwitch({
  checked,
  onCheckedChange,
  disabled = false,
  ariaLabel,
  ariaLabelledBy,
  size = "md",
  id,
  className,
  "data-testid": dataTestId,
}: ToggleSwitchProps) {
  const isSmall = size === "sm";

  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      disabled={disabled}
      data-testid={dataTestId}
      onClick={() => onCheckedChange(!checked)}
      className={cn(
        "relative inline-flex shrink-0 items-center rounded-full border-2 border-transparent transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1",
        isSmall ? "h-4 w-7" : "h-5 w-9",
        checked ? "bg-primary" : "bg-muted-foreground/30",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "pointer-events-none block rounded-full bg-background shadow-xs transition-transform",
          isSmall ? "h-3 w-3" : "h-4 w-4",
          checked
            ? isSmall
              ? "translate-x-3"
              : "translate-x-4"
            : "translate-x-0",
        )}
      />
    </button>
  );
}
