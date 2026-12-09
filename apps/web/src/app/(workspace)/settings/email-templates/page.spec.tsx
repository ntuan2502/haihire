import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  render,
  screen,
  fireEvent,
  waitFor,
  within,
} from "@testing-library/react";
import EmailTemplatesSettingsPage from "./page";
import type { EmailFlowConfig, EmailTemplate } from "@/lib/email-templates";
import { toast } from "@/lib/toast";

vi.mock("@/lib/toast", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

const mockCreateTemplate = vi.fn();
const mockUpdateTemplate = vi.fn();
const mockDuplicateTemplate = vi.fn();
const mockDeleteTemplate = vi.fn();
const mockUpdateFlow = vi.fn();

let mockTemplates: EmailTemplate[] = [];
let mockFlows: EmailFlowConfig[] = [];
let mockCanManageTemplates = true;

vi.mock("@/hooks/use-has-permission", () => ({
  useHasPermission: () => mockCanManageTemplates,
}));

vi.mock("@/hooks/use-queries", () => ({
  useEmailTemplates: () => ({ data: mockTemplates, isLoading: false }),
  useEmailFlows: () => ({ data: mockFlows, isLoading: false }),
  useEmailSettings: () => ({
    data: {
      provider: "SIMULATED",
      fromName: "HaiHire Team",
      fromEmail: "hr@haihire.vn",
    },
  }),
  useCreateEmailTemplateMutation: () => ({
    mutateAsync: mockCreateTemplate,
    isPending: false,
  }),
  useUpdateEmailTemplateMutation: () => ({
    mutateAsync: mockUpdateTemplate,
    isPending: false,
  }),
  useDuplicateEmailTemplateMutation: () => ({
    mutateAsync: mockDuplicateTemplate,
    isPending: false,
  }),
  useDeleteEmailTemplateMutation: () => ({
    mutateAsync: mockDeleteTemplate,
    isPending: false,
  }),
  useUpdateEmailFlowMutation: () => ({
    mutateAsync: mockUpdateFlow,
    isPending: false,
  }),
}));

vi.mock("@/i18n", () => ({
  useI18n: () => ({
    t: (key: string, params?: Record<string, string>) => {
      const map: Record<string, string> = {
        "email.flowsSectionTitle": "Luồng gửi Email tự động",
        "email.flowsSectionDesc": "Gán mẫu vào 4 luồng chính",
        "email.flowApplicationReceivedTitle": "Xác nhận nộp hồ sơ",
        "email.flowApplicationReceivedDesc": "Gửi khi ứng viên nộp CV",
        "email.flowInterviewScheduledTitle": "Mời phỏng vấn",
        "email.flowInterviewScheduledDesc": "Gửi khi tạo lịch",
        "email.flowApplicationRejectedTitle": "Thông báo từ chối",
        "email.flowApplicationRejectedDesc": "Gửi khi chuyển sang Từ chối",
        "email.flowApplicationOfferTitle": "Thư đề nghị nhận việc",
        "email.flowApplicationOfferDesc": "Gửi khi chuyển sang Offer",
        "email.flowAutoEnabled": "Tự động bật",
        "email.flowAutoDisabled": "Đang tắt",
        "email.flowUnassigned": "Chưa gán mẫu",
        "email.libraryTitle": "Thư viện mẫu Email",
        "email.libraryDesc": "Quản lý mẫu",
        "email.newTemplateBtn": "Tạo mẫu mới",
        "email.createModalTitle": "Tạo mẫu Email mới",
        "email.templateTitleLabel": "Tên mẫu",
        "email.templateTitlePlaceholder": "Nhập tên mẫu",
        "email.templateCategoryLabel": "Phân loại",
        "email.templateEnabledLabel": "Kích hoạt mẫu",
        "email.subject": "Tiêu đề",
        "email.body": "Nội dung",
        "email.systemBadge": "Hệ thống",
        "email.customBadge": "Tùy chỉnh",
        "email.systemProtectedHint":
          "Mẫu mặc định của hệ thống được bảo vệ khỏi thao tác xóa.",
        "email.deleteBtn": "Xóa mẫu",
        "email.deleteConfirmTitle": "Xóa mẫu Email",
        "email.deleteConfirmDesc": `Bạn muốn xóa mẫu ${params?.name ?? ""}?`,
        "email.deleteConfirmAssignedWarning": `Đang gán vào luồng: ${params?.flows ?? ""}`,
        "email.duplicateBtn": "Nhân bản",
        "email.copySuffix": "Bản sao",
        "email.statusEnabled": "Đang bật",
        "email.statusDisabled": "Đang tắt",
        "email.assignedFlowsLabel": "Đang dùng ở luồng:",
        "email.optApplicationConfirmation": "Xác nhận ứng tuyển",
        "email.optInterviewInvitation": "Mời phỏng vấn",
        "email.optRejection": "Từ chối",
        "email.optOffer": "Đề nghị nhận việc",
        "email.optCustom": "Tùy chỉnh",
        "email.saveTemplate": "Lưu mẫu",
        "email.livePreview": "Xem trước",
        "email.selectTemplate": "Chọn mẫu email",
        "email.discardDraftTitle": "Bỏ qua các thay đổi chưa lưu?",
        "email.discardDraftMessage": `Bạn đang có chỉnh sửa chưa lưu trong "${params?.name ?? ""}".`,
        "email.discardDraftConfirm": "Bỏ thay đổi",
        "email.templatesLoadError": "Không thể tải danh sách mẫu email.",
        "common.retry": "Thử lại",
        "common.cancel": "Hủy",
      };
      return map[key] ?? key;
    },
  }),
}));

describe("EmailTemplatesSettingsPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCanManageTemplates = true;
    const sysTemplate: EmailTemplate = {
      id: "uuid-sys-1",
      type: "APPLICATION_CONFIRMATION",
      name: "Mẫu xác nhận mặc định",
      subject: "Đã nhận hồ sơ {{job_title}}",
      body: "<p>Cảm ơn {{candidate_name}}</p>",
      enabled: true,
      isSystem: true,
    };
    const customOfferTemplate: EmailTemplate = {
      id: "uuid-cust-2",
      type: "OFFER",
      name: "Thư mời Tech Lead",
      subject: "Offer {{job_title}}",
      body: "<p>Chào mừng {{candidate_name}}</p>",
      enabled: true,
      isSystem: false,
    };
    mockTemplates = [sysTemplate, customOfferTemplate];
    mockFlows = [
      {
        id: "f-1",
        flowKey: "APPLICATION_RECEIVED",
        templateId: sysTemplate.id,
        enabled: true,
        template: sysTemplate,
      },
      {
        id: "f-2",
        flowKey: "INTERVIEW_SCHEDULED",
        templateId: null,
        enabled: false,
        template: null,
      },
      {
        id: "f-3",
        flowKey: "APPLICATION_REJECTED",
        templateId: null,
        enabled: false,
        template: null,
      },
      {
        id: "f-4",
        flowKey: "APPLICATION_OFFER",
        templateId: customOfferTemplate.id,
        enabled: true,
        template: customOfferTemplate,
      },
    ];
    mockCreateTemplate.mockResolvedValue({
      ...customOfferTemplate,
      id: "uuid-created-3",
      name: "Mẫu Phỏng Vấn Vòng 2",
      type: "INTERVIEW_INVITATION",
    });
    mockDuplicateTemplate.mockResolvedValue({
      ...sysTemplate,
      id: "uuid-dup-4",
      name: "Mẫu xác nhận mặc định (Bản sao)",
      isSystem: false,
    });
    mockDeleteTemplate.mockResolvedValue({ deleted: true, id: "uuid-cust-2" });
    mockUpdateFlow.mockResolvedValue(mockFlows[0]);
  });

  it("renders all 4 email flow cards, protects isSystem template from deletion, and supports flow toggling", async () => {
    render(<EmailTemplatesSettingsPage />);

    // 4 flow titles present
    expect(screen.getAllByText("Xác nhận nộp hồ sơ").length).toBeGreaterThan(0);
    expect(screen.getByText("Mời phỏng vấn")).toBeInTheDocument();
    expect(screen.getByText("Thông báo từ chối")).toBeInTheDocument();
    expect(screen.getAllByText("Thư đề nghị nhận việc").length).toBeGreaterThan(
      0,
    );

    // Initially selects system template: shows protected hint & hides Delete button
    expect(
      screen.getByText(
        "Mẫu mặc định của hệ thống được bảo vệ khỏi thao tác xóa.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Xóa mẫu" }),
    ).not.toBeInTheDocument();

    // Toggle APPLICATION_RECEIVED flow switch
    const flowSwitch = screen.getByRole("switch", {
      name: "Xác nhận nộp hồ sơ",
    });
    fireEvent.click(flowSwitch);

    await waitFor(() => {
      expect(mockUpdateFlow).toHaveBeenCalledWith({
        flowKey: "APPLICATION_RECEIVED",
        data: { enabled: false },
      });
    });
  });

  it("creates a custom template via modal, duplicates a template, and warns bound flows when deleting a custom template", async () => {
    render(<EmailTemplatesSettingsPage />);

    // Duplicate first template from sidebar button
    const dupBtns = screen.getAllByRole("button", { name: "Nhân bản" });
    fireEvent.click(dupBtns[0]);
    await waitFor(() => {
      expect(mockDuplicateTemplate).toHaveBeenCalledWith({
        id: "uuid-sys-1",
        name: "Mẫu xác nhận mặc định (Bản sao)",
      });
    });

    // Open Create Modal and submit a new template
    fireEvent.click(screen.getByRole("button", { name: "Tạo mẫu mới" }));
    const titleInput = document.getElementById("new-template-name");
    expect(titleInput).toBeTruthy();
    fireEvent.change(titleInput!, {
      target: { value: "Mẫu Phỏng Vấn Vòng 2" },
    });
    fireEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "Tạo mẫu mới",
      }),
    );

    await waitFor(() => {
      expect(mockCreateTemplate).toHaveBeenCalledWith(
        expect.objectContaining({
          name: "Mẫu Phỏng Vấn Vòng 2",
        }),
      );
      expect(toast.success).toHaveBeenCalledWith("email.createSuccess");
      expect(
        document.getElementById("new-template-name"),
      ).not.toBeInTheDocument();
    });

    // Select custom template bound to APPLICATION_OFFER and trigger Delete modal with flow warning
    fireEvent.click(screen.getByText("Thư mời Tech Lead"));
    const deleteBtn = await screen.findByRole("button", { name: "Xóa mẫu" });
    fireEvent.click(deleteBtn);

    expect(
      screen.getByText(/Đang gán vào luồng: Thư đề nghị nhận việc/),
    ).toBeInTheDocument();

    const confirmDeleteBtns = screen.getAllByRole("button", {
      name: "Xóa mẫu",
    });
    fireEvent.click(confirmDeleteBtns[confirmDeleteBtns.length - 1]);

    await waitFor(() => {
      expect(mockDeleteTemplate).toHaveBeenCalledWith("uuid-cust-2");
    });
  });

  it("renders standardized read-only banner when user lacks email:manage_templates", () => {
    mockCanManageTemplates = false;

    render(<EmailTemplatesSettingsPage />);

    expect(screen.getByText("settings.readOnlyAdmin")).toBeInTheDocument();
  });

  it("keeps disabled flow OFF (enabled: false) when assigning a matching-category template to an unassigned/disabled flow", async () => {
    const interviewTpl: EmailTemplate = {
      id: "uuid-intv-1",
      type: "INTERVIEW_INVITATION",
      name: "Mẫu mời phỏng vấn chuẩn",
      subject: "Interview {{job_title}}",
      body: "<p>Hi {{candidate_name}}</p>",
      enabled: true,
      isSystem: true,
    };
    mockTemplates = [...mockTemplates, interviewTpl];

    render(<EmailTemplatesSettingsPage />);

    const selectTrigger = screen.getByRole("combobox", {
      name: /Mời phỏng vấn/,
    });
    fireEvent.click(selectTrigger);

    const templateOption = await screen.findByRole("option", {
      name: /Mẫu mời phỏng vấn chuẩn/,
    });
    expect(
      screen.queryByRole("option", { name: /Thư mời Tech Lead/ }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("option", { name: /Mẫu xác nhận mặc định/ }),
    ).not.toBeInTheDocument();
    fireEvent.click(templateOption);

    await waitFor(() => {
      expect(mockUpdateFlow).toHaveBeenCalledWith({
        flowKey: "INTERVIEW_SCHEDULED",
        data: {
          templateId: "uuid-intv-1",
          enabled: false,
        },
      });
    });
  });

  it("prompts before discarding unsaved editor changes when switching templates", async () => {
    render(<EmailTemplatesSettingsPage />);

    const subjectInput = screen.getByDisplayValue(
      "Đã nhận hồ sơ {{job_title}}",
    );
    fireEvent.change(subjectInput, {
      target: { value: "Edited unsaved subject" },
    });

    fireEvent.click(screen.getByText("Thư mời Tech Lead"));

    expect(
      await screen.findByText("Bỏ qua các thay đổi chưa lưu?"),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Hủy" }));
    expect(
      screen.queryByText("Bỏ qua các thay đổi chưa lưu?"),
    ).not.toBeInTheDocument();
    expect(
      screen.getByDisplayValue("Edited unsaved subject"),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByText("Thư mời Tech Lead"));
    fireEvent.click(await screen.findByRole("button", { name: "Bỏ thay đổi" }));
    expect(
      await screen.findByDisplayValue("Offer {{job_title}}"),
    ).toBeInTheDocument();
  });

  it("saves active status toggle immediately without discarding unsaved editor changes and keeps Live Preview visible for read-only users", async () => {
    mockUpdateTemplate.mockResolvedValue({
      ...mockTemplates[0],
      enabled: false,
    });

    const { rerender } = render(<EmailTemplatesSettingsPage />);

    const subjectInput = screen.getByDisplayValue(
      "Đã nhận hồ sơ {{job_title}}",
    );
    fireEvent.change(subjectInput, {
      target: { value: "Unsaved draft subject" },
    });

    const enableSwitch = screen.getByRole("switch", {
      name: "Kích hoạt mẫu",
    });
    fireEvent.click(enableSwitch);

    await waitFor(() => {
      expect(mockUpdateTemplate).toHaveBeenCalledWith({
        type: "APPLICATION_CONFIRMATION",
        data: { enabled: false },
      });
    });

    expect(
      screen.getByDisplayValue("Unsaved draft subject"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Xem trước" }),
    ).toBeInTheDocument();

    mockCanManageTemplates = false;
    rerender(<EmailTemplatesSettingsPage />);
    expect(
      screen.getByRole("button", { name: "Xem trước" }),
    ).toBeInTheDocument();
  });
});
