"use client";

import { useState, type ComponentProps } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Input } from "@/components/ui/input";
import { useI18n } from "@/i18n";
import { cn } from "@/lib/utils";

export interface PasswordInputProps extends Omit<
  ComponentProps<typeof Input>,
  "type"
> {
  visible?: boolean;
  onVisibleChange?: (visible: boolean) => void;
  showLabel?: string;
  hideLabel?: string;
  wrapperClassName?: string;
}

export function PasswordInput({
  visible,
  onVisibleChange,
  showLabel,
  hideLabel,
  wrapperClassName,
  className,
  ...inputProps
}: PasswordInputProps) {
  const { t } = useI18n();
  const [internalVisible, setInternalVisible] = useState(false);

  const isControlled = visible !== undefined;
  const isVisible = isControlled ? visible : internalVisible;

  const handleToggle = () => {
    const next = !isVisible;
    if (!isControlled) {
      setInternalVisible(next);
    }
    onVisibleChange?.(next);
  };

  return (
    <div className={cn("relative", wrapperClassName)}>
      <Input
        {...inputProps}
        type={isVisible ? "text" : "password"}
        className={cn("pr-10", className)}
      />
      <button
        type="button"
        onClick={handleToggle}
        aria-label={
          isVisible
            ? (hideLabel ?? t("auth.hidePassword"))
            : (showLabel ?? t("auth.showPassword"))
        }
        aria-pressed={isVisible}
        className="absolute right-1 top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-sm text-muted-foreground hover:text-foreground cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {isVisible ? (
          <EyeOff className="h-4 w-4" aria-hidden="true" />
        ) : (
          <Eye className="h-4 w-4" aria-hidden="true" />
        )}
      </button>
    </div>
  );
}
