"use client";

import { useState, useMemo } from "react";
import {
  useRolePermissionsMatrix,
  useUpdateRolePermissionsMutation,
  useResetRolePermissionsMutation,
} from "@/hooks/use-queries";
import { usePermissionState } from "@/hooks/use-has-permission";
import { applyPermissionToggleWithDependencies } from "@/components/settings/roles/role-matrix-constants";
import { useI18n } from "@/i18n";
import { Role, type Permission } from "@haihire/shared";
import { ShieldCheck, RefreshCw, AlertTriangle } from "lucide-react";
import {
  AppButton,
  ConfirmDestructiveModal,
  FormActionBar,
  LoadingSpinner,
  PageHeader,
  StatusState,
} from "@/components/shared";
import { toast } from "@/lib/toast";
import { getApiErrorMessage } from "@/lib/api-error";
import { RolesMatrixTable } from "@/components/settings/roles/roles-matrix-table";

export default function RolesPermissionsPage() {
  const { t } = useI18n();
  const { allowed: canManageRoles, isLoading: permLoading } =
    usePermissionState("org:manage_roles");

  const {
    data: serverMatrix,
    isLoading,
    isError,
    error,
    refetch,
  } = useRolePermissionsMatrix({ enabled: canManageRoles });
  const updateMutation = useUpdateRolePermissionsMutation();
  const resetDefaultMutation = useResetRolePermissionsMutation();

  const [overrides, setOverrides] = useState<Record<string, boolean>>({});
  const [isSaving, setIsSaving] = useState(false);
  const [isResetConfirmOpen, setIsResetConfirmOpen] = useState(false);

  const isMutating = isSaving || resetDefaultMutation.isPending;

  const dirtyCount = useMemo(() => {
    let count = 0;
    for (const [key, granted] of Object.entries(overrides)) {
      const colonIdx = key.indexOf(":");
      const roleStr = key.slice(0, colonIdx) as Role;
      if (roleStr === Role.ADMIN) continue;
      const permStr = key.slice(colonIdx + 1) as Permission;
      const serverValue = Boolean(serverMatrix?.[roleStr]?.[permStr]);
      if (granted !== serverValue) {
        count += 1;
      }
    }
    return count;
  }, [overrides, serverMatrix]);

  const isCellChecked = (role: Role, permission: Permission): boolean => {
    if (role === Role.ADMIN) {
      return true;
    }
    const key = `${role}:${permission}`;
    if (key in overrides) {
      return overrides[key];
    }
    return Boolean(serverMatrix?.[role]?.[permission]);
  };

  const isCellDisabled = (role: Role, _permission: Permission): boolean => {
    if (!canManageRoles || isMutating) {
      return true;
    }
    if (role === Role.ADMIN) {
      return true;
    }
    return false;
  };

  const handleToggle = (role: Role, permission: Permission) => {
    if (isCellDisabled(role, permission)) {
      return;
    }
    const currentValue = isCellChecked(role, permission);
    const newValue = !currentValue;

    setOverrides((prev) => {
      const next = { ...prev };
      const getCurrentChecked = (perm: Permission): boolean => {
        const k = `${role}:${perm}`;
        if (k in prev) return prev[k];
        return Boolean(serverMatrix?.[role]?.[perm]);
      };
      const changes = applyPermissionToggleWithDependencies(
        permission,
        newValue,
        getCurrentChecked,
      );
      for (const { permission: changedPerm, granted } of changes) {
        const key = `${role}:${changedPerm}`;
        const serverValue = Boolean(serverMatrix?.[role]?.[changedPerm]);
        if (granted === serverValue) {
          delete next[key];
        } else {
          next[key] = granted;
        }
      }
      return next;
    });
  };

  const handleReset = () => {
    setOverrides({});
  };

  const handleSave = async () => {
    if (dirtyCount === 0 || !canManageRoles || isMutating) {
      return;
    }
    setIsSaving(true);

    try {
      const roleUpdates = new Map<
        Role,
        Array<{ permission: Permission; granted: boolean }>
      >();

      for (const [key, granted] of Object.entries(overrides)) {
        const colonIdx = key.indexOf(":");
        const roleStr = key.slice(0, colonIdx) as Role;
        if (roleStr === Role.ADMIN) {
          continue;
        }
        const permStr = key.slice(colonIdx + 1) as Permission;
        const serverValue = Boolean(serverMatrix?.[roleStr]?.[permStr]);
        if (granted === serverValue) {
          continue;
        }
        const list = roleUpdates.get(roleStr) || [];
        list.push({ permission: permStr, granted });
        roleUpdates.set(roleStr, list);
      }

      for (const [role, permissions] of roleUpdates.entries()) {
        await updateMutation.mutateAsync({ role, permissions });
        const rolePrefix = `${role}:`;
        setOverrides((prev) => {
          const next = { ...prev };
          for (const key of Object.keys(next)) {
            if (key.startsWith(rolePrefix)) {
              delete next[key];
            }
          }
          return next;
        });
      }

      toast.success(t("settings.rolesMatrix.saveSuccess"));
    } catch (err: unknown) {
      toast.error(
        getApiErrorMessage(err, t) || t("settings.rolesMatrix.saveError"),
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmResetToDefault = async () => {
    try {
      await resetDefaultMutation.mutateAsync();
      setOverrides({});
      setIsResetConfirmOpen(false);
      toast.success(t("settings.rolesMatrix.resetDefaultSuccess"));
    } catch (err: unknown) {
      toast.error(
        getApiErrorMessage(err, t) ||
          t("settings.rolesMatrix.resetDefaultError"),
      );
    }
  };

  const headerActions = (
    <AppButton
      variant="outline"
      onClick={() => setIsResetConfirmOpen(true)}
      disabled={isMutating}
      icon={RefreshCw}
      responsiveIconOnly
      pending={resetDefaultMutation.isPending}
    >
      {t("settings.rolesMatrix.resetDefaultButton")}
    </AppButton>
  );

  if (permLoading) {
    return <LoadingSpinner />;
  }

  if (!canManageRoles) {
    return (
      <div className="flex-1 w-full min-w-0 space-y-4 animate-in fade-in duration-200">
        <PageHeader title={t("settings.rolesMatrix.title")} />
        <StatusState
          status="403"
          variant="card"
          actionLabel={t("common.dashboard")}
          actionHref="/dashboard"
        />
      </div>
    );
  }

  if (isLoading) {
    return <LoadingSpinner />;
  }

  return (
    <div className="flex-1 w-full min-w-0 space-y-4 animate-in fade-in duration-200">
      <PageHeader
        title={t("settings.rolesMatrix.title")}
        actions={isError ? undefined : headerActions}
      />

      {dirtyCount > 0 && !isError && (
        <div
          role="status"
          className="p-3.5 rounded-lg border border-border bg-muted/60 text-foreground text-sm flex items-center justify-between gap-3 shadow-xs animate-in fade-in"
        >
          <div className="flex items-center gap-2 min-w-0">
            <ShieldCheck
              className="w-4 h-4 text-muted-foreground shrink-0"
              aria-hidden="true"
            />
            <span className="font-medium">
              {t("settings.rolesMatrix.unsavedChanges")}
            </span>
          </div>
          <span className="text-xs bg-primary text-primary-foreground px-2 py-0.5 rounded-md font-semibold tabular-nums shrink-0">
            {dirtyCount}
          </span>
        </div>
      )}

      {isError && (
        <div
          role="alert"
          className="p-6 rounded-xl border border-destructive/30 bg-destructive/10 text-destructive text-center space-y-3"
        >
          <div className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-destructive/15 mx-auto">
            <AlertTriangle className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <p className="font-semibold">
              {t("settings.rolesMatrix.loadError")}
            </p>
            <p className="text-xs text-destructive/80 mt-1">
              {getApiErrorMessage(error, t)}
            </p>
          </div>
          <div>
            <AppButton
              type="button"
              variant="outline"
              icon={RefreshCw}
              onClick={() => {
                void refetch();
              }}
            >
              {t("common.retry")}
            </AppButton>
          </div>
        </div>
      )}

      {!isLoading && !isError && (
        <div className="space-y-4">
          <RolesMatrixTable
            isCellChecked={isCellChecked}
            isCellDisabled={isCellDisabled}
            onToggle={handleToggle}
          />
          <div className="sticky bottom-0 z-20 -mx-4 px-4 sm:-mx-6 sm:px-6 py-3 bg-background/95 backdrop-blur-md border-t border-border">
            <FormActionBar
              onCancel={handleReset}
              cancelLabel={t("settings.rolesMatrix.resetButton")}
              cancelDisabled={dirtyCount === 0 || isMutating}
              submitType="button"
              onSubmitClick={handleSave}
              submitDisabled={dirtyCount === 0 || isMutating}
              isSubmitting={isSaving}
              isDirty={dirtyCount > 0}
              submitLabel={t("common.saveChanges")}
            />
          </div>
        </div>
      )}

      <ConfirmDestructiveModal
        isOpen={isResetConfirmOpen}
        onClose={() => setIsResetConfirmOpen(false)}
        onConfirm={handleConfirmResetToDefault}
        title={t("settings.rolesMatrix.resetDefaultConfirmTitle")}
        description={t("settings.rolesMatrix.resetDefaultConfirmMessage")}
        confirmButtonLabel={t("settings.rolesMatrix.resetDefaultConfirmButton")}
        cancelButtonLabel={t("common.cancel")}
        isLoading={resetDefaultMutation.isPending}
        variant="warning"
      />
    </div>
  );
}
