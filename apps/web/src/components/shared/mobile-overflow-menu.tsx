"use client";

import type { ElementType } from "react";
import Link from "next/link";
import { MoreVertical } from "lucide-react";
import { cn } from "cn";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";
import { useOptionalI18n } from "@/i18n/optional";
import { AppButton } from "./app-button";

export interface MobileOverflowAction {
  id: string;
  label: string;
  icon?: ElementType;
  onSelect?: () => void;
  href?: string;
  external?: boolean;
  disabled?: boolean;
  destructive?: boolean;
}

export interface MobileOverflowMenuProps {
  actions: MobileOverflowAction[];
  size?: "default" | "sm";
  variant?: "outline" | "ghost";
  visibility?: "mobile" | "always";
  ariaLabel?: string;
  className?: string;
}

/**
 * Compact overflow dropdown collapsing secondary actions into a single icon trigger.
 * Defaults to `sm:hidden` for responsive headers; pass `visibility="always"` inside mobile-only cards.
 */
export function MobileOverflowMenu({
  actions,
  size = "default",
  variant = "outline",
  visibility = "mobile",
  ariaLabel,
  className,
}: MobileOverflowMenuProps) {
  const { t } = useOptionalI18n();
  if (actions.length === 0) return null;

  const resolvedAriaLabel = ariaLabel ?? t("common.actions");

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <AppButton
          type="button"
          variant={variant}
          size={size === "sm" ? "icon-sm" : "icon"}
          icon={MoreVertical}
          aria-label={resolvedAriaLabel}
          title={resolvedAriaLabel}
          className={cn(
            visibility === "mobile" && "sm:hidden",
            variant === "outline"
              ? "shadow-xs"
              : "text-muted-foreground hover:text-foreground",
            "shrink-0",
            className,
          )}
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-44">
        {actions.map((action) => {
          const Icon = action.icon;
          const itemBody = (
            <>
              {Icon && (
                <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              )}
              <span>{action.label}</span>
            </>
          );

          if (action.href && !action.disabled) {
            return (
              <DropdownMenuItem
                key={action.id}
                asChild
                variant={action.destructive ? "destructive" : "default"}
                className="font-medium cursor-pointer"
              >
                {action.external ? (
                  <a
                    href={action.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={action.onSelect}
                  >
                    {itemBody}
                  </a>
                ) : (
                  <Link href={action.href} onClick={action.onSelect}>
                    {itemBody}
                  </Link>
                )}
              </DropdownMenuItem>
            );
          }

          return (
            <DropdownMenuItem
              key={action.id}
              disabled={action.disabled}
              variant={action.destructive ? "destructive" : "default"}
              onSelect={() => action.onSelect?.()}
              className="font-medium cursor-pointer"
            >
              {itemBody}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
