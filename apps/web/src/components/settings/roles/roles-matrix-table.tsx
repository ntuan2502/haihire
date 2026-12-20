"use client";

import { Fragment, useState } from "react";
import { Role, type Permission } from "@haihire/shared";
import { Lock } from "lucide-react";
import { CustomSelect, DataTableCard } from "@/components/shared";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useIsMobile } from "@/hooks/use-mobile";
import { useIsBelowLg } from "@/hooks/use-below-lg";
import { useI18n } from "@/i18n";
import { getPermissionLabel } from "@/lib/roles";
import { ROLES, CATEGORIES } from "./role-matrix-constants";

interface RolesMatrixTableProps {
  isCellChecked: (role: Role, permission: Permission) => boolean;
  isCellDisabled: (role: Role, permission: Permission) => boolean;
  onToggle: (role: Role, permission: Permission) => void;
}

export function RolesMatrixTable({
  isCellChecked,
  isCellDisabled,
  onToggle,
}: RolesMatrixTableProps) {
  const { t } = useI18n();
  const isMobile = useIsMobile();
  const isBelowLg = useIsBelowLg();
  const useCardView = isMobile || isBelowLg;
  const [mobileRole, setMobileRole] = useState<Role>(Role.RECRUITER);

  if (useCardView) {
    const selectedRoleMeta =
      ROLES.find((r) => r.role === mobileRole) ?? ROLES[1];
    const roleLabel = t(`settings.rolesMatrix.${selectedRoleMeta.labelKey}`);
    const isAdminRole = mobileRole === Role.ADMIN;

    return (
      <DataTableCard>
        <div className="p-4 border-b border-border bg-muted/30 space-y-2.5">
          <CustomSelect
            id="roles-matrix-mobile-role"
            aria-label={t("settings.rolesMatrix.tableSummary")}
            value={mobileRole}
            onChange={(val) => setMobileRole(val as Role)}
            options={ROLES.map(({ role, labelKey }) => ({
              value: role,
              label: t(`settings.rolesMatrix.${labelKey}`),
            }))}
            className="w-full"
            triggerClassName="bg-background font-semibold"
          />

          {isAdminRole && (
            <div className="flex items-start gap-2 rounded-lg border border-border bg-background/80 px-3 py-2 text-xs text-muted-foreground">
              <Lock
                className="w-3.5 h-3.5 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span className="break-words">
                {t("settings.rolesMatrix.adminRoleImmutable")}
              </span>
            </div>
          )}
        </div>

        <div className="divide-y divide-border">
          {CATEGORIES.map((category) => (
            <div key={category.categoryKey}>
              <div className="bg-muted/50 px-4 py-2 text-xs font-semibold text-muted-foreground border-b border-border">
                {t(`settings.rolesMatrix.${category.categoryKey}`)}
              </div>
              <div className="divide-y divide-border/70">
                {category.permissions.map((permission) => {
                  const permissionLabel = getPermissionLabel(permission, t);
                  const checked = isCellChecked(mobileRole, permission);
                  const disabled = isCellDisabled(mobileRole, permission);

                  return (
                    <label
                      key={`${mobileRole}-${permission}`}
                      htmlFor={`perm-${mobileRole}-${permission}`}
                      className="flex items-center justify-between gap-3 px-4 py-2.5 cursor-pointer has-disabled:cursor-not-allowed hover:bg-muted/30 transition-colors"
                    >
                      <span className="text-xs font-medium text-foreground min-w-0 flex-1 break-words leading-snug">
                        {permissionLabel}
                      </span>
                      <span className="inline-flex min-h-11 min-w-11 items-center justify-center shrink-0">
                        <Checkbox
                          id={`perm-${mobileRole}-${permission}`}
                          checked={checked}
                          disabled={disabled}
                          onCheckedChange={() =>
                            onToggle(mobileRole, permission)
                          }
                          title={
                            isAdminRole
                              ? t("settings.rolesMatrix.adminRoleImmutable")
                              : `${roleLabel} - ${permissionLabel}`
                          }
                          aria-label={`${roleLabel}: ${permissionLabel}`}
                          className="cursor-pointer"
                        />
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </DataTableCard>
    );
  }

  return (
    <DataTableCard>
      <Table
        containerClassName="max-h-[calc(100dvh-16rem)] overflow-auto"
        className="text-sm border-collapse"
        aria-label={t("settings.rolesMatrix.tableSummary")}
      >
        <TableHeader className="sticky top-0 bg-muted/95 backdrop-blur-xs z-20">
          <TableRow>
            <TableHead className="font-semibold text-foreground sticky left-0 z-30 min-w-[200px] lg:min-w-[240px] w-1/3 bg-muted border-r border-border whitespace-normal">
              {t("settings.rolesMatrix.permissionColumn")}
            </TableHead>
            {ROLES.map(({ role, labelKey }) => (
              <TableHead
                key={role}
                className="px-2.5 py-3 font-semibold text-center text-foreground min-w-[96px] whitespace-normal leading-tight"
              >
                <div className="flex flex-col items-center">
                  <div className="inline-flex items-center justify-center gap-1">
                    <span>{t(`settings.rolesMatrix.${labelKey}`)}</span>
                    {role === Role.ADMIN && (
                      <span
                        title={t("settings.rolesMatrix.adminRoleImmutable")}
                        aria-label={t(
                          "settings.rolesMatrix.adminRoleImmutable",
                        )}
                        className="inline-flex items-center cursor-help shrink-0"
                      >
                        <Lock
                          className="w-3.5 h-3.5 text-muted-foreground"
                          aria-hidden="true"
                        />
                      </span>
                    )}
                  </div>
                </div>
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {CATEGORIES.map((category) => (
            <Fragment key={category.categoryKey}>
              <TableRow className="bg-muted/50 hover:bg-muted/50 border-y border-border">
                <TableCell
                  colSpan={ROLES.length + 1}
                  className="py-2 px-4 font-semibold text-xs text-muted-foreground"
                >
                  <span className="sticky left-4 inline-block">
                    {t(`settings.rolesMatrix.${category.categoryKey}`)}
                  </span>
                </TableCell>
              </TableRow>

              {category.permissions.map((permission) => {
                const permissionLabel = getPermissionLabel(permission, t);
                return (
                  <TableRow key={permission} className="group">
                    <th
                      scope="row"
                      className="sticky left-0 z-10 bg-card group-hover:bg-muted/40 transition-colors px-4 py-2.5 text-xs font-medium text-foreground text-left border-r border-border break-words"
                    >
                      {permissionLabel}
                    </th>
                    {ROLES.map(({ role, labelKey }) => {
                      const checked = isCellChecked(role, permission);
                      const disabled = isCellDisabled(role, permission);
                      const isAdminRole = role === Role.ADMIN;
                      const roleLabel = t(`settings.rolesMatrix.${labelKey}`);

                      return (
                        <TableCell
                          key={`${role}-${permission}`}
                          className="px-2.5 py-0 text-center align-middle"
                        >
                          <label
                            htmlFor={`perm-${role}-${permission}`}
                            className="relative inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center has-disabled:cursor-not-allowed"
                          >
                            <Checkbox
                              id={`perm-${role}-${permission}`}
                              checked={checked}
                              disabled={disabled}
                              onCheckedChange={() => onToggle(role, permission)}
                              title={
                                isAdminRole
                                  ? t("settings.rolesMatrix.adminRoleImmutable")
                                  : `${roleLabel} - ${permissionLabel}`
                              }
                              aria-label={`${roleLabel}: ${permissionLabel}`}
                              className="cursor-pointer"
                            />
                          </label>
                        </TableCell>
                      );
                    })}
                  </TableRow>
                );
              })}
            </Fragment>
          ))}
        </TableBody>
      </Table>
    </DataTableCard>
  );
}
