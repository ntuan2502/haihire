import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockConfig } = vi.hoisted(() => ({
  mockConfig: {
    data: {
      turnstileEnabled: false,
      turnstileSiteKey: null as string | null,
      emailVerificationRequired: false,
    },
  },
}));

vi.mock("next-themes", () => ({
  useTheme: () => ({ resolvedTheme: "light" }),
}));

vi.mock("@/hooks/use-public-auth-config", () => ({
  usePublicAuthConfig: () => mockConfig,
}));

import { TurnstileWidget } from "./turnstile-widget";

describe("TurnstileWidget", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockConfig.data = {
      turnstileEnabled: false,
      turnstileSiteKey: null,
      emailVerificationRequired: false,
    };
    delete window.turnstile;
  });

  it("renders nothing when Turnstile is disabled at runtime", () => {
    const { container } = render(
      <TurnstileWidget onToken={vi.fn()} error={null} />,
    );
    expect(container.firstChild).toBeNull();
  });

  it("renders widget via window.turnstile, forwards token, and shows inline error", async () => {
    mockConfig.data = {
      turnstileEnabled: true,
      turnstileSiteKey: "cf-site-key-123",
      emailVerificationRequired: true,
    };
    const renderSpy = vi.fn().mockImplementation((_el, opts) => {
      opts.callback("verified-token-abc");
      return "widget-1";
    });
    const removeSpy = vi.fn();
    window.turnstile = {
      render: renderSpy,
      reset: vi.fn(),
      remove: removeSpy,
    };

    const onToken = vi.fn();
    const { unmount } = render(
      <TurnstileWidget
        id="test-turnstile"
        onToken={onToken}
        error="Captcha required"
      />,
    );

    await waitFor(() => {
      expect(renderSpy).toHaveBeenCalledWith(
        expect.any(HTMLElement),
        expect.objectContaining({
          sitekey: "cf-site-key-123",
          theme: "light",
        }),
      );
    });
    expect(onToken).toHaveBeenCalledWith("verified-token-abc");
    expect(screen.getByRole("alert")).toHaveTextContent("Captcha required");

    unmount();
    expect(removeSpy).toHaveBeenCalledWith("widget-1");
  });
});
