import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { usePersistedColumns } from "./use-persisted-columns";

describe("usePersistedColumns", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("hydrates saved columns from localStorage and persists toggles", () => {
    localStorage.setItem(
      "cols:test",
      JSON.stringify({ email: false, phone: true }),
    );

    const { result } = renderHook(() =>
      usePersistedColumns("cols:test", {
        name: true,
        email: true,
        phone: false,
      }),
    );

    expect(result.current.columns).toEqual({
      name: true,
      email: false,
      phone: true,
    });

    act(() => {
      result.current.toggleColumn("email");
    });

    expect(result.current.columns.email).toBe(true);
    expect(JSON.parse(localStorage.getItem("cols:test") || "{}")).toEqual({
      name: true,
      email: true,
      phone: true,
    });
  });

  it("gracefully ignores corrupt JSON in localStorage", () => {
    localStorage.setItem("cols:corrupt", "{bad-json");

    const { result } = renderHook(() =>
      usePersistedColumns("cols:corrupt", { name: true }),
    );
    expect(result.current.columns).toEqual({ name: true });
  });
});
