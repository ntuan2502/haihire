import { StrictMode } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockVerifyEmail, mockResendVerification, mockRefreshUser } = vi.hoisted(
  () => ({
    mockVerifyEmail: vi.fn(),
    mockResendVerification: vi.fn(),
    mockRefreshUser: vi.fn().mockResolvedValue(null),
  }),
);

vi.mock("next/navigation", () => ({
  useParams: () => ({ token: "valid-email-verify-token-123456" }),
}));

vi.mock("@/context/auth-context", () => ({
  useAuth: () => ({
    isAuthenticated: true,
    user: { id: "u1", email: "alice@example.com", organizationId: "org-1" },
    refreshUser: mockRefreshUser,
  }),
}));

vi.mock("@/lib/api", () => ({
  authApi: {
    verifyEmail: mockVerifyEmail,
    resendVerification: mockResendVerification,
  },
}));

vi.mock("@/lib/toast", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

import VerifyEmailPage from "./page";

describe("VerifyEmailPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("submits single-use verify token exactly once even under React 19 StrictMode", async () => {
    mockVerifyEmail.mockResolvedValue({ success: true, verified: true });

    render(
      <StrictMode>
        <VerifyEmailPage />
      </StrictMode>,
    );

    await waitFor(() => {
      expect(mockVerifyEmail).toHaveBeenCalledTimes(1);
    });
    expect(mockVerifyEmail).toHaveBeenCalledWith({
      token: "valid-email-verify-token-123456",
    });
    await waitFor(() => {
      expect(mockRefreshUser).toHaveBeenCalledTimes(1);
    });
    expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument();
  });
});
