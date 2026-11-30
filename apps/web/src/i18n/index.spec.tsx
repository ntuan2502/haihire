import { describe, it, expect, beforeEach, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";

vi.unmock("@/i18n");

import { I18nProvider, useI18n } from "./index";
import { LOCALE_COOKIE_KEY, LOCALE_STORAGE_KEY } from "./config";

function LocaleProbe() {
  const { locale, setLocale } = useI18n();
  return (
    <div>
      <span data-testid="locale">{locale}</span>
      <button type="button" onClick={() => void setLocale("vi")}>
        switch-vi
      </button>
    </div>
  );
}

describe("I18nProvider", () => {
  beforeEach(() => {
    localStorage.clear();
    document.cookie = `${LOCALE_COOKIE_KEY}=; path=/; max-age=0`;
    vi.restoreAllMocks();
  });

  it("resets locale back to browser default when haihire:locale-reset fires after storage/cookie cleanup (M-12)", async () => {
    vi.spyOn(window.navigator, "languages", "get").mockReturnValue(["en-US"]);

    render(
      <I18nProvider>
        <LocaleProbe />
      </I18nProvider>,
    );

    expect(screen.getByTestId("locale")).toHaveTextContent("en");

    await act(async () => {
      screen.getByRole("button", { name: "switch-vi" }).click();
    });

    await waitFor(() => {
      expect(screen.getByTestId("locale")).toHaveTextContent("vi");
    });
    expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe("vi");

    localStorage.removeItem(LOCALE_STORAGE_KEY);
    document.cookie = `${LOCALE_COOKIE_KEY}=; path=/; max-age=0`;

    await act(async () => {
      window.dispatchEvent(new Event("haihire:locale-reset"));
    });

    await waitFor(() => {
      expect(screen.getByTestId("locale")).toHaveTextContent("en");
    });
  });

  it("ignores stale async initLocale resolution after a newer setLocale/reset", async () => {
    const optionalMod = await import("./optional");
    let resolveDeferred!: () => void;
    const deferredLoad = new Promise<void>((resolve) => {
      resolveDeferred = resolve;
    });

    const getSpy = vi
      .spyOn(optionalMod, "getLocaleDictionary")
      .mockImplementation((loc) => (loc === "en" ? ({} as never) : undefined));
    const loadSpy = vi
      .spyOn(optionalMod, "loadLocaleDictionary")
      .mockImplementation(async (loc) => {
        if (loc === "vi") {
          await deferredLoad;
        }
      });

    localStorage.setItem(LOCALE_STORAGE_KEY, "vi");
    render(
      <I18nProvider>
        <LocaleProbe />
      </I18nProvider>,
    );

    // Clear storage and cookie and trigger reset while initial "vi" load is still pending
    localStorage.removeItem(LOCALE_STORAGE_KEY);
    document.cookie = `${LOCALE_COOKIE_KEY}=; path=/; max-age=0`;
    vi.spyOn(window.navigator, "languages", "get").mockReturnValue(["en-US"]);
    await act(async () => {
      window.dispatchEvent(new Event("haihire:locale-reset"));
    });

    await waitFor(() => {
      expect(screen.getByTestId("locale")).toHaveTextContent("en");
    });

    // Stale initial "vi" load resolves afterwards and must NOT overwrite "en"
    getSpy.mockRestore();
    loadSpy.mockRestore();
    await act(async () => {
      resolveDeferred();
    });

    expect(screen.getByTestId("locale")).toHaveTextContent("en");
  });
});
