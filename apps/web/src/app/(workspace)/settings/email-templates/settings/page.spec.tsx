import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import EmailSettingsPage from "./page";

const mockHasPerm = vi.fn(() => true);
const mockUseEmailSettings = vi.fn();
const mockUpdateMutate = vi.fn();
const mockSendTestMutate = vi.fn();

vi.mock("@/hooks/use-has-permission", () => ({
  useHasPermission: () => mockHasPerm(),
}));

vi.mock("@/hooks/use-queries", () => ({
  useEmailSettings: () => mockUseEmailSettings(),
  useUpdateEmailSettingsMutation: () => ({
    mutateAsync: mockUpdateMutate,
    isPending: false,
  }),
  useSendTestEmailMutation: () => ({
    mutateAsync: mockSendTestMutate,
    isPending: false,
  }),
}));

vi.mock("@/lib/toast", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

describe("EmailSettingsPage (/settings/email-templates/settings)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockHasPerm.mockReturnValue(true);
    mockUseEmailSettings.mockReturnValue({
      data: {
        provider: "SIMULATED",
        fromName: "HaiHire Team",
        fromEmail: "noreply@haihire.io",
        smtpHost: "",
        smtpPort: 587,
        smtpUser: "",
        smtpPass: "",
        resendApiKey: "",
        sendgridApiKey: "",
      },
      isPending: false,
      isError: false,
    });
  });

  it("allows selecting a different provider and saving updated settings", async () => {
    mockUpdateMutate.mockResolvedValue({ ok: true });
    render(<EmailSettingsPage />);

    const sendgridBtn = screen.getByRole("button", { name: /SendGrid/i });
    expect(sendgridBtn).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(sendgridBtn);
    expect(sendgridBtn).toHaveAttribute("aria-pressed", "true");

    const saveBtn = screen.getByRole("button", { name: /Lưu cấu hình|Save/i });
    expect(saveBtn).toBeEnabled();
    fireEvent.click(saveBtn);

    await waitFor(() =>
      expect(mockUpdateMutate).toHaveBeenCalledWith(
        expect.objectContaining({ provider: "SENDGRID" }),
      ),
    );
  });

  it("sends a test email when recipient address is provided and shows alert when settings load fails", async () => {
    mockSendTestMutate.mockResolvedValue({ sent: true });
    const { rerender } = render(<EmailSettingsPage />);

    const testEmailInput = screen.getByRole("textbox", {
      name: /email/i,
    }) as HTMLInputElement;
    const inputs = screen.getAllByRole("textbox");
    const testTargetInput = inputs[inputs.length - 1];
    fireEvent.change(testTargetInput, {
      target: { value: "qa-recipient@example.com" },
    });

    const sendTestBtn = screen.getByRole("button", {
      name: /Gửi email thử nghiệm|Send Test/i,
    });
    expect(sendTestBtn).toBeEnabled();
    fireEvent.click(sendTestBtn);

    await waitFor(() =>
      expect(mockSendTestMutate).toHaveBeenCalledWith(
        "qa-recipient@example.com",
      ),
    );
    expect(testEmailInput).toBeInTheDocument();

    mockUseEmailSettings.mockReturnValue({
      data: { provider: "SIMULATED" },
      isPending: false,
      isError: true,
    });
    rerender(<EmailSettingsPage />);
    expect(screen.getByRole("alert")).toBeInTheDocument();
  });

  it("allows clearing SMTP port without snapping back to 587 and validates invalid sender email inline", async () => {
    render(<EmailSettingsPage />);

    fireEvent.click(screen.getByRole("button", { name: /Máy chủ SMTP/i }));
    const portInput = screen.getByRole("spinbutton") as HTMLInputElement;
    expect(portInput.value).toBe("587");
    fireEvent.change(portInput, { target: { value: "" } });
    expect(portInput.value).toBe("");

    const emailInput = document.getElementById(
      "email-from-email",
    ) as HTMLInputElement;
    fireEvent.change(emailInput, { target: { value: "invalid-email" } });

    const saveBtn = screen.getByRole("button", { name: /Lưu cấu hình|Save/i });
    fireEvent.click(saveBtn);

    expect(mockUpdateMutate).not.toHaveBeenCalled();
    expect(emailInput).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("alert")).toBeInTheDocument();
  });
});
