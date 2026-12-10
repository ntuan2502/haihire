import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { CandidateNotesStream } from "./candidate-notes-stream";

const mockAddNoteMutateAsync = vi.fn().mockResolvedValue({});
const mockUpdateNoteMutateAsync = vi.fn().mockResolvedValue({});
const mockDeleteNoteMutateAsync = vi.fn().mockResolvedValue({});

const mockNotes = [
  {
    id: "note-1",
    organizationId: "org-1",
    candidateId: "cand-1",
    authorId: "user-1",
    authorName: "Jane Recruiter",
    authorRole: "RECRUITER",
    authorAvatarUrl: "https://gravatar.com/avatar/jane.png",
    content: "Strong candidate for fullstack positions",
    isEdited: false,
    createdAt: "2026-11-01T10:00:00Z",
    updatedAt: "2026-11-01T10:00:00Z",
  },
  {
    id: "note-2",
    organizationId: "org-1",
    candidateId: "cand-1",
    authorId: "user-2",
    authorName: "Bob Interviewer",
    authorRole: "INTERVIEWER",
    authorAvatarUrl: null,
    content: "Needs salary alignment check",
    isEdited: true,
    editHistory: [
      {
        content: "Initial salary expectation looks high",
        editedAt: "2026-11-02T10:30:00Z",
      },
    ],
    createdAt: "2026-11-02T10:00:00Z",
    updatedAt: "2026-11-02T11:00:00Z",
  },
];

let currentNotes = mockNotes;
const defaultMockUser = {
  id: "user-1",
  name: "Jane Recruiter",
  role: "RECRUITER",
  organizationId: "org-1",
  isOwner: false,
};
let mockAuthUser = defaultMockUser;

vi.mock("@/context/auth-context", () => ({
  useAuth: () => ({
    user: mockAuthUser,
  }),
}));

vi.mock("@/hooks/use-queries", () => ({
  useCandidateNotes: () => ({
    data: currentNotes,
    isLoading: false,
  }),
  useAddCandidateNoteMutation: () => ({
    mutateAsync: mockAddNoteMutateAsync,
    isPending: false,
  }),
  useUpdateCandidateNoteMutation: () => ({
    mutateAsync: mockUpdateNoteMutateAsync,
    isPending: false,
  }),
  useDeleteCandidateNoteMutation: () => ({
    mutateAsync: mockDeleteNoteMutateAsync,
    isPending: false,
  }),
}));

vi.mock("@/i18n", () => ({
  useI18n: () => ({
    t: (key: string, params?: Record<string, string | number>) => {
      const dict: Record<string, string> = {
        "candidates.notes": "Ghi chú ứng viên",
        "applications.notesStream.subtitle": "Dòng thời gian ghi chú",
        "applications.notesStream.placeholder": "Viết ghi chú...",
        "applications.notesStream.keyboardHint": "Nhấn Ctrl + Enter để lưu",
        "common.cancel": "Hủy",
        "applications.notesStream.addNote": "Thêm ghi chú",
        "common.saving": "Đang lưu...",
        "applications.notesStream.empty": "Chưa có ghi chú nào",
        "applications.notesStream.emptyCompact": "Chưa có ghi chú",
        "applications.notesStream.edited": "(đã chỉnh sửa)",
        "applications.notesStream.viewEditHistory": "Xem lịch sử chỉnh sửa",
        "applications.notesStream.editHistoryTitle":
          "Lịch sử chỉnh sửa ghi chú",
        "applications.notesStream.editHistoryCount": `${params?.count ?? 0} lần chỉnh sửa`,
        "applications.notesStream.currentVersion": "Hiện tại",
        "applications.notesStream.originalVersion": "Bản gốc",
        "applications.notesStream.previousVersion": `Phiên bản #${params?.version ?? 1}`,
        "common.close": "Đóng",
        "common.edit": "Sửa ghi chú",
        "common.delete": "Xóa ghi chú",
        "applications.notesStream.deleteConfirm": "Bạn có chắc chắn muốn xóa?",
        "applications.notesStream.save": "Lưu thay đổi",
      };
      return dict[key] || key;
    },
  }),
}));

