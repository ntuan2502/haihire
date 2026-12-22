import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockForgotPassword } = vi.hoisted(() => ({
  mockForgotPassword: vi.fn(),
}));

vi.mock("@/lib/api", () => ({
  authApi: { forgotPassword: mockForgotPassword },
}));

vi.mock("@/hooks/use-public-auth-config", () => ({
  usePublicAuthConfig: () => ({
    data: {
      turnstileEnabled: false,
      turnstileSiteKey: null,
      emailVerificationRequired: false,
    },
  }),
}));

vi.mock("next-themes", () => ({
  useTheme: () => ({ resolvedTheme: "light" }),
}));

import ForgotPasswordPage from "./page";

describe("ForgotPasswordPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("submits email and shows neutral confirmation state", async () => {
    mockForgotPassword.mockResolvedValue({ success: true });
    render(<ForgotPasswordPage />);

    const input = screen.getByRole("textbox");
    fireEvent.change(input, { target: { value: "alice@example.com" } });
    fireEvent.click(
      screen.getByRole("button", { name: /send reset link|gửi liên kết/i }),
    );

    await waitFor(() => {
      expect(mockForgotPassword).toHaveBeenCalledWith({
        email: "alice@example.com",
      });
    });
    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: /check your email|kiểm tra hộp thư/i,
      }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });
});
