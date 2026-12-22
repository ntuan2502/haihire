"use client";

import { useEffect, useState, type ReactNode } from "react";
import { AppSidebar } from "@/components/app-sidebar";
import { DashboardHeader } from "@/components/layout/dashboard-header";
import { EmailVerificationBanner } from "@/components/shared";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { useAuth } from "@/context/auth-context";

const SHORT_VIEWPORT_MAX_HEIGHT = 480;

export function DashboardFrame({
  children,
  defaultSidebarOpen = true,
}: {
  children: ReactNode;
  defaultSidebarOpen?: boolean;
}) {
  const { user } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(defaultSidebarOpen);

  // Auto-collapse the desktop sidebar on short landscape phone viewports without affecting shared useIsMobile().
  useEffect(() => {
    if (
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function"
    ) {
      return;
    }
    const mql = window.matchMedia(
      `(max-height: ${SHORT_VIEWPORT_MAX_HEIGHT}px)`,
    );
    const syncHeightMode = () => {
      if (mql.matches) {
        setSidebarOpen(false);
      } else {
        setSidebarOpen(defaultSidebarOpen);
      }
    };
    syncHeightMode();
    mql.addEventListener("change", syncHeightMode);
    return () => {
      mql.removeEventListener("change", syncHeightMode);
    };
  }, [defaultSidebarOpen]);

  // Keep Ctrl/Cmd+B out of stock SidebarProvider while typing or while any dialog is open.
  useEffect(() => {
    const guardSidebarShortcut = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() === "b" && (event.metaKey || event.ctrlKey)) {
        const target = event.target instanceof Element ? event.target : null;
        const isTypingTarget = Boolean(
          target &&
          (target.tagName === "INPUT" ||
            target.tagName === "TEXTAREA" ||
            target.tagName === "SELECT" ||
            (target instanceof HTMLElement && target.isContentEditable) ||
            target.closest('[contenteditable="true"]')),
        );
        if (isTypingTarget || document.querySelector('[role="dialog"]')) {
          event.stopPropagation();
        }
      }
    };

    document.addEventListener("keydown", guardSidebarShortcut);
    return () => {
      document.removeEventListener("keydown", guardSidebarShortcut);
    };
  }, []);

  return (
    <SidebarProvider open={sidebarOpen} onOpenChange={setSidebarOpen}>
      <AppSidebar />
      <SidebarInset id="main-content" className="min-w-0">
        <DashboardHeader />
        <EmailVerificationBanner className="mx-4 mt-3 sm:mx-6" />
        <div
          key={user?.organizationId ?? "no-org"}
          className="flex min-h-0 flex-1 flex-col"
        >
          {children}
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
