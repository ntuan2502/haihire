import { LOCALE_COOKIE_KEY, LOCALE_STORAGE_KEY } from "@/i18n/config";
import { isWorkspaceRoute } from "@/lib/workspace-routes";
import type { User } from "@/types";

export const USER_KEY = "haihire_recruiter_user";
export const LOCALE_USER_KEY = "haihire_locale_user";

export function clearClientLocaleState(dispatchReset = true): void {
  if (typeof window !== "undefined") {
    try {
      localStorage.removeItem(LOCALE_STORAGE_KEY);
      localStorage.removeItem(LOCALE_USER_KEY);
    } catch {
      // Best-effort storage cleanup
    }
  }
  if (typeof document !== "undefined") {
    document.cookie = `${LOCALE_COOKIE_KEY}=; path=/; max-age=0; SameSite=Lax`;
  }
  if (dispatchReset && typeof window !== "undefined") {
    window.dispatchEvent(new Event("haihire:locale-reset"));
  }
}

export function syncLocaleUserBinding(userId: string | undefined | null): void {
  if (typeof window === "undefined" || !userId) return;
  try {
    const prevUserId = localStorage.getItem(LOCALE_USER_KEY);
    if (prevUserId && prevUserId !== userId) {
      clearClientLocaleState(true);
    }
    localStorage.setItem(LOCALE_USER_KEY, userId);
  } catch {
    // Best-effort storage sync
  }
}

export function setHasOrgCookie(hasOrg: boolean): void {
  if (typeof document === "undefined") return;
  const maxAge = 60 * 60 * 24 * 7; // 7 days
  const secure =
    typeof window !== "undefined" && window.location.protocol === "https:"
      ? "; Secure"
      : "";
  document.cookie = `haihire_has_org=${hasOrg ? "true" : "false"}; path=/; max-age=${maxAge}; SameSite=Lax${secure}`;
}

export function setAuthCookies(hasOrg: boolean): void {
  if (typeof document === "undefined") return;
  // Always sync org membership cookie; haihire_token is managed as an HttpOnly cookie by the backend
  setHasOrgCookie(hasOrg);
}

export function clearAuthCookies(): void {
  if (typeof document === "undefined") return;
  const secure =
    typeof window !== "undefined" && window.location.protocol === "https:"
      ? "; Secure"
      : "";
  document.cookie = `haihire_has_org=; path=/; max-age=0; SameSite=Lax${secure}`;
}

export function persistStoredAuthUser(user: User): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  } catch {
    // Best-effort storage sync
  }
}

export function removeStoredAuthUser(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(USER_KEY);
  } catch {
    // Best-effort storage cleanup
  }
}

export function readStoredAuthUser(): User | null {
  if (typeof window === "undefined") return null;
  try {
    const savedUser = localStorage.getItem(USER_KEY);
    return savedUser ? (JSON.parse(savedUser) as User) : null;
  } catch (err) {
    console.error("Failed to parse stored auth user:", err);
    return null;
  }
}

export function hasStoredLocaleUser(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return Boolean(localStorage.getItem(LOCALE_USER_KEY));
  } catch {
    return false;
  }
}

export function hasClientSessionHint(): boolean {
  if (typeof document === "undefined") return false;
  return Boolean(
    document.cookie.includes("haihire_has_org=") ||
    localStorage.getItem(USER_KEY),
  );
}

export function isSessionRequiredRoute(pathname: string): boolean {
  return isWorkspaceRoute(pathname) || pathname.startsWith("/auth/onboarding");
}
