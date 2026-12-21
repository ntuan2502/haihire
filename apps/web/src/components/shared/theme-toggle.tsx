"use client";

import { useState, useEffect } from "react";
import { Moon, Sun, Laptop, Check } from "lucide-react";
import { useTheme } from "next-themes";
import { useInitialTheme, syncThemeCookies } from "@/components/providers";
import { useI18n } from "@/i18n";
import { cn } from "cn";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export interface ThemeToggleProps {
  size?: "sm" | "md";
  direction?: "up" | "down";
  className?: string;
}

export function ThemeToggle({
  size = "md",
  direction = "down",
  className,
}: ThemeToggleProps) {
  const { theme, resolvedTheme, setTheme } = useTheme();
  const initialTheme = useInitialTheme();
  const { t } = useI18n();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (mounted && theme) {
      syncThemeCookies(theme, resolvedTheme);
    }
  }, [mounted, theme, resolvedTheme]);

  const activeTheme = mounted ? (theme ?? initialTheme) : initialTheme;

  const THEME_OPTIONS = [
    {
      id: "light",
      label: t("theme.light"),
      icon: Sun,
    },
    {
      id: "dark",
      label: t("theme.dark"),
      icon: Moon,
    },
    {
      id: "system",
      label: t("theme.system"),
      icon: Laptop,
    },
  ];

  const currentOption =
    THEME_OPTIONS.find((opt) => opt.id === activeTheme) || THEME_OPTIONS[2];
  const CurrentIcon = currentOption.icon;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn(
          "flex items-center justify-center rounded-md text-muted-foreground transition-colors outline-none select-none hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer",
          size === "sm" ? "size-7" : "size-8",
          className,
        )}
        title={t("theme.toggleTheme")}
        aria-label={t("theme.toggleTheme")}
      >
        <CurrentIcon
          className={size === "sm" ? "size-3.5" : "size-4"}
          aria-hidden="true"
        />
      </DropdownMenuTrigger>

      <DropdownMenuContent
        align="end"
        side={direction === "up" ? "top" : "bottom"}
        sideOffset={8}
        className="w-40"
      >
        {THEME_OPTIONS.map((opt) => {
          const isSelected = opt.id === activeTheme;
          const Icon = opt.icon;
          return (
            <DropdownMenuItem
              key={opt.id}
              onClick={() => {
                setTheme(opt.id);
                syncThemeCookies(opt.id);
              }}
              className={cn(
                "flex items-center justify-between cursor-pointer",
                isSelected && "bg-accent text-accent-foreground font-medium",
              )}
            >
              <div className="flex items-center gap-2">
                <Icon
                  className={cn(
                    "h-3.5 w-3.5",
                    isSelected ? "text-foreground" : "text-muted-foreground",
                  )}
                  aria-hidden="true"
                />
                <span>{opt.label}</span>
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
