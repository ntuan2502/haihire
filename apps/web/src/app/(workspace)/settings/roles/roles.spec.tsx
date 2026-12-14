import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import RolesPermissionsSettingsPage from "./page";
import { Role } from "@haihire/shared";

const mockToastSuccess = vi.fn();
const mockToastError = vi.fn();

vi.mock("@/lib/toast", () => ({
  toast: {
    success: (...args: unknown[]) => mockToastSuccess(...args),
    error: (...args: unknown[]) => mockToastError(...args),
  },
}));

let mockCanManageRoles = true;
const mockIsMobile = vi.fn(() => false);
vi.mock("@/hooks/use-has-permission", () => ({
  useHasPermission: () => mockCanManageRoles,
  usePermissionState: () => ({
    allowed: mockCanManageRoles,
    isLoading: false,
  }),
}));
vi.mock("@/hooks/use-mobile", () => ({
  useIsMobile: () => mockIsMobile(),
}));

const mockUpdateRolePermissionsMutateAsync = vi.fn();
const mockResetRolePermissionsMutateAsync = vi.fn();
const mockRefetchMatrix = vi.fn();
let mockMatrixLoading = false;
let mockMatrixError: Error | null = null;
let mockMatrixData: Record<Role, Record<string, boolean>> = {
  ADMIN: {
    "org:view": true,
    "org:update": true,
    "org:delete": true,
    "org:manage_members": true,
    "org:manage_roles": true,
    "org:manage_billing": true,
    "org:transfer_ownership": true,
    "job:view": true,
    "job:create": true,
    "job:update": true,
    "job:delete": true,
    "candidate:view": true,
  },
  RECRUITER: {
    "job:view": true,
    "job:create": true,
    "candidate:view": true,
    "job:delete": false,
  },
  HIRING_MANAGER: {
    "job:view": true,
    "candidate:view": true,
  },
  INTERVIEWER: {
    "candidate:view": true,
  },
  MEMBER: {},
};

let capturedMatrixOptions: { enabled?: boolean } | undefined;

vi.mock("@/hooks/use-queries", () => ({
  useRolePermissionsMatrix: (options?: { enabled?: boolean }) => {
    capturedMatrixOptions = options;
    return {
      data: mockMatrixData,
      isLoading: mockMatrixLoading,
      isError: Boolean(mockMatrixError),
      error: mockMatrixError,
      refetch: mockRefetchMatrix,
    };
  },
  useUpdateRolePermissionsMutation: () => ({
    mutateAsync: mockUpdateRolePermissionsMutateAsync,
    isPending: false,
  }),
  useResetRolePermissionsMutation: () => ({
    mutateAsync: mockResetRolePermissionsMutateAsync,
    isPending: false,
  }),
}));

