import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockState, mockResendVerification, mockRefreshUser, mockToast } =
  vi.hoisted(() => ({
    mockState: {
      emailVerificationRequired: true,
      user: {
        id: "u1",
        email: "unverified@example.com",
        emailVerified: false,
      } as { id: string; email: string; emailVerified?: boolean } | null,
    },
    mockResendVerification: vi.fn(),
    mockRefreshUser: vi.fn().mockResolvedValue(null),
    mockToast: { success: vi.fn(), error: vi.fn() },
  }));

vi.mock("@/context/auth-context", () => ({
  useAuth: () => ({
    user: mockState.user,
    refreshUser: mockRefreshUser,
  }),
}));

vi.mock("@/hooks/use-public-auth-config", () => ({
  usePublicAuthConfig: () => ({
    data: {
      turnstileEnabled: false,
      turnstileSiteKey: null,
      emailVerificationRequired: mockState.emailVerificationRequired,
    },
  }),
}));

vi.mock("@/lib/api", () => ({
  authApi: { resendVerification: mockResendVerification },
}));

vi.mock("@/lib/toast", () => ({ toast: mockToast }));

import { EmailVerificationBanner } from "./email-verification-banner";

describe("EmailVerificationBanner", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockState.emailVerificationRequired = true;
    mockState.user = {
      id: "u1",
      email: "unverified@example.com",
      emailVerified: false,
    };
  });

  it("hides when user is verified or verification is disabled", () => {
    mockState.user = { id: "u1", email: "ok@example.com", emailVerified: true };
    const { container, rerender } = render(<EmailVerificationBanner />);
    expect(container.firstChild).toBeNull();

    mockState.user = {
      id: "u1",
      email: "unverified@example.com",
      emailVerified: false,
    };
    mockState.emailVerificationRequired = false;
    rerender(<EmailVerificationBanner />);
    expect(container.firstChild).toBeNull();
  });

  it("renders banner for unverified user and calls resendVerification", async () => {
    mockResendVerification.mockResolvedValue({
      sent: true,
      alreadyVerified: false,
    });
    render(<EmailVerificationBanner />);

    const button = screen.getByRole("button");
    fireEvent.click(button);

    await waitFor(() => {
      expect(mockResendVerification).toHaveBeenCalledTimes(1);
    });
    expect(mockToast.success).toHaveBeenCalledTimes(1);
  });
});
