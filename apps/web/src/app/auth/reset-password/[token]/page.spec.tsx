import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockResetPassword } = vi.hoisted(() => ({
  mockResetPassword: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useParams: () => ({ token: "valid-reset-token-123456789" }),
}));

vi.mock("@/lib/api", () => ({
  authApi: { resetPassword: mockResetPassword },
}));

import ResetPasswordPage from "./page";

describe("ResetPasswordPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("validates password mismatch and submits valid reset token in body", async () => {
    mockResetPassword.mockResolvedValue({ success: true });
    const expiredListener = vi.fn();
    window.addEventListener("haihire:auth-expired", expiredListener);
    try {
      const { container } = render(<ResetPasswordPage />);

      const inputs = container.querySelectorAll('input[type="password"]');
      const submitBtn = screen.getByRole("button", {
        name: /reset password|đặt lại mật khẩu/i,
      });

      fireEvent.change(inputs[0]!, { target: { value: "new-password-123" } });
      fireEvent.change(inputs[1]!, { target: { value: "different-password" } });
      fireEvent.click(submitBtn);

      expect(mockResetPassword).not.toHaveBeenCalled();

      fireEvent.change(inputs[1]!, { target: { value: "new-password-123" } });
      fireEvent.click(submitBtn);

      await waitFor(() => {
        expect(mockResetPassword).toHaveBeenCalledWith({
          token: "valid-reset-token-123456789",
          newPassword: "new-password-123",
        });
      });
      expect(expiredListener).toHaveBeenCalledTimes(1);
    } finally {
      window.removeEventListener("haihire:auth-expired", expiredListener);
    }
  });
});
