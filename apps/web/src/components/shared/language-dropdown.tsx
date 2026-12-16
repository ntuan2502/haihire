"use client";

import { Check, Globe } from "lucide-react";
import { useI18n, SUPPORTED_LOCALES, type SupportedLocale } from "@/i18n";
import { cn } from "cn";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export interface LanguageDropdownProps {
  size?: "sm" | "md";
  direction?: "up" | "down";
  className?: string;
}

export function LanguageDropdown({
  size = "md",
  direction = "down",
  className,
}: LanguageDropdownProps) {
  const { locale, setLocale } = useI18n();
  const current = SUPPORTED_LOCALES[locale] || SUPPORTED_LOCALES.vi;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn(
          "flex items-center justify-center rounded-md text-muted-foreground transition-colors outline-none select-none hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer",
          size === "sm" ? "size-7" : "size-8",
          className,
        )}
        title={current.label}
        aria-label={current.label}
      >
        <Globe
          className={size === "sm" ? "size-3.5" : "size-4"}
          aria-hidden="true"
        />
      </DropdownMenuTrigger>

      <DropdownMenuContent
        align="end"
        side={direction === "up" ? "top" : "bottom"}
        sideOffset={8}
        className="w-44"
      >
        {(Object.keys(SUPPORTED_LOCALES) as SupportedLocale[]).map((locKey) => {
          const isSelected = locKey === locale;
          const loc = SUPPORTED_LOCALES[locKey];
          return (
            <DropdownMenuItem
              key={locKey}
              onClick={() => setLocale(locKey)}
              className={cn(
                "flex items-center justify-between cursor-pointer",
                isSelected && "bg-accent text-accent-foreground font-medium",
              )}
            >
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-medium text-muted-foreground">
                  {loc.shortLabel}
                </span>
                <span>{loc.label}</span>
              </div>
              {isSelected && (
                <Check
                  className="h-3.5 w-3.5 text-foreground"
                  aria-hidden="true"
                />
              )}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
