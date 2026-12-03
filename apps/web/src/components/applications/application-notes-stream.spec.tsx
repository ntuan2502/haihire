import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { ApplicationNotesStream } from "./application-notes-stream";

vi.mock("@/context/auth-context", () => ({
  useAuth: () => ({
    user: {
      id: "user-1",
      name: "Jane Recruiter",
      role: "RECRUITER",
      organizationId: "org-1",
      isOwner: false,
    },
  }),
}));

vi.mock("@/hooks/use-has-permission", () => ({
  useHasPermission: () => true,
}));

vi.mock("@/hooks/use-queries", () => ({
  useApplicationNotes: () => ({ data: [], isLoading: false }),
  useAddApplicationNoteMutation: () => ({
    mutateAsync: vi.fn().mockResolvedValue({}),
    isPending: false,
  }),
  useUpdateApplicationNoteMutation: () => ({
    mutateAsync: vi.fn().mockResolvedValue({}),
    isPending: false,
  }),
  useDeleteApplicationNoteMutation: () => ({
    mutateAsync: vi.fn().mockResolvedValue({}),
    isPending: false,
  }),
}));

vi.mock("@/i18n", () => ({
  useI18n: () => ({
    t: (key: string) => key,
  }),
}));

describe("ApplicationNotesStream", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("preserves unsaved note draft when collapsing and re-expanding the card", () => {
    render(<ApplicationNotesStream applicationId="app-1" />);

    const textarea = screen.getByPlaceholderText(
      "applications.notePlaceholder",
    ) as HTMLTextAreaElement;
    fireEvent.change(textarea, { target: { value: "Unsaved draft note" } });
    expect(textarea.value).toBe("Unsaved draft note");

    const collapseBtn = screen.getByRole("button", {
      name: "applications.aiEvaluation.collapseAll",
    });
    expect(collapseBtn).toHaveAttribute("aria-expanded", "true");
    fireEvent.click(collapseBtn);

    const expandBtn = screen.getByRole("button", {
      name: "applications.aiEvaluation.expandAll",
    });
    expect(expandBtn).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(expandBtn);

    const restoredTextarea = screen.getByPlaceholderText(
      "applications.notePlaceholder",
    ) as HTMLTextAreaElement;
    expect(restoredTextarea.value).toBe("Unsaved draft note");
  });
});
