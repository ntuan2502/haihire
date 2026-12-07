import { fireEvent, render, screen } from "@testing-library/react";
import { EMAIL_SHELL_MARKER } from "@haihire/shared";
import { describe, expect, it, vi } from "vitest";
import { SystemEmailPreviewCard } from "./system-email-preview-card";

vi.mock("@/i18n", () => ({
  useI18n: () => ({
    locale: "vi",
    t: (key: string) => {
      const map: Record<string, string> = {
        "email.systemPreviewSectionTitle": "Xem trước email hệ thống",
        "email.systemPreviewSectionDesc": "Mô tả xem trước",
        "email.systemPreviewLanguageLabel": "Ngôn ngữ xem trước",
        "email.systemPreviewLangVi": "Tiếng Việt",
        "email.systemPreviewLangEn": "Tiếng Anh",
        "email.systemPreviewReadOnlyBadge": "Mẫu hệ thống",
        "email.systemPreviewWorkspaceScope": "Tổ chức",
        "email.systemPreviewPlatformScope": "Nền tảng",
        "email.systemPreviewBtn": "Xem giao diện",
        "email.systemPreviewInviteTitle": "Lời mời tham gia tổ chức",
        "email.systemPreviewInviteDesc": "Gửi kèm đường dẫn mời.",
        "email.systemPreviewOrgTestTitle": "Kiểm tra gửi thư tổ chức",
        "email.systemPreviewOrgTestDesc": "Kiểm tra cấu hình tổ chức.",
        "email.systemPreviewSystemTestTitle": "Kiểm tra thư hệ thống",
        "email.systemPreviewSystemTestDesc": "Bản xem trước mẫu.",
        "email.defaultSenderName": "HaiHire",
        "email.sampleCandidateName": "Nguyễn Văn An",
        "email.livePreview": "Xem trước",
        "email.toLabel": "Đến",
        "email.mobileBackToInbox": "Hộp thư",
        "email.previewDeviceControls": "Thiết bị",
        "email.previewDeviceDesktop": "Máy tính",
        "email.previewDeviceTablet": "Tablet",
        "email.previewDeviceMobile": "Điện thoại",
      };
      return map[key] ?? key;
    },
  }),
}));

describe("SystemEmailPreviewCard", () => {
  it("renders all 3 built-in system emails and opens sandboxed WYSIWYG previews across vi and en", () => {
    render(
      <SystemEmailPreviewCard
        organizationName="Acme Recruiting"
        senderName="Acme HR"
        senderEmail="hr@acme.io"
        provider="SMTP"
      />,
    );

    expect(screen.getByText("Lời mời tham gia tổ chức")).toBeInTheDocument();
    expect(screen.getByText("Kiểm tra gửi thư tổ chức")).toBeInTheDocument();
    expect(screen.getByText("Kiểm tra thư hệ thống")).toBeInTheDocument();

    // Switch preview language to EN and open the workspace invitation preview
    fireEvent.click(screen.getByRole("button", { name: "Tiếng Anh" }));
    const viewButtons = screen.getAllByRole("button", {
      name: "Xem giao diện",
    });
    fireEvent.click(viewButtons[0]);

    const iframe = document.querySelector("iframe");
    expect(iframe).not.toBeNull();
    const srcDoc = iframe?.getAttribute("srcdoc") ?? "";
    expect(srcDoc).toContain(EMAIL_SHELL_MARKER);
    expect(srcDoc).toContain("Acme Recruiting");
    expect(srcDoc).toContain("Accept Invitation");
    expect(srcDoc).toContain("default-src 'none'");
  });
});
