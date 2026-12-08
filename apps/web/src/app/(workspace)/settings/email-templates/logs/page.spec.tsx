import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import EmailLogsPage from "./page";
import type { EmailLog } from "@/lib/email-templates";

let mockSearchParamString = "";
let capturedEmailLogsParams: Record<string, unknown> | undefined;
let mockLogsError = false;
const mockRefetchLogs = vi.fn();
let mockIsMobile = false;

vi.mock("@/hooks/use-mobile", () => ({
  useIsMobile: () => mockIsMobile,
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/settings/email-templates/logs",
  useSearchParams: () => new URLSearchParams(mockSearchParamString),
}));

let mockLogs: EmailLog[] = [];

vi.mock("@/hooks/use-queries", () => ({
  useEmailLogs: (params?: Record<string, unknown>) => {
    capturedEmailLogsParams = params;
    return {
      data: {
        data: mockLogs,
        total: mockLogs.length,
        page: (params?.page as number) ?? 1,
        limit: (params?.limit as number) ?? 20,
        totalPages: 1,
      },
      isLoading: false,
      isError: mockLogsError,
      refetch: mockRefetchLogs,
    };
  },
}));

vi.mock("@/i18n", () => ({
  useI18n: () => ({
    locale: "vi",
    t: (key: string) => {
      const map: Record<string, string> = {
        "email.outboxTitle": "Hộp thư đi",
        "email.outboxDesc": "Lịch sử gửi email",
        "email.searchRecipient": "Tìm kiếm...",
        "email.allStatuses": "Tất cả",
        "email.statusSent": "Đã gửi",
        "email.statusSimulated": "Mô phỏng",
        "email.statusFailed": "Thất bại",
        "email.thSentAt": "Thời gian",
        "email.thRecipient": "Người nhận",
        "email.thTemplate": "Mẫu sử dụng",
        "email.thSubject": "Tiêu đề",
        "common.status": "Trạng thái",
        "email.thAction": "Thao tác",
        "email.viewDetails": "Chi tiết",
        "email.optOffer": "Đề nghị nhận việc",
        "email.logsLoadError": "Không thể tải nhật ký gửi thư lúc này.",
        "common.retry": "Thử lại",
      };
      return map[key] ?? key;
    },
  }),
}));

describe("EmailLogsPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSearchParamString = "";
    capturedEmailLogsParams = undefined;
    mockLogsError = false;
    mockIsMobile = false;
    window.history.replaceState(null, "", "/settings/email-templates/logs");
    mockLogs = [
      {
        id: "log-snapshot",
        candidateName: "Nguyen Van Snapshot",
        candidateEmail: "snap@example.com",
        templateId: "tpl-custom-1",
        templateName: "Thư mời Tech Lead VIP",
        templateType: "INTERVIEW_INVITATION",
        subject: "Subject Snapshot",
        body: "<p>Snapshot body</p>",
        status: "SENT",
        sentAt: "2026-11-10T10:00:00.000Z",
        senderName: "HR Team",
        senderEmail: "hr@example.com",
      },
      {
        id: "log-legacy",
        candidateName: "Tran Van Legacy",
        candidateEmail: "legacy@example.com",
        templateId: null,
        templateName: null,
        templateType: "OFFER",
        subject: "Subject Legacy",
        body: "<p>Legacy body</p>",
        status: "SIMULATED",
        sentAt: "2026-11-09T10:00:00.000Z",
        senderName: "HR Team",
        senderEmail: "hr@example.com",
      },
    ];
  });

  it("displays templateName snapshot when available and falls back to localized templateType label for legacy logs", () => {
    render(<EmailLogsPage />);

    expect(screen.getByText("Thư mời Tech Lead VIP")).toBeInTheDocument();
    expect(screen.getByText("Đề nghị nhận việc")).toBeInTheDocument();

    // Open preview modal on snapshot log and verify snapshot name appears in preview modal header
    const detailBtns = screen.getAllByRole("button", { name: /Chi tiết/i });
    fireEvent.click(detailBtns[0]);
    expect(
      screen.getAllByText("Thư mời Tech Lead VIP").length,
    ).toBeGreaterThanOrEqual(2);
  });

  it("hydrates search, status, page, and limit from URL and syncs changes to URL query params", () => {
    mockSearchParamString = "search=snap&status=SENT&page=2&limit=50";

    render(<EmailLogsPage />);

    expect(capturedEmailLogsParams).toMatchObject({
      search: "snap",
      status: "SENT",
      page: 2,
      limit: 50,
    });

    const statusTrigger = screen.getByRole("combobox", {
      name: /Trạng thái: Đã gửi/i,
    });
    expect(statusTrigger).toHaveTextContent(/Đã gửi/i);
    fireEvent.click(statusTrigger);
    fireEvent.click(screen.getByRole("option", { name: "Thất bại" }));

    expect(window.location.search).toContain("status=FAILED");
    expect(window.location.search).not.toContain("page=");
  });

  it("renders retry UI on load error and renders mobile card layout on small viewports", () => {
    mockLogsError = true;
    const { rerender } = render(<EmailLogsPage />);

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Không thể tải nhật ký gửi thư lúc này.",
    );
    fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
    expect(mockRefetchLogs).toHaveBeenCalledTimes(1);

    mockLogsError = false;
    mockIsMobile = true;
    rerender(<EmailLogsPage />);
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(screen.getByText("Subject Snapshot")).toBeInTheDocument();
  });
});
