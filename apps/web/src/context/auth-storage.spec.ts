import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  LOCALE_USER_KEY,
  USER_KEY,
  hasClientSessionHint,
  isSessionRequiredRoute,
  persistStoredAuthUser,
  readStoredAuthUser,
  removeStoredAuthUser,
  syncLocaleUserBinding,
} from "./auth-storage";

describe("auth-storage helpers (M-13 extraction)", () => {
  beforeEach(() => {
    localStorage.clear();
    document.cookie = "haihire_has_org=; path=/; max-age=0";
  });

  it("persists, reads, and removes auth user safely", () => {
    const sampleUser = {
      id: "user-1",
      email: "user@haihire.com",
      role: "ADMIN" as const,
      name: "Admin",
    };
    persistStoredAuthUser(sampleUser);
    expect(localStorage.getItem(USER_KEY)).toBeTruthy();
    expect(readStoredAuthUser()).toEqual(sampleUser);

    removeStoredAuthUser();
    expect(readStoredAuthUser()).toBeNull();
  });

  it("resets locale binding and dispatches haihire:locale-reset when switching userId", () => {
    const dispatchSpy = vi.spyOn(window, "dispatchEvent");
    localStorage.setItem(LOCALE_USER_KEY, "user-1");

    syncLocaleUserBinding("user-2");

    expect(localStorage.getItem(LOCALE_USER_KEY)).toBe("user-2");
    expect(dispatchSpy).toHaveBeenCalledWith(expect.any(Event));
    dispatchSpy.mockRestore();
  });

  it("detects client session hints and session-required routes", () => {
    expect(hasClientSessionHint()).toBe(false);
    document.cookie = "haihire_has_org=true; path=/";
    expect(hasClientSessionHint()).toBe(true);

    expect(isSessionRequiredRoute("/dashboard")).toBe(true);
    expect(isSessionRequiredRoute("/auth/onboarding")).toBe(true);
    expect(isSessionRequiredRoute("/careers/acme")).toBe(false);
  });
});
