import { describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import { useUnsavedChangesWarning } from "./use-unsaved-changes-warning";

function HookHarness({ enabled }: { enabled: boolean }) {
  useUnsavedChangesWarning(enabled);
  return null;
}

describe("useUnsavedChangesWarning hook", () => {
  it("prevents beforeunload default only when enabled is true", () => {
    const { rerender, unmount } = render(<HookHarness enabled={false} />);

    const cleanEvent = new Event("beforeunload", { cancelable: true });
    const preventCleanSpy = vi.spyOn(cleanEvent, "preventDefault");
    window.dispatchEvent(cleanEvent);
    expect(preventCleanSpy).not.toHaveBeenCalled();

    rerender(<HookHarness enabled />);
    const dirtyEvent = new Event("beforeunload", { cancelable: true });
    const preventDirtySpy = vi.spyOn(dirtyEvent, "preventDefault");
    window.dispatchEvent(dirtyEvent);
    expect(preventDirtySpy).toHaveBeenCalledTimes(1);

    unmount();
    const afterUnmountEvent = new Event("beforeunload", { cancelable: true });
    const preventAfterSpy = vi.spyOn(afterUnmountEvent, "preventDefault");
    window.dispatchEvent(afterUnmountEvent);
    expect(preventAfterSpy).not.toHaveBeenCalled();
  });
});
