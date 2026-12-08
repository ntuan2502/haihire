import type { ReactNode } from "react";
import { DataTableCard } from "@/components/shared";

export function SettingsLogTable({
  children,
  footer,
}: {
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <DataTableCard className="w-full min-w-0">
      {children}
      {footer}
    </DataTableCard>
  );
}