vi.mock("@/lib/toast", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock("@/i18n/optional", () => ({
  useOptionalI18n: () => ({
    t: (key: string, params?: Record<string, string | number>) => {
      const dict: Record<string, string> = {
        "applications.notesStream.editHistoryTitle":
          "Lịch sử chỉnh sửa ghi chú",
        "applications.notesStream.editHistoryCount": `${params?.count ?? 0} lần chỉnh sửa`,
        "applications.notesStream.currentVersion": "Hiện tại",
        "applications.notesStream.originalVersion": "Bản gốc",
        "applications.notesStream.previousVersion": `Phiên bản #${params?.version ?? 1}`,
        "common.close": "Đóng",
      };
      return dict[key] || key;
    },
  }),
}));

describe("CandidateNotesStream Component", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    currentNotes = mockNotes;
    mockAuthUser = defaultMockUser;
  });

  it("renders stream notes with author names, badges and contents", () => {
    render(<CandidateNotesStream candidateId="cand-1" />);

    expect(screen.getByText("Jane Recruiter")).toBeDefined();
    expect(
      screen.getByText("Strong candidate for fullstack positions"),
    ).toBeDefined();
    expect(screen.getByText("Bob Interviewer")).toBeDefined();
    expect(screen.getByText("Needs salary alignment check")).toBeDefined();

    const avatarImg = document.querySelector(
      'img[src="https://gravatar.com/avatar/jane.png"]',
    );
    expect(avatarImg).not.toBeNull();
    expect(screen.getByText("BI")).toBeInTheDocument();
  });

  it("submits a new candidate note via composer", async () => {
    render(<CandidateNotesStream candidateId="cand-1" />);

    const textarea = screen.getByPlaceholderText("Viết ghi chú...");
    fireEvent.change(textarea, { target: { value: "New recruiter feedback" } });

    const addButton = screen.getByText("Thêm ghi chú");
    fireEvent.click(addButton);

    await waitFor(() => {
      expect(mockAddNoteMutateAsync).toHaveBeenCalledWith({
        candidateId: "cand-1",
        content: "New recruiter feedback",
      });
    });
  });

  it("allows starting and saving an inline edit for user's own note", async () => {
    render(<CandidateNotesStream candidateId="cand-1" />);

    const editButtons = screen.getAllByTitle("Sửa ghi chú");
    fireEvent.click(editButtons[0]);

    const editTextarea = screen.getByDisplayValue(
      "Strong candidate for fullstack positions",
    );
    fireEvent.change(editTextarea, {
      target: { value: "Updated: Exceeded expectations" },
    });

    const saveButton = screen.getByText("Lưu thay đổi");
    fireEvent.click(saveButton);

    await waitFor(() => {
      expect(mockUpdateNoteMutateAsync).toHaveBeenCalledWith({
        candidateId: "cand-1",
        noteId: "note-1",
        content: "Updated: Exceeded expectations",
      });
    });
  });

  it("allows deleting user's own note after confirmation", async () => {
    render(<CandidateNotesStream candidateId="cand-1" />);

    const deleteButtons = screen.getAllByTitle("Xóa ghi chú");
    fireEvent.click(deleteButtons[0]);

    expect(screen.getByText("Bạn có chắc chắn muốn xóa?")).toBeDefined();

    const confirmDeleteBtn = screen.getByRole("button", {
      name: /Xóa ghi chú/i,
    });
    fireEvent.click(confirmDeleteBtn);

    await waitFor(() => {
      expect(mockDeleteNoteMutateAsync).toHaveBeenCalledWith({
        candidateId: "cand-1",
        noteId: "note-1",
      });
    });
  });

  it("allows org ADMIN/Owner to delete other users' notes while hiding Edit, and opens edit history modal", () => {
    mockAuthUser = {
      id: "admin-1",
      name: "Alex Admin",
      role: "ADMIN",
      organizationId: "org-1",
      isOwner: true,
    };

    render(<CandidateNotesStream candidateId="cand-1" />);

    expect(screen.queryAllByTitle("Sửa ghi chú")).toHaveLength(0);
    expect(screen.getAllByTitle("Xóa ghi chú")).toHaveLength(2);

    const historyTrigger = screen.getByRole("button", {
      name: "Xem lịch sử chỉnh sửa",
    });
    fireEvent.click(historyTrigger);

    expect(screen.getByText("Lịch sử chỉnh sửa ghi chú")).toBeInTheDocument();
    expect(
      screen.getByText("Initial salary expectation looks high"),
    ).toBeInTheDocument();
    expect(screen.getByText("Bản gốc")).toBeInTheDocument();
    expect(screen.getByText("Hiện tại")).toBeInTheDocument();
  });

  it("never collapses composer textarea to height 0px when mounted in a hidden tab (scrollHeight === 0) and restores natural height on reset/submit", async () => {
    render(<CandidateNotesStream candidateId="cand-1" compact />);

    const textarea = screen.getByPlaceholderText(
      "Viết ghi chú...",
    ) as HTMLTextAreaElement;

    // Even when scrollHeight is 0 (hidden tab mount / jsdom default), height must never be locked to 0px
    expect(textarea.style.height).not.toBe("0px");
    expect(textarea.style.height).toBe("");

    fireEvent.focus(textarea);
    expect(textarea.style.height).toBe("");

    fireEvent.change(textarea, {
      target: { value: "Ghi chú mới từ tab ứng viên" },
    });
    expect(textarea.style.height).not.toBe("0px");

    fireEvent.click(screen.getByRole("button", { name: "Thêm ghi chú" }));

    await waitFor(() => {
      expect(mockAddNoteMutateAsync).toHaveBeenCalledWith({
        candidateId: "cand-1",
        content: "Ghi chú mới từ tab ứng viên",
      });
    });

    await waitFor(() => {
      expect(textarea.value).toBe("");
      expect(textarea.style.height).toBe("");
    });
  });
});
