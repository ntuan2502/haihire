"use client";

import { Columns3 } from "lucide-react";
import { cn } from "cn";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuCheckboxItem,
} from "@/components/ui/dropdown-menu";
import { AppButton } from "./app-button";

export interface ColumnPickerItem {
  key: string;
  label: string;
  checked: boolean;
  disabled?: boolean;
}

export interface ColumnPickerProps {
  columns: ColumnPickerItem[];
  onToggle: (key: string) => void;
  label: string;
  menuTitle: string;
  align?: "start" | "center" | "end";
  className?: string;
}

export function ColumnPicker({
  columns,
  onToggle,
  label,
  menuTitle,
  align = "end",
  className,
}: ColumnPickerProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <AppButton
          type="button"
          variant="outline"
          icon={Columns3}
          className={cn("px-3 font-semibold shrink-0", className)}
        >
          <span>{label}</span>
        </AppButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent align={align} className="w-48">
        <DropdownMenuLabel className="text-[10px] font-bold text-muted-foreground">
          {menuTitle}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {columns.map((col) => (
          <DropdownMenuCheckboxItem
            key={col.key}
            checked={col.checked}
            disabled={col.disabled}
            onSelect={(e) => e.preventDefault()}
            onCheckedChange={() => onToggle(col.key)}
            className="text-xs font-medium cursor-pointer"
          >
            {col.label}
          </DropdownMenuCheckboxItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