vi.mock("@/i18n", () => ({
  useI18n: () => ({
    t: (key: string) => {
      const dict: Record<string, string> = {
        "settings.rolesMatrix.title": "Role & Permissions Matrix",
        "settings.rolesMatrix.subtitle":
          "Configure fine-grained permissions per role for your organization.",
        "settings.rolesMatrix.tableSummary":
          "Matrix of roles and permissions in this organization",
        "settings.rolesMatrix.permissionColumn": "Permission",
        "common.saveChanges": "Save Changes",
        "common.saving": "Saving...",
        "settings.rolesMatrix.resetButton": "Reset",
        "settings.rolesMatrix.resetDefaultButton": "Reset to Default",
        "settings.rolesMatrix.resetDefaultConfirmTitle":
          "Reset Role Permissions",
        "settings.rolesMatrix.resetDefaultConfirmMessage":
          "This will reset all role permissions to system defaults. Continue?",
        "settings.rolesMatrix.resetDefaultConfirmButton": "Reset Permissions",
        "common.cancel": "Cancel",
        "settings.rolesMatrix.resetDefaultSuccess":
          "Role permissions have been reset to default values.",
        "settings.rolesMatrix.resetDefaultError":
          "Failed to reset role permissions.",
        "settings.rolesMatrix.saveSuccess": "Permissions updated successfully.",
        "settings.rolesMatrix.saveError": "Failed to update permissions.",
        "settings.rolesMatrix.loadError": "Failed to load role permissions.",
        "common.retry": "Retry",
        "settings.rolesMatrix.unsavedChanges": "unsaved changes",
        "settings.readOnlyAdmin":
          "You are viewing the permission matrix in read-only mode.",
        "settings.rolesMatrix.coreAdminProtected":
          "Core administrative permissions cannot be revoked from the Admin role.",
        "settings.rolesMatrix.adminRoleImmutable":
          "Admin role permissions are immutable and cannot be modified.",
        "settings.rolesMatrix.roleAdmin": "Admin",
        "settings.rolesMatrix.roleRecruiter": "Recruiter",
        "settings.rolesMatrix.roleHiringManager": "Hiring Manager",
        "settings.rolesMatrix.roleInterviewer": "Interviewer",
        "settings.rolesMatrix.roleMember": "Member",
        "settings.rolesMatrix.categoryOrg": "Organization Management",
        "settings.rolesMatrix.categoryJob": "Job Management",
        "settings.rolesMatrix.categoryCandidate": "Candidate Pipeline",
        "settings.rolesMatrix.categoryApplication": "Applications",
        "settings.rolesMatrix.categoryInterview": "Interviews",
        "settings.rolesMatrix.categorySourcing": "Talent Sourcing",
        "settings.rolesMatrix.categoryEmail": "Email & Communication",
        "settings.rolesMatrix.categorySettings": "Settings & Audit",
        "settings.rolesMatrix.permissions.org_view":
          "View organization details",
        "settings.rolesMatrix.permissions.org_update":
          "Update organization details",
        "settings.rolesMatrix.permissions.org_delete": "Delete organization",
        "settings.rolesMatrix.permissions.org_manage_billing": "Manage billing",
        "settings.rolesMatrix.permissions.org_transfer_ownership":
          "Transfer ownership",
        "settings.rolesMatrix.permissions.org_manage_roles":
          "Manage role permissions",
        "settings.rolesMatrix.permissions.job_view": "View jobs",
        "settings.rolesMatrix.permissions.job_create": "Create jobs",
        "settings.rolesMatrix.permissions.job_update": "Update jobs",
        "settings.rolesMatrix.permissions.job_delete": "Delete jobs",
        "settings.rolesMatrix.permissions.application_document_upload":
          "Upload application documents",
        "settings.rolesMatrix.permissions.interview_view":
          "View all interviews",
        "settings.rolesMatrix.permissions.interview_view_own":
          "View own interviews",
        "settings.rolesMatrix.permissions.interview_scorecard_submit":
          "Submit interview scorecards",
      };
      return dict[key] || key;
    },
  }),
}));

