"use client";

import Link from "next/link";
import { BrandLogo, ThemeToggle, LanguageDropdown } from "@/components/shared";
import { UserMenu } from "@/components/layout/user-menu";
import { useAuth } from "@/context/auth-context";
import { BRAND_CONFIG } from "@haihire/shared";
import { cn } from "cn";

export interface GatewayNavbarProps {
  className?: string;
  maxWidthClassName?: string;
}

export function GatewayNavbar({
  className,
  maxWidthClassName = "max-w-7xl",
}: GatewayNavbarProps) {
  const { isAuthenticated, user } = useAuth();

  return (
    <header
      className={cn(
        "sticky top-0 z-40 w-full h-16 bg-background/80 backdrop-blur-md border-b border-border transition-colors select-none",
        className,
      )}
    >
      <div
        className={cn(
          "mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4",
          maxWidthClassName,
        )}
      >
        {/* Left: Brand Identity with link to home */}
        <Link
          href="/"
          aria-label={BRAND_CONFIG.name}
          className="rounded-md hover:opacity-90 transition-opacity focus:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          <BrandLogo size="md" />
        </Link>

        {/* Right: Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2.5">
          <div className="flex items-center gap-1.5">
            <ThemeToggle />
            <LanguageDropdown />
          </div>

          {/* Authenticated user menu if already logged in */}
          {isAuthenticated && user && <UserMenu />}
        </div>
      </div>
    </header>
  );
}