describe("RolesPermissionsSettingsPage Component", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    capturedMatrixOptions = undefined;
    mockCanManageRoles = true;
    mockIsMobile.mockReturnValue(false);
    mockMatrixLoading = false;
    mockMatrixError = null;
    mockMatrixData = {
      ADMIN: {
        "org:view": true,
        "org:update": true,
        "org:delete": true,
        "org:manage_members": true,
        "org:manage_roles": true,
        "org:manage_billing": true,
        "org:transfer_ownership": true,
        "job:view": true,
        "job:create": true,
        "job:update": true,
        "job:delete": true,
        "candidate:view": true,
      },
      RECRUITER: {
        "job:view": true,
        "job:create": true,
        "candidate:view": true,
        "job:delete": false,
      },
      HIRING_MANAGER: {
        "job:view": true,
        "candidate:view": true,
      },
      INTERVIEWER: {
        "candidate:view": true,
      },
      MEMBER: {},
    };
  });

  it("renders table with 5 role columns and permission groups", () => {
    render(<RolesPermissionsSettingsPage />);

    expect(screen.getByText("Role & Permissions Matrix")).toBeInTheDocument();
    expect(
      screen.queryByText(/RBAC Matrix|settings\.rolesMatrix\.badge/),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("table", {
        name: "Matrix of roles and permissions in this organization",
      }),
    ).toBeInTheDocument();

    // 5 role headers
    expect(screen.getByText("Admin")).toBeInTheDocument();
    expect(screen.getByText("Recruiter")).toBeInTheDocument();
    expect(screen.getByText("Hiring Manager")).toBeInTheDocument();
    expect(screen.getByText("Interviewer")).toBeInTheDocument();
    expect(screen.getByText("Member")).toBeInTheDocument();

    // Category section headers
    expect(screen.getByText("Organization Management")).toBeInTheDocument();
    expect(screen.getByText("Job Management")).toBeInTheDocument();
    expect(screen.getByText("Candidate Pipeline")).toBeInTheDocument();

    // Raw permission keys and role enum codes must never appear in the rendered table
    expect(screen.queryByText("ADMIN")).not.toBeInTheDocument();
    expect(screen.queryByText("RECRUITER")).not.toBeInTheDocument();
    expect(screen.queryByText("org:view")).not.toBeInTheDocument();
    expect(screen.getByText("View organization details")).toBeInTheDocument();
  });

  it("disables all admin permissions checkboxes unconditionally", () => {
    render(<RolesPermissionsSettingsPage />);

    const adminManageRolesCheckbox = screen.getByRole("checkbox", {
      name: "Admin: Manage role permissions",
    });
    expect(adminManageRolesCheckbox).toBeDisabled();
    expect(adminManageRolesCheckbox).toBeChecked();

    const adminUpdateOrgCheckbox = screen.getByRole("checkbox", {
      name: "Admin: Update organization details",
    });
    expect(adminUpdateOrgCheckbox).toBeDisabled();
    expect(adminUpdateOrgCheckbox).toBeChecked();

    expect(
      screen.queryByRole("checkbox", { name: /Delete organization/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("checkbox", { name: /Manage billing/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("checkbox", { name: /Transfer ownership/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("checkbox", {
        name: "Recruiter: Upload application documents",
      }),
    ).toBeInTheDocument();

    const adminJobViewCheckbox = screen.getByRole("checkbox", {
      name: "Admin: View jobs",
    });
    expect(adminJobViewCheckbox).toBeDisabled();
    expect(adminJobViewCheckbox).toBeChecked();
  });

  it("ADMIN column renders all checkboxes checked and disabled", () => {
    render(<RolesPermissionsSettingsPage />);

    const adminCheckboxes = screen
      .getAllByRole("checkbox")
      .filter((cb) => cb.getAttribute("aria-label")?.startsWith("Admin:"));
    expect(adminCheckboxes.length).toBeGreaterThan(0);
    for (const cb of adminCheckboxes) {
      expect(cb).toBeChecked();
      expect(cb).toBeDisabled();
    }
  });

  it("clicking ADMIN checkbox does NOT toggle state or trigger dirty", () => {
    render(<RolesPermissionsSettingsPage />);

    const adminOrgView = screen.getByRole("checkbox", {
      name: "Admin: View organization details",
    });
    expect(adminOrgView).toBeChecked();

    fireEvent.click(adminOrgView);

    expect(adminOrgView).toBeChecked();
    expect(screen.queryByText(/unsaved changes/i)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save Changes" })).toBeDisabled();
  });

  it("save button does NOT send ADMIN overrides even if other roles modified", async () => {
    mockUpdateRolePermissionsMutateAsync.mockResolvedValueOnce({
      role: Role.RECRUITER,
      permissions: { "job:delete": true },
    });

    render(<RolesPermissionsSettingsPage />);

    const adminOrgView = screen.getByRole("checkbox", {
      name: "Admin: View organization details",
    });
    fireEvent.click(adminOrgView);

    const recruiterJobDelete = screen.getByRole("checkbox", {
      name: "Recruiter: Delete jobs",
    });
    fireEvent.click(recruiterJobDelete);

    const saveButton = screen.getByRole("button", { name: "Save Changes" });
    fireEvent.click(saveButton);

    await waitFor(() => {
      expect(mockUpdateRolePermissionsMutateAsync).toHaveBeenCalledTimes(1);
      expect(mockUpdateRolePermissionsMutateAsync).toHaveBeenCalledWith({
        role: Role.RECRUITER,
        permissions: [
          {
            permission: "job:delete",
            granted: true,
          },
        ],
      });
    });
  });

  it("shows lock icon and immutable tooltip on ADMIN column header and cells", () => {
    render(<RolesPermissionsSettingsPage />);

    // Header and cell lock tooltips
    const elementsWithLockTooltip = screen.getAllByTitle(
      "Admin role permissions are immutable and cannot be modified.",
    );
    expect(elementsWithLockTooltip.length).toBeGreaterThan(1);

    // Check cells title attribute
    const adminOrgView = screen.getByRole("checkbox", {
      name: "Admin: View organization details",
    });
    expect(adminOrgView).toHaveAttribute(
      "title",
      "Admin role permissions are immutable and cannot be modified.",
    );
  });

  it("toggles checkbox and activates dirty state banner with Save button", () => {
    render(<RolesPermissionsSettingsPage />);

    // Save button should initially be disabled because dirtyCount is 0
    const saveButton = screen.getByRole("button", { name: "Save Changes" });
    expect(saveButton).toBeDisabled();
    expect(screen.queryByText(/unsaved changes/i)).not.toBeInTheDocument();

    // Toggle a non-core permission for RECRUITER (e.g., job:delete)
    const recruiterJobDelete = screen.getByRole("checkbox", {
      name: "Recruiter: Delete jobs",
    });
    expect(recruiterJobDelete).not.toBeChecked();

    fireEvent.click(recruiterJobDelete);

    expect(recruiterJobDelete).toBeChecked();
    expect(saveButton).not.toBeDisabled();
    expect(screen.getByText(/unsaved changes/i)).toBeInTheDocument();
  });

  it("rolls back to initial state when clicking Reset button", () => {
    render(<RolesPermissionsSettingsPage />);

    const recruiterJobDelete = screen.getByRole("checkbox", {
      name: "Recruiter: Delete jobs",
    });
    expect(recruiterJobDelete).not.toBeChecked();

    fireEvent.click(recruiterJobDelete);
    expect(recruiterJobDelete).toBeChecked();

    const resetButton = screen.getByRole("button", { name: "Reset" });
    fireEvent.click(resetButton);

    expect(recruiterJobDelete).not.toBeChecked();
    expect(screen.queryByText(/unsaved changes/i)).not.toBeInTheDocument();
    const saveButton = screen.getByRole("button", { name: "Save Changes" });
    expect(saveButton).toBeDisabled();
  });

  it("calls API update with correct payload when clicking Save", async () => {
    mockUpdateRolePermissionsMutateAsync.mockResolvedValueOnce({
      role: Role.RECRUITER,
      permissions: { "job:delete": true },
    });

    render(<RolesPermissionsSettingsPage />);

    const recruiterJobDelete = screen.getByRole("checkbox", {
      name: "Recruiter: Delete jobs",
    });
    fireEvent.click(recruiterJobDelete);

    const saveButton = screen.getByRole("button", { name: "Save Changes" });
    fireEvent.click(saveButton);

    await waitFor(() => {
      expect(mockUpdateRolePermissionsMutateAsync).toHaveBeenCalledWith({
        role: Role.RECRUITER,
        permissions: [
          {
            permission: "job:delete",
            granted: true,
          },
        ],
      });
      expect(mockToastSuccess).toHaveBeenCalledWith(
        "Permissions updated successfully.",
      );
    });
  });

  it("handles error state and shows error toast when API fails", async () => {
    mockUpdateRolePermissionsMutateAsync.mockRejectedValueOnce(
      new Error("Failed to update permissions."),
    );

    render(<RolesPermissionsSettingsPage />);

    const recruiterJobDelete = screen.getByRole("checkbox", {
      name: "Recruiter: Delete jobs",
    });
    fireEvent.click(recruiterJobDelete);

    const saveButton = screen.getByRole("button", { name: "Save Changes" });
    fireEvent.click(saveButton);

    await waitFor(() => {
      expect(mockToastError).toHaveBeenCalledWith(
        "Failed to update permissions.",
      );
    });
  });

  it("renders access denied alert and hides permission matrix when user lacks org:manage_roles", () => {
    mockCanManageRoles = false;
    render(<RolesPermissionsSettingsPage />);

    expect(capturedMatrixOptions).toEqual({ enabled: false });
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("Access Denied");
    expect(alert).toHaveTextContent(
      "You do not have permission to access this section. Please contact your administrator if you need access.",
    );
    expect(
      screen.queryByRole("table", {
        name: "Matrix of roles and permissions in this organization",
      }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Save Changes" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Reset to Default/i }),
    ).not.toBeInTheDocument();
  });

  it("auto-enables parent view permission when enabling a child action permission", () => {
    render(<RolesPermissionsSettingsPage />);

    const hmJobCreate = screen.getByRole("checkbox", {
      name: "Hiring Manager: Create jobs",
    });
    const memberJobView = screen.getByRole("checkbox", {
      name: "Member: View jobs",
    });
    const memberJobCreate = screen.getByRole("checkbox", {
      name: "Member: Create jobs",
    });

    expect(hmJobCreate).not.toBeChecked();
    expect(memberJobView).not.toBeChecked();
    expect(memberJobCreate).not.toBeChecked();

    fireEvent.click(memberJobCreate);

    expect(memberJobCreate).toBeChecked();
    expect(memberJobView).toBeChecked();
  });

  it("auto-disables dependent child permissions only when the last required view permission is turned off", () => {
    mockMatrixData.RECRUITER["interview:view"] = true;
    mockMatrixData.RECRUITER["interview:view_own"] = true;
    mockMatrixData.RECRUITER["interview:scorecard_submit"] = true;

    render(<RolesPermissionsSettingsPage />);

    const recruiterInterviewView = screen.getByRole("checkbox", {
      name: "Recruiter: View all interviews",
    });
    const recruiterInterviewViewOwn = screen.getByRole("checkbox", {
      name: "Recruiter: View own interviews",
    });
    const recruiterScorecard = screen.getByRole("checkbox", {
      name: "Recruiter: Submit interview scorecards",
    });

    // Disabling interview:view while interview:view_own is still ON keeps scorecard_submit ON
    fireEvent.click(recruiterInterviewView);
    expect(recruiterInterviewView).not.toBeChecked();
    expect(recruiterScorecard).toBeChecked();

    // Disabling interview:view_own as well cascades to disable scorecard_submit
    fireEvent.click(recruiterInterviewViewOwn);
    expect(recruiterInterviewViewOwn).not.toBeChecked();
    expect(recruiterScorecard).not.toBeChecked();
  });

  it("renders loading skeleton while fetching data", () => {
    mockMatrixLoading = true;
    render(<RolesPermissionsSettingsPage />);

    expect(
      screen.queryByRole("table", {
        name: "Matrix of roles and permissions in this organization",
      }),
    ).not.toBeInTheDocument();
  });

  describe("Reset to Default functionality", () => {
    it("opens reset confirm modal and calls resetRolePermissions API on confirm", async () => {
      mockResetRolePermissionsMutateAsync.mockResolvedValueOnce({
        deleted: 5,
      });

      render(<RolesPermissionsSettingsPage />);

      const resetDefaultBtn = screen.getByRole("button", {
        name: /Reset to Default/i,
      });
      expect(resetDefaultBtn).not.toBeDisabled();

      fireEvent.click(resetDefaultBtn);

      // Confirm modal opens
      expect(screen.getByText("Reset Role Permissions")).toBeInTheDocument();
      expect(
        screen.getByText(
          "This will reset all role permissions to system defaults. Continue?",
        ),
      ).toBeInTheDocument();

      const confirmBtn = screen.getByRole("button", {
        name: "Reset Permissions",
      });
      fireEvent.click(confirmBtn);

      await waitFor(() => {
        expect(mockResetRolePermissionsMutateAsync).toHaveBeenCalledTimes(1);
        expect(mockToastSuccess).toHaveBeenCalledWith(
          "Role permissions have been reset to default values.",
        );
      });
    });

    it("cancels reset modal without calling API", () => {
      render(<RolesPermissionsSettingsPage />);

      const resetDefaultBtn = screen.getByRole("button", {
        name: /Reset to Default/i,
      });
      fireEvent.click(resetDefaultBtn);

      expect(screen.getByText("Reset Role Permissions")).toBeInTheDocument();

      const cancelBtn = screen.getByRole("button", { name: "Cancel" });
      fireEvent.click(cancelBtn);

      expect(mockResetRolePermissionsMutateAsync).not.toHaveBeenCalled();
    });

    it("does not expose reset to default action when user lacks org:manage_roles", () => {
      mockCanManageRoles = false;
      render(<RolesPermissionsSettingsPage />);

      expect(
        screen.queryByRole("button", { name: /Reset to Default/i }),
      ).not.toBeInTheDocument();
      expect(screen.getByRole("alert")).toBeInTheDocument();
    });
  });

  it("renders dedicated loadError card with retry button and hides header actions when query fails", () => {
    mockMatrixError = new Error("Permissions store unavailable");
    render(<RolesPermissionsSettingsPage />);

    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("Failed to load role permissions.");
    expect(alert).toHaveTextContent("Permissions store unavailable");
    expect(
      screen.queryByRole("button", { name: /Reset to Default/i }),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(mockRefetchMatrix).toHaveBeenCalledTimes(1);
  });

  it("clears only successfully saved roles when multi-role save fails partway", async () => {
    mockUpdateRolePermissionsMutateAsync
      .mockResolvedValueOnce({ role: Role.RECRUITER })
      .mockRejectedValueOnce(new Error("Hiring manager update failed"));

    render(<RolesPermissionsSettingsPage />);

    fireEvent.click(
      screen.getByRole("checkbox", { name: "Recruiter: Delete jobs" }),
    );
    fireEvent.click(
      screen.getByRole("checkbox", { name: "Hiring Manager: View jobs" }),
    );
    expect(screen.getByText("2")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));

    await waitFor(() => {
      expect(mockUpdateRolePermissionsMutateAsync).toHaveBeenCalledTimes(2);
      expect(mockToastError).toHaveBeenCalledWith(
        "Hiring manager update failed",
      );
    });

    // Only Hiring Manager change remains unsaved (dirtyCount drops from 2 -> 1)
    expect(screen.getByText("1")).toBeInTheDocument();
  });

  it("renders mobile role-selector card layout instead of wide matrix table on mobile", () => {
    mockIsMobile.mockReturnValue(true);

    const { container } = render(<RolesPermissionsSettingsPage />);

    expect(container.querySelector("table")).toBeNull();
    const roleSelect = screen.getByRole("combobox", {
      name: "Matrix of roles and permissions in this organization",
    });
    expect(roleSelect).toHaveTextContent("Recruiter");

    fireEvent.click(roleSelect);
    fireEvent.click(screen.getByRole("option", { name: "Admin" }));
    expect(
      screen.getByText(
        "Admin role permissions are immutable and cannot be modified.",
      ),
    ).toBeInTheDocument();
  });
});
